"use server";

import { z } from "zod";
import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { invalidateUserPermissionsCache, requireRole } from "@/lib/rbac";
import { rateLimit } from "@/lib/rate-limit";
import { sendPasswordResetEmail } from "@/lib/email";
import { revalidatePath } from "next/cache";
import crypto from "crypto";

// bcrypt only uses the first 72 bytes, so cap there.
const passwordSchema = z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(72, "Password must be at most 72 characters")
    .regex(/[A-Za-z]/, "Password must contain a letter")
    .regex(/[0-9]/, "Password must contain a number");

const registerSchema = z.object({
    name: z.string().min(2),
    email: z.string().email(),
    password: passwordSchema,
});

const updateProfileSchema = z.object({
    name: z.string().min(2),
    email: z.string().email(),
});

const changePasswordSchema = z.object({
    currentPassword: z.string().min(1),
    newPassword: passwordSchema,
});

const requestResetSchema = z.object({
    email: z.string().email(),
});

const resetPasswordSchema = z.object({
    token: z.string().min(1),
    password: passwordSchema,
});

async function clientIp() {
    const h = await headers();
    return h.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

function validationMessage(error: unknown, fallback: string) {
    if (error instanceof z.ZodError) {
        return error.issues[0]?.message ?? fallback;
    }
    return fallback;
}

// Open sign-up gives every stranger a Staff account. Off in production unless
// you explicitly set ALLOW_REGISTRATION="true".
function registrationAllowed() {
    return (
        process.env.NODE_ENV !== "production" ||
        process.env.ALLOW_REGISTRATION === "true"
    );
}

export async function registerUser(data: z.infer<typeof registerSchema>) {
    try {
        if (!registrationAllowed()) {
            return {
                success: false,
                message: "Registration is disabled. Ask an administrator to create your account.",
            };
        }

        const ip = await clientIp();
        if (!rateLimit(`register:${ip}`, 5, 60 * 60 * 1000).ok) {
            return { success: false, message: "Too many attempts. Try again later." };
        }

        const validated = registerSchema.parse(data);

        const normalizedEmail = validated.email.trim().toLowerCase();
        const existingUser = await prisma.user.findFirst({
            where: { email: { equals: normalizedEmail, mode: "insensitive" } },
        });

        if (existingUser) {
            return {
                success: false,
                message: "User with this email already exists",
            };
        }

        const defaultRole = await prisma.role.findUnique({
            where: { name: "Staff" },
        });

        if (!defaultRole) {
            return {
                success: false,
                message: "Default role not found",
            };
        }

        const hashedPassword = await bcrypt.hash(validated.password, 10);

        await prisma.user.create({
            data: {
                name: validated.name,
                email: normalizedEmail,
                passwordHash: hashedPassword,
                roleId: defaultRole.id,
            },
        });

        return {
            success: true,
            message: "User created successfully",
        };
    } catch (error) {
        console.error("Registration error:", error);
        return {
            success: false,
            message: validationMessage(error, "An error occurred during registration"),
        };
    }
}

export async function getCurrentUser() {
    try {
        return await requireRole("Staff");
    } catch (error) {
        if (error instanceof Error && error.message === "Unauthorized") return null;
        throw error;
    }
}

export async function logoutUser() {
    // Server-side logout logic if needed
    return { success: true };
}

export async function updateProfile(data: z.infer<typeof updateProfileSchema>) {
    try {
        const user = await requireRole("Staff");
        const validated = updateProfileSchema.parse(data);

        const normalizedEmail = validated.email.trim().toLowerCase();
        const existing = await prisma.user.findFirst({
            where: { email: { equals: normalizedEmail, mode: "insensitive" } },
        });

        if (existing && existing.id !== user.id) {
            return { success: false, message: "Email is already in use" };
        }

        await prisma.user.update({
            where: { id: user.id },
            data: {
                name: validated.name,
                email: normalizedEmail,
            },
        });
        invalidateUserPermissionsCache(user.id);

        revalidatePath("/dashboard/settings");
        return { success: true, message: "Profile updated successfully" };
    } catch (error) {
        console.error("Update profile error:", error);
        return { success: false, message: validationMessage(error, "Failed to update profile") };
    }
}

export async function changePassword(
    data: z.infer<typeof changePasswordSchema>
) {
    try {
        const current = await requireRole("Staff");

        if (!rateLimit(`chgpw:${current.id}`, 5, 15 * 60 * 1000).ok) {
            return { success: false, message: "Too many attempts. Try again later." };
        }

        const validated = changePasswordSchema.parse(data);

        const user = await prisma.user.findUnique({
            where: { id: current.id },
        });

        if (!user) {
            return { success: false, message: "User not found" };
        }

        const isValid = await bcrypt.compare(
            validated.currentPassword,
            user.passwordHash
        );

        if (!isValid) {
            return { success: false, message: "Current password is incorrect" };
        }

        const newHash = await bcrypt.hash(validated.newPassword, 10);

        await prisma.user.update({
            where: { id: user.id },
            data: { passwordHash: newHash },
        });

        return { success: true, message: "Password changed successfully" };
    } catch (error) {
        console.error("Change password error:", error);
        return { success: false, message: validationMessage(error, "Failed to change password") };
    }
}

/**
 * Step 1 of "forgot password": create a single-use token (only its hash is
 * stored) and email the link. If no email provider is configured the raw
 * token is returned ONLY outside production, so local testing still works.
 */
export async function requestPasswordReset(
    data: z.infer<typeof requestResetSchema>
) {
    const genericMessage = "If that email exists, a reset link has been sent";

    try {
        const ip = await clientIp();
        if (!rateLimit(`reset:${ip}`, 5, 60 * 60 * 1000).ok) {
            return { success: false, message: "Too many attempts. Try again later." };
        }

        const validated = requestResetSchema.parse(data);

        if (!rateLimit(`reset-email:${validated.email.toLowerCase()}`, 3, 60 * 60 * 1000).ok) {
            // Same answer as success so this can't be used to probe accounts
            return { success: true, message: genericMessage };
        }

        const user = await prisma.user.findUnique({
            where: { email: validated.email.trim().toLowerCase() },
        });

        if (!user || !user.isActive) {
            return { success: true, message: genericMessage };
        }

        const rawToken = crypto.randomBytes(32).toString("hex");
        const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
        const expiresAt = new Date(Date.now() + 1000 * 60 * 60); // 1 hour

        await prisma.passwordResetToken.deleteMany({
            where: { userId: user.id },
        });

        await prisma.passwordResetToken.create({
            data: {
                userId: user.id,
                tokenHash,
                expiresAt,
            },
        });

        const baseUrl = process.env.NEXTAUTH_URL ?? "http://localhost:3000";
        const link = `${baseUrl}/reset-password?token=${rawToken}`;
        const sent = await sendPasswordResetEmail(user.email, link);

        const isProd = process.env.NODE_ENV === "production";
        if (!sent && isProd) {
            console.error(
                "Password reset email NOT sent: set RESEND_API_KEY and EMAIL_FROM."
            );
        }
        if (!sent && !isProd) {
            console.log(`Password reset link for ${user.email}: ${link}`);
        }

        return {
            success: true,
            message: genericMessage,
            devToken: !sent && !isProd ? rawToken : undefined,
        };
    } catch (error) {
        console.error("Request password reset error:", error);
        return { success: false, message: validationMessage(error, "Failed to process request") };
    }
}

/** Step 2: verify the token and set the new password. */
export async function resetPassword(
    data: z.infer<typeof resetPasswordSchema>
) {
    try {
        const ip = await clientIp();
        if (!rateLimit(`reset-confirm:${ip}`, 10, 60 * 60 * 1000).ok) {
            return { success: false, message: "Too many attempts. Try again later." };
        }

        const validated = resetPasswordSchema.parse(data);
        const tokenHash = crypto
            .createHash("sha256")
            .update(validated.token)
            .digest("hex");

        const resetToken = await prisma.passwordResetToken.findUnique({
            where: { tokenHash },
        });

        if (!resetToken || resetToken.expiresAt < new Date()) {
            return { success: false, message: "Reset link is invalid or has expired" };
        }

        const newHash = await bcrypt.hash(validated.password, 10);

        await prisma.$transaction([
            prisma.user.update({
                where: { id: resetToken.userId },
                data: { passwordHash: newHash },
            }),
            // burn every outstanding token for this user
            prisma.passwordResetToken.deleteMany({
                where: { userId: resetToken.userId },
            }),
        ]);

        return { success: true, message: "Password has been reset successfully" };
    } catch (error) {
        console.error("Reset password error:", error);
        return { success: false, message: validationMessage(error, "Failed to reset password") };
    }
}
