"use server";

import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";

export async function getNotifications() {
    const user = await requirePermission("dashboard.view");

    return prisma.notification.findMany({
        where: {
            userId: user.id,
            shopId: user.shopId,
        },
        orderBy: {
            createdAt: "desc",
        },
        take: 50,
        select: {
            id: true,
            title: true,
            message: true,
            type: true,
            isRead: true,
            link: true,
            createdAt: true,
        },
    });
}

export async function markAsRead(id: string) {
    const user = await requirePermission("dashboard.view");

    // Verify notification belongs to current user
    const notification = await prisma.notification.findFirst({
        where: {
            id,
            userId: user.id,
            shopId: user.shopId,
        },
    });

    if (!notification) {
        throw new Error("Notification not found");
    }

    const updated = await prisma.notification.updateMany({
        where: {
            id,
            userId: user.id,
            shopId: user.shopId,
        },
        data: {
            isRead: true,
        },
    });
    if (updated.count !== 1) throw new Error("Notification not found");
    return { ok: true as const };
}

// NOTE: the old code imported `NotificationType` from @prisma/client, but the
// schema has no such enum (Notification.type is a plain String), so the build
// failed. Use a string union instead.
type NotificationType = "low_stock" | "order" | "purchase" | "system";

// Not exported: exported functions in a "use server" file become public
// endpoints, and this one would let anyone spam any user.
async function createNotification(
    shopId: string,
    userId: string,
    title: string,
    message: string,
    type: NotificationType,
    link?: string
) {
    return prisma.notification.create({
        data: {
            shopId,
            userId,
            title,
            message,
            type,
            link,
        },
    });
}

export async function checkLowStock() {
    const { shopId } = await requirePermission("inventory.adjust");

    const products = await prisma.product.findMany({
        where: {
            shopId,
            isActive: true,
        },
    });

    const lowStockProducts = products.filter(
        (product) => (product.stockQuantity ?? 0) <= (product.minimumStock ?? 0)
    );

    const adminUsers = await prisma.user.findMany({
        where: {
            shopId,
            role: {
                name: "Admin",
            },
        },
    });

    for (const product of lowStockProducts) {
        for (const user of adminUsers) {
            await createNotification(
                shopId,
                user.id,
                `Low Stock Alert: ${product.name}`,
                `Product ${product.name} (SKU: ${product.sku}) has only ${product.stockQuantity ?? 0} units remaining. Minimum stock is ${product.minimumStock ?? 0}.`,
                "low_stock",
                `/dashboard/products/${product.id}`
            );
        }
    }

    return lowStockProducts;
}