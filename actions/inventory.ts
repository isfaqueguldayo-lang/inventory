"use server";

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { writeAuditLog } from "@/lib/audit";
import { revalidatePath } from "next/cache";
import { paginateQuery } from "@/lib/pagination";
import { randomUUID } from "crypto";
import { addWarehouseStock, ensurePrimaryWarehouseStock } from "@/lib/warehouse-stock";

class UserError extends Error {}

const adjustSchema = z.object({
    productId: z.string().min(1),
    quantity: z.number().int(),
    reason: z.enum(["Damage", "Theft", "Return", "Correction", "Other"]),
    warehouseId: z.string().uuid().optional(),
    notes: z.string().max(500).optional(),
});

export async function getInventoryTransactions() {
    try {
        await requirePermission("inventory.view");

        const transactions = await prisma.inventoryTransaction.findMany({
            include: {
                product: true,
                warehouse: true,
            },
            orderBy: {
                createdAt: "desc",
            },
            take: 100,
        });

        return transactions.map((t) => ({
            ...t,
            product: t.product
                ? {
                    ...t.product,
                    purchasePrice: Number(t.product.purchasePrice),
                    sellingPrice: Number(t.product.sellingPrice),
                }
                : t.product,
        }));
    } catch (error) {
        console.error("Error fetching inventory transactions:", error);
        throw new Error("Failed to fetch inventory transactions");
    }
}

export async function getInventoryTransactionsPage(input: { page: number; search?: string }) {
    try {
        await requirePermission("inventory.view");
        const pageSize = 20;
        const search = typeof input.search === "string" ? input.search.trim().slice(0, 100) : "";
        const where = search
            ? {
                OR: [
                    { transactionType: { contains: search } },
                    { referenceType: { contains: search } },
                    { reason: { contains: search } },
                    { notes: { contains: search } },
                    { product: { is: { name: { contains: search } } } },
                    { product: { is: { sku: { contains: search } } } },
                ],
            }
            : {};
        const pageResult = await paginateQuery({
            page: input.page,
            pageSize,
            count: () => prisma.inventoryTransaction.count({ where }),
            fetchPage: (skip) => prisma.inventoryTransaction.findMany({
                where,
                orderBy: [{ createdAt: "desc" }, { id: "desc" }],
                skip,
                take: pageSize,
                select: {
                    id: true,
                    productId: true,
                    warehouseId: true,
                    quantity: true,
                    transactionType: true,
                    referenceId: true,
                    referenceType: true,
                    notes: true,
                    reason: true,
                    createdAt: true,
                    product: { select: { id: true, name: true, sku: true } },
                    warehouse: { select: { id: true, name: true } },
                },
            }),
        });
        return pageResult;
    } catch (error) {
        console.error("Error fetching paginated inventory transactions:", error);
        throw new Error("Failed to fetch inventory transactions");
    }
}

export async function getInventoryProductOptions() {
    try {
        await requirePermission("inventory.view");
        return prisma.product.findMany({
            where: { isActive: true },
            orderBy: { name: "asc" },
            select: { id: true, name: true, stockQuantity: true, warehouseId: true },
        });
    } catch (error) {
        console.error("Error fetching inventory product options:", error);
        throw new Error("Failed to fetch inventory products");
    }
}

export async function getInventoryWarehouses() {
    try {
        await requirePermission("inventory.view");
        return prisma.warehouse.findMany({
            where: { isActive: true },
            orderBy: { name: "asc" },
            select: { id: true, name: true },
        });
    } catch (error) {
        console.error("Error fetching inventory warehouses:", error);
        throw new Error("Failed to fetch inventory warehouses");
    }
}

