"use server";

import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { getCurrentMachineId, verifyLicenseKey } from "@/lib/license";
import { isMachineActivated } from "@/lib/activation";
import { PERMISSIONS } from "@/lib/permissions";

const passwordSchema = z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(72, "Password must be at most 72 characters")
    .regex(/[A-Za-z]/, "Password must contain a letter")
    .regex(/[0-9]/, "Password must contain a number");

const setupSchema = z.object({
    licenseKey: z.string().trim().min(1).max(32),
    shopName: z.string().trim().min(1).max(255),
    name: z.string().trim().min(2).max(255),
    email: z.string().trim().email().max(255),
    password: passwordSchema,
    confirmPassword: z.string().min(1),
}).refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ["confirmPassword"],
});

export async function verifySetupLicense(inputKey: string) {
    const key = z.string().trim().min(1).max(32).safeParse(inputKey);
    if (!key.success || !verifyLicenseKey(getCurrentMachineId(), key.data)) {
        return { success: false as const, message: "Invalid Activation Key for this machine." };
    }

    if (await isMachineActivated()) {
        return { success: false as const, message: "This application is already activated on this machine." };
    }

    return { success: true as const };
}

export async function completeFirstTimeSetup(input: z.infer<typeof setupSchema>) {
    try {
        const data = setupSchema.parse(input);
        const machineId = getCurrentMachineId();
        const licenseKey = data.licenseKey.trim().toUpperCase();

        if (!verifyLicenseKey(machineId, licenseKey)) {
            return { success: false as const, message: "Invalid Activation Key for this machine." };
        }

        if (await isMachineActivated()) {
            return { success: false as const, message: "This application is already activated on this machine." };
        }

        const email = data.email.toLowerCase();
        const passwordHash = await bcrypt.hash(data.password, 10);

        return await prisma.$transaction(async (transaction) => {
            const existingUser = await transaction.user.findFirst({
                where: { email: { equals: email } },
                select: { id: true },
            });
            if (existingUser) {
                return { success: false as const, message: "An account with this email already exists." };
            }

            const [adminRole] = await Promise.all([
                transaction.role.upsert({
                    where: { name: "Admin" },
                    update: { description: "Full system access" },
                    create: {
                        name: "Admin",
                        description: "Full system access",
                    },
                }),
                transaction.role.upsert({
                    where: { name: "Manager" },
                    update: { description: "Product, order, and report access" },
                    create: {
                        name: "Manager",
                        description: "Product, order, and report access",
                    },
                }),
                transaction.role.upsert({
                    where: { name: "Staff" },
                    update: { description: "Product and order access only" },
                    create: {
                        name: "Staff",
                        description: "Product and order access only",
                    },
                }),
            ]);

            await transaction.user.create({
                data: {
                    name: data.name,
                    email,
                    passwordHash,
                    roleId: adminRole.id,
                    permissions: [...PERMISSIONS],
                    isActive: true,
                },
            });

            await transaction.shopSettings.upsert({
                where: { id: "default" },
                create: { id: "default", shopName: data.shopName },
                update: { shopName: data.shopName },
            });

            await transaction.systemConfig.upsert({
                where: { id: "default" },
                create: {
                    id: "default",
                    machineId,
                    licenseKey,
                    isActivated: true,
                    activatedAt: new Date(),
                    shopName: data.shopName,
                },
                update: {
                    machineId,
                    licenseKey,
                    isActivated: true,
                    activatedAt: new Date(),
                    shopName: data.shopName,
                },
            });

            return { success: true as const };
        });
    } catch (error) {
        console.error("First-time setup error:", error);
        if (error instanceof z.ZodError) {
            return {
                success: false as const,
                message: error.issues[0]?.message ?? "Please check the setup details.",
            };
        }
        return { success: false as const, message: "Setup failed. Please try again." };
    }
}
