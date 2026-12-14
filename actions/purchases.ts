"use server";

import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { writeAuditLog } from "@/lib/audit";
import { revalidatePath } from "next/cache";
import { paginateQuery } from "@/lib/pagination";
import { addWarehouseStock, ensurePrimaryWarehouseStock } from "@/lib/warehouse-stock";

const purchaseItemSchema = z.object({
    productId: z.string(),
    quantity: z.number().int().min(1),
    unitPrice: z.number().min(0),
    sellingPrice: z.number().min(0),
});

const purchaseSchema = z.object({
    supplierId: z.string().optional(),
    items: z.array(purchaseItemSchema).min(1),
});

class UserError extends Error {}

const round2 = (n: number) => Math.round(n * 100) / 100;

// Prisma returns Decimal instances for @db.Decimal fields. Convert to plain
// numbers before the data leaves the server.
function serializePurchase<T extends {
    totalAmount: Prisma.Decimal;
    items?: Array<{
        unitPrice: Prisma.Decimal;
        sellingPrice: Prisma.Decimal | null;
        totalPrice: Prisma.Decimal;
        product?: {
            purchasePrice: Prisma.Decimal;
            sellingPrice: Prisma.Decimal;
        } | null;
    }>;
}>(purchase: T) {
    return {
        ...purchase,
        totalAmount: Number(purchase.totalAmount),
        items: purchase.items?.map((item) => ({
            ...item,
            unitPrice: Number(item.unitPrice),
            sellingPrice: item.sellingPrice === null
                ? (item.product ? Number(item.product.sellingPrice) : 0)
                : Number(item.sellingPrice),
            totalPrice: Number(item.totalPrice),
            product: item.product
                ? {
                    ...item.product,
                    purchasePrice: Number(item.product.purchasePrice),
                    sellingPrice: Number(item.product.sellingPrice),
                }
                : item.product,
        })),
    };
}

export async function getPurchases() {
    try {
        await requirePermission("purchases.view");

        const purchases = await prisma.purchase.findMany({
            include: {
                supplier: true,
                items: {
                    include: {
                        product: true,
                    },
                },
            },
            orderBy: {
                createdAt: "desc",
            },
            take: 200,
        });

        return purchases.map(serializePurchase);
    } catch (error) {
        console.error("Error fetching purchases:", error);
        throw new Error("Failed to fetch purchases");
    }
}

export async function getPurchasesPage(input: { page: number; search?: string }) {
    try {
        await requirePermission("purchases.view");
        const pageSize = 20;
        const search = typeof input.search === "string" ? input.search.trim().slice(0, 100) : "";
        const where = search
            ? {
                OR: [
                    { purchaseNumber: { contains: search } },
                    { supplier: { is: { name: { contains: search } } } },
                ],
            }
            : {};
        const pageResult = await paginateQuery({
            page: input.page,
            pageSize,
            count: () => prisma.purchase.count({ where }),
            fetchPage: (skip) => prisma.purchase.findMany({
                where,
                orderBy: [{ createdAt: "desc" }, { id: "desc" }],
                skip,
                take: pageSize,
                select: {
                    id: true,
                    purchaseNumber: true,
                    supplierId: true,
                    totalAmount: true,
                    status: true,
                    purchaseDate: true,
                    supplier: { select: { id: true, name: true } },
                    items: {
                        select: {
                            id: true,
                            productId: true,
                            quantity: true,
                            unitPrice: true,
                            sellingPrice: true,
                            totalPrice: true,
                            product: {
                                select: {
                                    id: true,
                                    name: true,
                                    purchasePrice: true,
                                    sellingPrice: true,
                                },
                            },
                        },
                    },
                },
            }),
        });
        return {
            items: pageResult.items.map((purchase) => ({
                ...purchase,
                totalAmount: Number(purchase.totalAmount),
                items: purchase.items.map((item) => ({
                    ...item,
                    unitPrice: Number(item.unitPrice),
                    sellingPrice: item.sellingPrice === null
                        ? Number(item.product.sellingPrice)
                        : Number(item.sellingPrice),
                    totalPrice: Number(item.totalPrice),
                    product: {
                        ...item.product,
                        purchasePrice: Number(item.product.purchasePrice),
                        sellingPrice: Number(item.product.sellingPrice),
                    },
                })),
            })),
            totalCount: pageResult.totalCount,
            page: pageResult.page,
            pageCount: pageResult.pageCount,
            pageSize: pageResult.pageSize,
        };
    } catch (error) {
        console.error("Error fetching paginated purchases:", error);
        throw new Error("Failed to fetch purchases");
    }
}