export async function getWarehouseTransferOptions() {
    try {
        await requirePermission("warehouses.view");
        const [warehouses, products] = await Promise.all([
            prisma.warehouse.findMany({
                orderBy: { name: "asc" },
                select: { id: true, name: true, isActive: true },
            }),
            prisma.product.findMany({
                where: { stockQuantity: { gt: 0 } },
                orderBy: { name: "asc" },
                select: {
                    id: true,
                    name: true,
                    sku: true,
                    stockQuantity: true,
                    warehouseId: true,
                    warehouseStocks: {
                        select: {
                            warehouseId: true,
                            quantity: true,
                            warehouse: { select: { name: true } },
                        },
                    },
                },
            }),
        ]);
        return {
            warehouses,
            products: products.map((product) => ({
                id: product.id,
                name: product.name,
                sku: product.sku,
                stockQuantity: product.stockQuantity ?? 0,
                stocks: product.warehouseStocks.length
                    ? product.warehouseStocks.map((stock) => ({
                        warehouseId: stock.warehouseId,
                        warehouseName: stock.warehouse.name,
                        quantity: stock.quantity,
                    }))
                    : product.warehouseId
                        ? [{
                            warehouseId: product.warehouseId,
                            warehouseName: warehouses.find((warehouse) => warehouse.id === product.warehouseId)?.name ?? "Warehouse",
                            quantity: product.stockQuantity ?? 0,
                        }]
                        : [],
            })),
        };
    } catch (error) {
        console.error("Error fetching warehouse transfer options:", error);
        throw new Error("Failed to fetch warehouse transfer options");
    }
}

export async function adjustStock(
    productId: string,
    quantity: number,
    reason: string,
    warehouseId?: string,
    notes?: string
) {
    try {
        const user = await requirePermission("inventory.adjust");
        const input = adjustSchema.parse({ productId, quantity, reason, warehouseId, notes });

        if (input.quantity === 0) {
            throw new UserError("Quantity must be non-zero");
        }

        const transaction = await prisma.$transaction(async (tx) => {
            const product = await tx.product.findUnique({ where: { id: input.productId } });
            if (!product) throw new UserError("Product not found");
            const targetWarehouseId = input.warehouseId ?? product.warehouseId;

            if (targetWarehouseId) {
                const warehouse = await tx.warehouse.findUnique({ where: { id: targetWarehouseId }, select: { id: true } });
                if (!warehouse) throw new UserError("Warehouse not found");
                await ensurePrimaryWarehouseStock(
                    tx,
                    user.shopId,
                    product.id,
                    product.warehouseId,
                    product.stockQuantity ?? 0
                );
                const stock = await tx.warehouseStock.upsert({
                    where: { productId_warehouseId: { productId: product.id, warehouseId: targetWarehouseId } },
                    create: { shopId: user.shopId, productId: product.id, warehouseId: targetWarehouseId, quantity: 0 },
                    update: {},
                });
                const locationUpdate = await tx.warehouseStock.updateMany({
                    where: input.quantity < 0
                        ? { id: stock.id, quantity: { gte: -input.quantity } }
                        : { id: stock.id },
                    data: { quantity: { increment: input.quantity } },
                });
                if (locationUpdate.count === 0) throw new UserError("Insufficient stock at this warehouse");
            }

            const currentQuantity = product.stockQuantity ?? 0;
            if (input.quantity < 0 && currentQuantity < -input.quantity) {
                throw new UserError("Insufficient total stock for this adjustment");
            }
            const productUpdate = await tx.product.updateMany({
                where: { id: product.id, stockQuantity: product.stockQuantity },
                data: { stockQuantity: currentQuantity + input.quantity },
            });
            if (productUpdate.count === 0) throw new UserError("Insufficient total stock for this adjustment");

            const transactionType = input.quantity > 0 ? "stock_in" : "stock_out";
            const created = await tx.inventoryTransaction.create({
                data: {
                    shopId: user.shopId,
                    productId: input.productId,
                    warehouseId: targetWarehouseId,
                    quantity: input.quantity,
                    transactionType,
                    referenceType: "adjustment",
                    reason: input.reason,
                    notes: input.notes || `${input.reason} adjustment`,
                },
            });

            await writeAuditLog(tx, {
                shopId: user.shopId,
                userId: user.id,
                action: "stock.adjust",
                entityType: "product",
                entityId: input.productId,
                newData: {
                    quantity: input.quantity,
                    reason: input.reason,
                    warehouseId: targetWarehouseId,
                    notes: input.notes ?? null,
                },
            });

            return created;
        });

        revalidatePath("/dashboard/inventory");
        revalidatePath("/dashboard/products");
        revalidatePath("/dashboard/warehouses");
        return transaction;
    } catch (error) {
        console.error("Error adjusting stock:", error);
        throw new Error(
            error instanceof UserError
                ? error.message
                : error instanceof Error && (error.message === "Unauthorized" || error.message === "Forbidden")
                    ? error.message
                    : "Failed to adjust stock"
        );
    }
}

