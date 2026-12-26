import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasPermission, isPermission, type Permission } from "@/lib/permissions";
import { requireShopContext, TenantAccessError } from "@/lib/tenant";

export type RoleName = "Admin" | "Manager" | "Staff";

const RANK: Record<RoleName, number> = { Staff: 1, Manager: 2, Admin: 3 };

export type AuthedUser = {
    id: string;
    email: string;
    name: string;
    role: RoleName;
    permissions: Permission[] | null;
    shopId: string;
};

// Role and permission reads are cached briefly to reduce remote database
// round trips. Shop status is checked separately for every action.
const TTL_MS = 10_000;
const userCache = new Map<string, { user: AuthedUser; exp: number }>();

function apiAccessError(error: unknown) {
    if (error instanceof TenantAccessError) {
        return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof Error && error.message === "Forbidden") {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (error instanceof Error && error.message === "Unauthorized") {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    throw error;
}

/**
 * Server-side permission gate. Call at the top of every server action / API
 * route. It re-reads the user from the database on cache expiry, so the role
 * and permissions in the JWT are never trusted for authorization.
 *
 * Policy used across the app:
 *   Staff   -> view products/customers/dashboard, create + progress orders
 *   Manager -> everything operational (products write, inventory, purchases,
 *              suppliers, warehouses, categories, reports, cancel orders)
 *   Admin   -> everything, plus audit logs
 */
export async function requireRole(minRole: RoleName = "Staff"): Promise<AuthedUser> {
    const session = await auth();
    if (!session?.user?.id) {
        throw new Error("Unauthorized");
    }
    if (session.user.isSuperAdmin) throw new Error("Forbidden");
    const { shopId } = await requireShopContext();

    let authed: AuthedUser;
    const cached = userCache.get(session.user.id);
    if (cached && cached.exp > Date.now() && cached.user.shopId === shopId) {
        authed = cached.user;
    } else {
        const user = await prisma.user.findUnique({
            where: { id: session.user.id, shopId },
            include: { role: true },
        });

        if (!user || user.isActive === false || user.isSuperAdmin || user.shopId !== shopId) {
            userCache.delete(session.user.id);
            throw new Error("Unauthorized");
        }

        authed = {
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role.name as RoleName,
            permissions: Array.isArray(user.permissions)
                ? user.permissions.filter(isPermission)
                : null,
            shopId,
        };
        userCache.set(session.user.id, { user: authed, exp: Date.now() + TTL_MS });
    }

    if ((RANK[authed.role] ?? 0) < RANK[minRole]) {
        throw new Error("Forbidden");
    }

    return authed;
}

export async function requirePermission(permission: Permission): Promise<AuthedUser> {
    const user = await requireRole("Staff");
    if (!hasPermission(user.role, user.permissions, permission)) {
        throw new Error("Forbidden");
    }
    if ((permission === "users.manage" || permission === "audit.view") && user.role !== "Admin") {
        throw new Error("Forbidden");
    }
    return user;
}

export async function requireAnyPermission(permissionsToCheck: readonly Permission[]): Promise<AuthedUser> {
    const user = await requireRole("Staff");
    if (!permissionsToCheck.some((permission) => hasPermission(user.role, user.permissions, permission))) {
        throw new Error("Forbidden");
    }
    return user;
}

export function invalidateUserPermissionsCache(userId: string) {
    userCache.delete(userId);
}

/**
 * For route handlers (app/api/**). Returns a ready 401/403 response, or null
 * when the caller is allowed:
 *
 *   const denied = await apiGuard("Manager");
 *   if (denied) return denied;
 */
export async function apiGuard(minRole: RoleName = "Staff") {
    try {
        await requireRole(minRole);
        return null;
    } catch (error) {
        return apiAccessError(error);
    }

}

export async function apiPermissionGuard(permission: Permission) {
    try {
        await requirePermission(permission);
        return null;
    } catch (error) {
        return apiAccessError(error);
    }
}

export async function apiAnyPermissionGuard(permissionsToCheck: readonly Permission[]) {
    try {
        await requireAnyPermission(permissionsToCheck);
        return null;
    } catch (error) {
        return apiAccessError(error);
    }
}
