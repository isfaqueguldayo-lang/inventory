import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prismaAuth } from "@/lib/prisma";

export class TenantAccessError extends Error {
    constructor(
        message: string,
        readonly status: 401 | 403
    ) {
        super(message);
    }
}

export async function getSessionShopId(): Promise<string | null> {
    const session = await auth();
    if (!session?.user?.id || session.user.isSuperAdmin || !session.user.shopId) {
        return null;
    }
    return session.user.shopId;
}

export async function requireShopContext(): Promise<{ shopId: string }> {
    const session = await auth();
    if (!session?.user?.id) {
        throw new TenantAccessError("Unauthorized", 401);
    }
    if (session.user.isSuperAdmin) {
        throw new TenantAccessError("Forbidden", 403);
    }
    if (!session.user.shopId) {
        throw new TenantAccessError("Shop context is missing", 403);
    }

    const shop = await prismaAuth.shop.findUnique({
        where: { id: session.user.shopId },
        select: { isActive: true, expiresAt: true },
    });
    if (!shop || !shop.isActive || (shop.expiresAt && shop.expiresAt <= new Date())) {
        throw new TenantAccessError("Shop subscription inactive or expired", 403);
    }

    return { shopId: session.user.shopId };
}

export async function requireSuperAdmin() {
    const session = await auth();
    if (!session?.user?.id) throw new TenantAccessError("Unauthorized", 401);

    const user = await prismaAuth.user.findUnique({
        where: { id: session.user.id },
        select: { isSuperAdmin: true, isActive: true, shopId: true },
    });
    if (!user?.isSuperAdmin || user.isActive === false || user.shopId !== null) {
        throw new TenantAccessError("Forbidden", 403);
    }
}

export async function apiSuperAdminGuard() {
    try {
        await requireSuperAdmin();
        return null;
    } catch (error) {
        if (error instanceof TenantAccessError) {
            return NextResponse.json({ error: error.message }, { status: error.status });
        }
        console.error("Super Admin authorization failed:", error);
        return NextResponse.json({ error: "Internal server error" }, { status: 500 });
    }
}