const transferSchema = z.object({
    productId: z.string().uuid(),
    fromWarehouseId: z.string().uuid(),
    toWarehouseId: z.string().uuid(),
    quantity: z.number().int().positive(),
    notes: z.string().trim().max(500).optional(),
});

export async function transferStock(
    productId: string,
    fromWarehouseId: string,
    toWarehouseId: string,
    quantity: number,
    notes?: string
) {
    try {
        const user = await requirePermission("warehouses.manage");
        const input = transferSchema.parse({ productId, fromWarehouseId, toWarehouseId, quantity, notes });
        if (input.fromWarehouseId === input.toWarehouseId) {
            throw new UserError("Cannot transfer to the same warehouse");
        }

        const result = await prisma.$transaction(async (tx) => {
            const [product, from, to] = await Promise.all([
                tx.product.findUnique({ where: { id: input.productId } }),
                tx.warehouse.findUnique({ where: { id: input.fromWarehouseId } }),
                tx.warehouse.findUnique({ where: { id: input.toWarehouseId } }),
            ]);

            if (!product) throw new UserError("Product not found");
            if (!from || !to) throw new UserError("Warehouse not found");
            if (to.isActive === false) throw new UserError("Destination warehouse is inactive");
            const stocks = await ensurePrimaryWarehouseStock(
                tx,
                user.shopId,
                input.productId,
                product.warehouseId,
                product.stockQuantity ?? 0
            );
            const sourceStock = stocks.find((stock) => stock.warehouseId === input.fromWarehouseId);
            if (!sourceStock || input.quantity > sourceStock.quantity) {
                throw new UserError("Insufficient stock at the source warehouse");
            }
            const updatedSource = await tx.warehouseStock.updateMany({
                where: { id: sourceStock.id, quantity: { gte: input.quantity } },
                data: { quantity: { decrement: input.quantity } },
            });
            if (updatedSource.count === 0) throw new UserError("Source stock changed. Refresh and retry.");
            await addWarehouseStock(tx, user.shopId, input.productId, input.toWarehouseId, input.quantity);
            if (sourceStock.quantity === input.quantity) {
                await tx.product.update({ where: { id: input.productId }, data: { warehouseId: input.toWarehouseId } });
            }

            const transferId = randomUUID();
            const transaction1 = await tx.inventoryTransaction.create({
                data: {
                    shopId: user.shopId,
                    productId: input.productId,
                    referenceId: transferId,
                    quantity: -input.quantity,
                    warehouseId: input.fromWarehouseId,
                    transactionType: "transfer_out",
                    referenceType: "transfer",
                    reason: "Warehouse transfer",
                    notes: [`Transferred to warehouse ${to.name}`, input.notes].filter(Boolean).join(" · "),
                },
            });
            const transaction2 = await tx.inventoryTransaction.create({
                data: {
                    shopId: user.shopId,
                    productId: input.productId,
                    referenceId: transferId,
                    quantity: input.quantity,
                    warehouseId: input.toWarehouseId,
                    transactionType: "transfer_in",
                    referenceType: "transfer",
                    reason: "Warehouse transfer",
                    notes: [`Received from warehouse ${from.name}`, input.notes].filter(Boolean).join(" · "),
                },
            });

            await writeAuditLog(tx, {
                shopId: user.shopId,
                userId: user.id,
                action: "stock.transfer",
                entityType: "product",
                entityId: input.productId,
                oldData: { warehouseId: input.fromWarehouseId },
                newData: { warehouseId: input.toWarehouseId, quantity: input.quantity, notes: input.notes ?? null },
            });

            return { transaction1, transaction2 };
        });

        revalidatePath("/dashboard/inventory");
        revalidatePath("/dashboard/products");
        revalidatePath("/dashboard/warehouses");
        return result;
    } catch (error) {
        console.error("Error transferring stock:", error);
        throw new Error(
            error instanceof UserError
                ? error.message
                : error instanceof Error && (error.message === "Unauthorized" || error.message === "Forbidden")
                    ? error.message
                    : "Failed to transfer stock"
        );
    }
}
