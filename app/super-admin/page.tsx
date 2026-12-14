import { redirect } from "next/navigation";
import ShopManagement from "./ShopManagement";
import { requireSuperAdmin, TenantAccessError } from "@/lib/tenant";
import { prismaAuth } from "@/lib/prisma";

export default async function SuperAdminPage() {
    try {
        await requireSuperAdmin();
    } catch (error) {
        if (error instanceof TenantAccessError && error.status === 401) redirect("/login");
        if (error instanceof TenantAccessError && error.status === 403) redirect("/dashboard");
        throw error;
    }

    const shops = await prismaAuth.shop.findMany({
        orderBy: { createdAt: "desc" },
        include: { _count: { select: { users: true, orders: true } } },
    });
    const initialShops = shops.map((shop) => ({
        ...shop,
        expiresAt: shop.expiresAt?.toISOString() ?? null,
        createdAt: shop.createdAt.toISOString(),
    }));

    return <ShopManagement initialShops={initialShops} />;
}
