"use server";

import bcrypt from "bcryptjs";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { prisma, prismaAuth } from "@/lib/prisma";
import { invalidateUserPermissionsCache, requirePermission } from "@/lib/rbac";
import { PERMISSIONS, getEffectivePermissions, isPermission, type Permission } from "@/lib/permissions";
import type { RoleName } from "@/lib/rbac";
import { writeAuditLog } from "@/lib/audit";

const PASSWORD_MIN_LENGTH = 8;
const passwordSchema = z.string()
    .min(PASSWORD_MIN_LENGTH, "Password must be at least 8 characters")
    .max(72, "Password must be at most 72 characters")
    .regex(/[A-Za-z]/, "Password must contain a letter")
    .regex(/[0-9]/, "Password must contain a number");
const roleSchema = z.enum(["Admin", "Manager", "Staff"]);
const permissionsSchema = z.array(z.enum(PERMISSIONS)).max(PERMISSIONS.length);
const userFieldsSchema = z.object({
    name: z.string().trim().min(2).max(255),
    email: z.string().trim().email().max(255),
    role: roleSchema,
    permissions: permissionsSchema,
});

class UserManagementError extends Error {}

function getErrorMessage(error: unknown, fallback: string) {
    if (error instanceof z.ZodError) return error.issues[0]?.message ?? "Invalid user details";
    if (error instanceof UserManagementError) return error.message;
    if (error instanceof Error && (error.message === "Unauthorized" || error.message === "Forbidden")) {
        return error.message;
    }
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
        return "A user with this email already exists";
    }
    return fallback;
}

function safePermissions(value: unknown): Permission[] | null {
    if (!Array.isArray(value)) return null;
    return value.filter(isPermission);
}

function validateAdminOnlyPermissions(role: RoleName, permissions: readonly Permission[]) {
    if (role !== "Admin" && permissions.some((permission) =>
        permission === "users.manage" || permission === "audit.view"
    )) {
        throw new UserManagementError("User Management and Audit Logs are Admin-only");
    }
}

export async function getManagedUsers() {
    try {
        const actor = await requirePermission("users.manage");
        const users = await prisma.user.findMany({
            where: { shopId: actor.shopId, isSuperAdmin: false },
            orderBy: [{ name: "asc" }, { id: "asc" }],
            select: {
                id: true,
                name: true,
                email: true,
                isActive: true,
                lastLogin: true,
                createdAt: true,
                permissions: true,
                role: { select: { name: true } },
            },
        });
        return users.map((user) => {
            const role = user.role.name as RoleName;
            return {
                id: user.id,
                name: user.name,
                email: user.email,
                role,
                isActive: user.isActive !== false,
                lastLogin: user.lastLogin,
                createdAt: user.createdAt,
                permissions: getEffectivePermissions(role, safePermissions(user.permissions)),
            };
        });
    } catch (error) {
        console.error("Error fetching managed users:", error);
        throw new Error(getErrorMessage(error, "Failed to fetch users"));
    }
}

export async function createManagedUser(input: {
    name: string;
    email: string;
    password: string;
    role: RoleName;
    permissions: Permission[];
}) {
    try {
        const actor = await requirePermission("users.manage");
        const validated = userFieldsSchema.extend({ password: passwordSchema }).parse(input);
        validateAdminOnlyPermissions(validated.role, validated.permissions);
        const normalizedEmail = validated.email.toLowerCase();
        const existing = await prisma.user.findFirst({
            where: {
                shopId: actor.shopId,
                isSuperAdmin: false,
                email: { equals: normalizedEmail },
            },
            select: { id: true },
        });
        if (existing) throw new UserManagementError("A user with this email already exists");

        const role = await prisma.role.findUnique({ where: { name: validated.role } });
        if (!role) throw new UserManagementError("Selected role is not configured");
        const passwordHash = await bcrypt.hash(validated.password, 10);
        const user = await prisma.$transaction(async (tx) => {
            const created = await tx.user.create({
                data: {
                    shopId: actor.shopId,
                    name: validated.name,
                    email: normalizedEmail,
                    passwordHash,
                    roleId: role.id,
                    permissions: validated.permissions,
                    isActive: true,
                },
                select: { id: true, name: true, email: true, role: { select: { name: true } } },
            });
            await writeAuditLog(tx, {
                shopId: actor.shopId,
                userId: actor.id,
                action: "user.create",
                entityType: "user",
                entityId: created.id,
                newData: { email: created.email, role: created.role.name },
            });
            return created;
        });

        revalidatePath("/dashboard/users");
        return { ok: true as const, user: { id: user.id, name: user.name, email: user.email } };
    } catch (error) {
        console.error("Error creating managed user:", error);
        return { ok: false as const, error: getErrorMessage(error, "Failed to create user") };
    }
}