export async function getPurchase(id: string) {
    try {
        await requirePermission("purchases.view");

        const purchase = await prisma.purchase.findUnique({
            where: { id },
            include: {
                supplier: true,
                items: {
                    include: {
                        product: true,
                    },
                },
            },
        });

        if (!purchase) {
            throw new Error("Purchase not found");
        }

        return serializePurchase(purchase);
    } catch (error) {
        console.error("Error fetching purchase:", error);
        throw new Error("Failed to fetch purchase");
    }
}

export async function createPurchase(data: z.infer<typeof purchaseSchema>) {
    try {
        const user = await requirePermission("purchases.manage");
        const validated = purchaseSchema.parse(data);
        const supplierId = validated.supplierId?.trim() || null;

        const purchaseNumber = `PO-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

        // Make sure every product really exists before creating anything
        const ids = [...new Set(validated.items.map((i) => i.productId))];
        const found = await prisma.product.count({ where: { id: { in: ids } } });
        if (found !== ids.length) {
            throw new UserError("One of the products no longer exists");
        }
        if (supplierId) {
            const supplierExists = await prisma.supplier.count({ where: { id: supplierId } });
            if (!supplierExists) {
                throw new UserError("The selected supplier no longer exists");
            }
        }

        const totalAmount = round2(
            validated.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
        );

        const purchase = await prisma.$transaction(async (tx) => {
            const created = await tx.purchase.create({
                data: {
                    shopId: user.shopId,
                    purchaseNumber,
                    supplierId,
                    totalAmount,
                    status: "pending",
                    items: {
                        create: validated.items.map((item) => ({
                            quantity: item.quantity,
                            unitPrice: item.unitPrice,
                            ...(item.sellingPrice === null ? {} : { sellingPrice: item.sellingPrice }),
                            totalPrice: round2(item.quantity * item.unitPrice),
                            product: {
                                connect: {
                                    id_shopId: { id: item.productId, shopId: user.shopId },
                                },
                            },
                            shop: { connect: { id: user.shopId } },
                        })),
                    },
                },
                include: {
                    items: true,
                },
            });

            await writeAuditLog(tx, {
                shopId: user.shopId,
                userId: user.id,
                action: "purchase.create",
                entityType: "purchase",
                entityId: created.id,
                newData: { purchaseNumber, totalAmount },
            });

            return created;
        });

        revalidatePath("/dashboard/purchases");
        return serializePurchase(purchase);
    } catch (error) {
        console.error("Error creating purchase:", error);
        throw new Error(
            error instanceof UserError ? error.message : "Failed to create purchase"
        );
    }
}

export async function updatePurchase(id: string, data: z.infer<typeof purchaseSchema>) {
    try {
        const user = await requirePermission("purchases.manage");
        const validated = purchaseSchema.parse(data);
        const supplierId = validated.supplierId?.trim() || null;

        const purchase = await prisma.purchase.findUnique({
            where: { id },
            include: { items: true },
        });
        if (!purchase) throw new UserError("Purchase not found");
        if (purchase.status !== "pending") {
            throw new UserError("Only pending purchases can be edited");
        }

        const ids = [...new Set(validated.items.map((i) => i.productId))];
        const found = await prisma.product.count({ where: { id: { in: ids } } });
        if (found !== ids.length) {
            throw new UserError("One of the products no longer exists");
        }
        if (supplierId) {
            const supplierExists = await prisma.supplier.count({ where: { id: supplierId } });
            if (!supplierExists) {
                throw new UserError("The selected supplier no longer exists");
            }
        }

        const totalAmount = round2(
            validated.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
        );

        const updated = await prisma.$transaction(async (tx) => {
            await tx.purchaseItem.deleteMany({ where: { purchaseId: id } });
            return tx.purchase.update({
                where: { id },
                data: {
                    supplierId,
                    totalAmount,
                    items: {
                        create: validated.items.map((item) => ({
                            productId: item.productId,
                            quantity: item.quantity,
                            unitPrice: item.unitPrice,
                            sellingPrice: item.sellingPrice,
                            totalPrice: round2(item.quantity * item.unitPrice),
                        })),
                    },
                },
                include: { supplier: true, items: { include: { product: true } } },
            });
        });

        await writeAuditLog(prisma, {
            shopId: user.shopId,
            userId: user.id,
            action: "purchase.update",
            entityType: "purchase",
            entityId: id,
            newData: { totalAmount },
        });

        revalidatePath("/dashboard/purchases");
        return serializePurchase(updated);
    } catch (error) {
        console.error("Error updating purchase:", error);
        throw new Error(
            error instanceof UserError ? error.message : "Failed to update purchase"
        );
    }
}

export async function deletePurchase(id: string) {
    try {
        const user = await requirePermission("purchases.manage");
        const purchase = await prisma.purchase.findUnique({ where: { id } });
        if (!purchase) throw new UserError("Purchase not found");
        if (purchase.status !== "pending") {
            throw new UserError("Only pending purchases can be deleted");
        }

        await prisma.$transaction(async (tx) => {
            await tx.purchaseItem.deleteMany({ where: { purchaseId: id } });
            await tx.purchase.delete({ where: { id } });
            await writeAuditLog(tx, {
                shopId: user.shopId,
                userId: user.id,
                action: "purchase.delete",
                entityType: "purchase",
                entityId: id,
                oldData: { purchaseNumber: purchase.purchaseNumber, status: purchase.status },
            });
        });

        revalidatePath("/dashboard/purchases");
        return { ok: true };
    } catch (error) {
        console.error("Error deleting purchase:", error);
        throw new Error(
            error instanceof UserError ? error.message : "Failed to delete purchase"
        );
    }
}

export async function receivePurchase(id: string) {
    try {
        const user = await requirePermission("purchases.manage");

        // One transaction: the status flip and the stock increments succeed
        // or fail together, and the "pending -> received" claim is atomic, so
        // a double click can never add the stock twice.
        await prisma.$transaction(async (tx) => {
            const purchase = await tx.purchase.findUnique({
                where: { id },
                include: { items: true },
            });

            if (!purchase) {
                throw new UserError("Purchase not found");
            }
            if (purchase.status !== "pending") {
                throw new UserError(`Purchase is already ${purchase.status}`);
            }

            const claimed = await tx.purchase.updateMany({
                where: { id, status: "pending" },
                data: { status: "received" },
            });
            if (claimed.count === 0) {
                throw new UserError("Purchase was changed by someone else. Refresh and try again.");
            }

            for (const item of purchase.items) {
                const product = await tx.product.findUnique({ where: { id: item.productId } });
                if (!product) throw new UserError("A purchased product no longer exists");
                await ensurePrimaryWarehouseStock(
                    tx,
                    user.shopId,
                    product.id,
                    product.warehouseId,
                    product.stockQuantity ?? 0
                );
                const stockUpdated = await tx.product.updateMany({
                    where: { id: product.id, stockQuantity: product.stockQuantity },
                    data: {
                        stockQuantity: (product.stockQuantity ?? 0) + item.quantity,
                        purchasePrice: item.unitPrice,
                        ...(item.sellingPrice === null ? {} : { sellingPrice: item.sellingPrice }),
                    },
                });
                if (stockUpdated.count !== 1) throw new UserError("Product stock changed. Refresh and retry.");
                await addWarehouseStock(tx, user.shopId, product.id, product.warehouseId, item.quantity);

                await tx.inventoryTransaction.create({
                    data: {
                        shopId: user.shopId,
                        productId: item.productId,
                        warehouseId: product.warehouseId,
                        quantity: item.quantity,
                        transactionType: "stock_in",
                        referenceId: purchase.id,
                        referenceType: "purchase",
                        notes: `Stock received from purchase ${purchase.purchaseNumber}`,
                    },
                });
            }

            await writeAuditLog(tx, {
                shopId: user.shopId,
                userId: user.id,
                action: "purchase.receive",
                entityType: "purchase",
                entityId: id,
                oldData: { status: "pending" },
                newData: { status: "received" },
            });
        });

        const updated = await prisma.purchase.findUniqueOrThrow({ where: { id } });

        revalidatePath("/dashboard/purchases");
        revalidatePath("/dashboard/products");
        revalidatePath("/dashboard/inventory");
        return {
            ...updated,
            totalAmount: Number(updated.totalAmount),
        };
    } catch (error) {
        console.error("Error receiving purchase:", error);
        throw new Error(
            error instanceof UserError ? error.message : "Failed to receive purchase"
        );
    }
}

export async function cancelPurchase(id: string) {
    try {
        const user = await requirePermission("purchases.manage");

        const purchase = await prisma.purchase.findUnique({ where: { id } });
        if (!purchase) {
            throw new UserError("Purchase not found");
        }
        if (purchase.status !== "pending") {
            throw new UserError(`Cannot cancel a ${purchase.status} purchase`);
        }

        // Atomic: only cancels if it is still pending right now
        const claimed = await prisma.purchase.updateMany({
            where: { id, status: "pending" },
            data: { status: "cancelled" },
        });
        if (claimed.count === 0) {
            throw new UserError("Purchase was changed by someone else. Refresh and try again.");
        }

        await writeAuditLog(prisma, {
            shopId: user.shopId,
            userId: user.id,
            action: "purchase.cancel",
            entityType: "purchase",
            entityId: id,
            oldData: { status: "pending" },
            newData: { status: "cancelled" },
        });

        const updated = await prisma.purchase.findUniqueOrThrow({ where: { id } });

        revalidatePath("/dashboard/purchases");
        return {
            ...updated,
            totalAmount: Number(updated.totalAmount),
        };
    } catch (error) {
        console.error("Error cancelling purchase:", error);
        throw new Error(
            error instanceof UserError ? error.message : "Failed to cancel purchase"
        );
    }
}
