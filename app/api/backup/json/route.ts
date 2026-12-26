import { NextResponse } from "next/server";
import { apiGuard, requireRole } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";

export async function GET() {
    const denied = await apiGuard("Admin");
    if (denied) return denied;

    try {
        const { shopId } = await requireRole("Admin");
        const [products, categories, suppliers, warehouses, customers, orders, purchases] = await Promise.all([
            prisma.product.findMany({
                where: { shopId },
                orderBy: { name: "asc" },
            }),
            prisma.category.findMany({
                where: { shopId },
                orderBy: { name: "asc" },
            }),
            prisma.supplier.findMany({
                where: { shopId },
                orderBy: { name: "asc" },
            }),
            prisma.warehouse.findMany({
                where: { shopId },
                orderBy: { name: "asc" },
            }),
            prisma.customer.findMany({
                where: { shopId },
                orderBy: { name: "asc" },
            }),
            prisma.order.findMany({
                where: { shopId },
                orderBy: { createdAt: "asc" },
                include: { items: true, payments: true },
            }),
            prisma.purchase.findMany({
                where: { shopId },
                orderBy: { createdAt: "asc" },
                include: { items: true },
            }),
        ]);

        const date = new Date().toISOString().slice(0, 10);
        const backup = {
            schemaVersion: 1,
            exportedAt: new Date().toISOString(),
            products,
            categories,
            suppliers,
            warehouses,
            customers,
            orders,
            purchases,
        };

        return new NextResponse(JSON.stringify(backup, null, 2), {
            headers: {
                "Content-Type": "application/json; charset=utf-8",
                "Content-Disposition": `attachment; filename="inventory-backup-${date}.json"`,
                "Cache-Control": "no-store",
            },
        });
    } catch (error) {
        console.error("Failed to export shop backup:", error);
        return NextResponse.json({ error: "Could not create the backup file." }, { status: 500 });
    }
}