export async function updateManagedUser(input: {
    id: string;
    name: string;
    email: string;
    password?: string;
    role: RoleName;
    permissions: Permission[];
    isActive: boolean;
}) {
    try {
        const actor = await requirePermission("users.manage");
        const validated = z.object({
            id: z.string().uuid(),
            ...userFieldsSchema.shape,
            password: passwordSchema.optional(),
            isActive: z.boolean(),
        }).parse(input);
        validateAdminOnlyPermissions(validated.role, validated.permissions);
        const normalizedEmail = validated.email.toLowerCase();

        const target = await prismaAuth.user.findUnique({
            where: { id: validated.id, shopId: actor.shopId },
            select: {
                id: true,
                shopId: true,
                isSuperAdmin: true,
                role: { select: { name: true } },
                isActive: true,
            },
        });
        if (!target || target.isSuperAdmin || target.shopId !== actor.shopId) {
            throw new UserManagementError("Forbidden");
        }

        const [role, duplicateEmail] = await Promise.all([
            prisma.role.findUnique({ where: { name: validated.role } }),
            prisma.user.findFirst({
                where: {
                    shopId: actor.shopId,
                    isSuperAdmin: false,
                    email: { equals: normalizedEmail },
                    id: { not: validated.id },
                },
                select: { id: true },
            }),
        ]);
        if (!role) throw new UserManagementError("Selected role is not configured");
        if (duplicateEmail) throw new UserManagementError("A user with this email already exists");
        if (target.id === actor.id && (validated.role !== "Admin" || !validated.isActive)) {
            throw new UserManagementError("You cannot remove your own Admin access or deactivate your account");
        }

        const passwordHash = validated.password ? await bcrypt.hash(validated.password, 10) : undefined;
        await prisma.$transaction(async (tx) => {
            if (
                target.role.name === "Admin" &&
                target.isActive !== false &&
                (validated.role !== "Admin" || !validated.isActive)
            ) {
                const activeAdmins = await tx.user.count({
                    where: {
                        shopId: actor.shopId,
                        isSuperAdmin: false,
                        isActive: true,
                        role: { is: { name: "Admin" } },
                    },
                });
                if (activeAdmins <= 1) {
                    throw new UserManagementError("At least one active Admin account must remain");
                }
            }

            const updated = await tx.user.updateMany({
                where: {
                    id: validated.id,
                    shopId: actor.shopId,
                    isSuperAdmin: false,
                },
                data: {
                    name: validated.name,
                    email: normalizedEmail,
                    roleId: role.id,
                    permissions: validated.permissions,
                    isActive: validated.isActive,
                    ...(passwordHash ? { passwordHash } : {}),
                },
            });
            if (updated.count !== 1) throw new UserManagementError("Forbidden");
            await writeAuditLog(tx, {
                shopId: actor.shopId,
                userId: actor.id,
                action: "user.update",
                entityType: "user",
                entityId: validated.id,
                newData: {
                    email: validated.email.toLowerCase(),
                    role: validated.role,
                    isActive: validated.isActive,
                    permissions: validated.permissions,
                    passwordReset: Boolean(passwordHash),
                },
            });
        }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

        invalidateUserPermissionsCache(validated.id);
        revalidatePath("/dashboard/users");
        return { ok: true as const };
    } catch (error) {
        console.error("Error updating managed user:", error);
        return { ok: false as const, error: getErrorMessage(error, "Failed to update user") };
    }
}
