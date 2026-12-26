"use server";

import { randomBytes } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { revalidatePath } from "next/cache";
import { paginateQuery } from "@/lib/pagination";
import {
    addWarehouseStock,
    deductWarehouseStock,
    ensurePrimaryWarehouseStock,
} from "@/lib/warehouse-stock";

class ProductError extends Error {}

async function generateUniqueProductSku(shopId: string) {
    for (let attempt = 0; attempt < 5; attempt += 1) {
        const sku = `PRD-${randomBytes(6).toString("hex").toUpperCase()}`;
        const existing = await prisma.product.findFirst({
            where: { sku, shopId },
            select: { id: true },
        });
        if (!existing) return sku;
    }

    throw new ProductError("Unable to generate a unique SKU. Please try again.");
}

const productSchema = z.object({
    name: z.string().min(2),
    sku: z.string().trim().max(100).optional().default(""),
    barcode: z.string().optional(),
    categoryId: z.string().optional(),
    supplierId: z.string().optional(),
    supplierName: z.string().trim().max(200).optional(),
    purchasePrice: z.number().min(0),
    sellingPrice: z.number().min(0),
    stockQuantity: z.number().min(0)
        .refine((quantity) => Number(quantity.toFixed(3)) === quantity, "Stock quantity supports up to 3 decimal places"),
    minimumStock: z.number().min(0)
        .refine((quantity) => Number(quantity.toFixed(3)) === quantity, "Minimum stock supports up to 3 decimal places"),
    description: z.string().optional(),
    imageUrl: z.string().optional(),
    warehouseId: z.string().optional(),
    isActive: z.boolean().default(true),
}).superRefine((data, context) => {
    if (data.supplierId === "other" && !data.supplierName) {
        context.addIssue({
            code: "custom",
            path: ["supplierName"],
            message: "Enter a supplier name",
        });
    }
});

export async function getProducts() {
    try {
        const { shopId } = await requirePermission("products.view");

        const products = await prisma.product.findMany({
            where: { shopId },
            include: {
                category: true,
                supplier: true,
                warehouse: true,
            },
            orderBy: {
                createdAt: "desc",
            },
        });

        return products.map((product) => ({
            ...product,
            purchasePrice: Number(product.purchasePrice),
            sellingPrice: Number(product.sellingPrice),
            stockQuantity: Number(product.stockQuantity ?? 0),
            minimumStock: Number(product.minimumStock ?? 0),
            isActive: product.isActive ?? true,
        }));
    } catch (error) {
        console.error("Error fetching products:", error);
        throw new Error("Failed to fetch products");
    }
}

export async function getProductsPage(input: {
    page: number;
    search?: string;
    lowStockOnly?: boolean;
}) {
    try {
        const { shopId } = await requirePermission("products.view");

        const pageSize = 20;
        const search = typeof input.search === "string" ? input.search.trim().slice(0, 100) : "";
        const lowStockOnly = input.lowStockOnly === true;
        const where = {
            shopId,
            ...(search
                ? {
                    OR: [
                        { name: { contains: search } },
                        { sku: { contains: search } },
                    ],
                }
                : {}),
            ...(lowStockOnly
                ? {
                    isActive: true,
                    stockQuantity: { lte: prisma.product.fields.minimumStock },
                }
                : {}),
        };

        const pageResult = await paginateQuery({
            page: input.page,
            pageSize,
            count: () => prisma.product.count({ where }),
            fetchPage: (skip) => prisma.product.findMany({
                where,
                orderBy: [{ createdAt: "desc" }, { id: "desc" }],
                skip,
                take: pageSize,
                select: {
                    id: true,
                    name: true,
                    sku: true,
                    barcode: true,
                    categoryId: true,
                    supplierId: true,
                    supplierName: true,
                    purchasePrice: true,
                    sellingPrice: true,
                    stockQuantity: true,
                    minimumStock: true,
                    description: true,
                    imageUrl: true,
                    warehouseId: true,
                    isActive: true,
                    createdAt: true,
                    updatedAt: true,
                    category: { select: { id: true, name: true } },
                },
            }),
        });

        return {
            products: pageResult.items.map((product) => ({
                ...product,
                purchasePrice: Number(product.purchasePrice),
                sellingPrice: Number(product.sellingPrice),
                stockQuantity: Number(product.stockQuantity ?? 0),
                minimumStock: Number(product.minimumStock ?? 0),
                isActive: product.isActive ?? true,
            })),
            totalCount: pageResult.totalCount,
            page: pageResult.page,
            pageCount: pageResult.pageCount,
            pageSize: pageResult.pageSize,
        };
    } catch (error) {
        console.error("Error fetching paginated products:", error);
        throw new Error("Failed to fetch products");
    }
}

export async function getProduct(id: string) {
    try {
        const { shopId } = await requirePermission("products.view");

        const product = await prisma.product.findUnique({
            where: { id_shopId: { id, shopId } },
            include: {
                category: true,
                supplier: true,
                warehouse: true,
                warehouseStocks: { include: { warehouse: true }, orderBy: { warehouse: { name: "asc" } } },
            },
        });

        if (!product) {
            throw new Error("Product not found");
        }

        return {
            ...product,
            purchasePrice: Number(product.purchasePrice),
            sellingPrice: Number(product.sellingPrice),
            stockQuantity: Number(product.stockQuantity ?? 0),
            minimumStock: Number(product.minimumStock ?? 0),
            warehouseStocks: product.warehouseStocks.map((stock) => ({
                ...stock,
                quantity: Number(stock.quantity),
            })),
            isActive: product.isActive ?? true,
        };
    } catch (error) {
        console.error("Error fetching product:", error);
        throw new Error("Failed to fetch product");
    }
}

export async function createProduct(data: z.infer<typeof productSchema>) {
    try {
        const { shopId } = await requirePermission("products.manage");

        const validated = productSchema.parse(data);
        const sku = validated.sku || await generateUniqueProductSku(shopId);

        // Check if SKU is unique
        const existingProduct = await prisma.product.findFirst({
            where: { sku, shopId },
        });

        if (existingProduct) {
            throw new ProductError("SKU already exists");
        }

        const supplierId = validated.supplierId && validated.supplierId !== "other"
            ? validated.supplierId.trim() || null
            : null;
        if (supplierId) {
            const supplierExists = await prisma.supplier.count({
                where: { id: supplierId, shopId },
            });
            if (!supplierExists) throw new ProductError("The selected supplier no longer exists");
        }
        const supplierName = validated.supplierId === "other"
            ? validated.supplierName?.trim() || null
            : null;

        const product = await prisma.$transaction(async (tx) => {
            const created = await tx.product.create({
                data: {
                    shopId,
                    name: validated.name,
                    sku,
                    barcode: validated.barcode,
                    categoryId: validated.categoryId,
                    supplierId,
                    supplierName,
                    purchasePrice: validated.purchasePrice,
                    sellingPrice: validated.sellingPrice,
                    stockQuantity: validated.stockQuantity,
                    minimumStock: validated.minimumStock,
                    description: validated.description,
                    imageUrl: validated.imageUrl,
                    warehouseId: validated.warehouseId || null,
                    isActive: validated.isActive,
                },
            });
            const openingStock = Number(created.stockQuantity ?? 0);
            await addWarehouseStock(tx, shopId, created.id, created.warehouseId, openingStock);
            if (openingStock > 0) {
                await tx.inventoryTransaction.create({
                    data: {
                        shopId,
                        productId: created.id,
                        warehouseId: created.warehouseId,
                        quantity: openingStock,
                        transactionType: "stock_in",
                        referenceType: "opening_stock",
                        reason: "Opening balance",
                        notes: "Initial stock entered when product was created",
                    },
                });
            }
            return created;
        });

        revalidatePath("/dashboard/products");
        return {
            ...product,
            purchasePrice: Number(product.purchasePrice),
            sellingPrice: Number(product.sellingPrice),
            stockQuantity: Number(product.stockQuantity ?? 0),
            minimumStock: Number(product.minimumStock ?? 0),
        };
    } catch (error) {
        console.error("Error creating product:", error);
        throw new Error(error instanceof ProductError ? error.message : "Failed to create product");
    }
}

export async function updateProduct(
    id: string,
    data: z.infer<typeof productSchema>
) {
    try {
        const { shopId } = await requirePermission("products.manage");

        const validated = productSchema.parse(data);
        if (!validated.sku) throw new ProductError("SKU is required");
        const supplierId = validated.supplierId && validated.supplierId !== "other"
            ? validated.supplierId.trim() || null
            : null;
        if (supplierId) {
            const supplierExists = await prisma.supplier.count({
                where: { id: supplierId, shopId },
            });
            if (!supplierExists) throw new ProductError("The selected supplier no longer exists");
        }
        const supplierName = validated.supplierId === "other"
            ? validated.supplierName?.trim() || null
            : null;

        const existing = await prisma.product.findUnique({
            where: { id_shopId: { id, shopId } },
            select: { stockQuantity: true, warehouseId: true },
        });
        if (!existing) throw new ProductError("Product not found");
        if (
            validated.stockQuantity !== Number(existing.stockQuantity ?? 0) ||
            (validated.warehouseId || null) !== existing.warehouseId
        ) {
            throw new ProductError("Use Inventory adjustments or warehouse transfers to change stock or its location.");
        }

        const product = await prisma.product.update({
            where: { id_shopId: { id, shopId } },
            data: {
                name: validated.name,
                sku: validated.sku,
                barcode: validated.barcode,
                categoryId: validated.categoryId,
                supplierId,
                supplierName,
                purchasePrice: validated.purchasePrice,
                sellingPrice: validated.sellingPrice,
                minimumStock: validated.minimumStock,
                description: validated.description,
                imageUrl: validated.imageUrl,
                isActive: validated.isActive,
            },
        });

        revalidatePath("/dashboard/products");
        return {
            ...product,
            purchasePrice: Number(product.purchasePrice),
            sellingPrice: Number(product.sellingPrice),
            stockQuantity: Number(product.stockQuantity ?? 0),
            minimumStock: Number(product.minimumStock ?? 0),
        };
    } catch (error) {
        console.error("Error updating product:", error);
        throw new Error(error instanceof ProductError ? error.message : "Failed to update product");
    }
}

export async function deleteProduct(id: string) {
    try {
        const { shopId } = await requirePermission("products.delete");

        // Check if product has related records
        const orderItems = await prisma.orderItem.count({
            where: { productId: id, shopId },
        });

        if (orderItems > 0) {
            throw new Error("Cannot delete product with existing orders");
        }

        await prisma.product.delete({
            where: { id_shopId: { id, shopId } },
        });

        revalidatePath("/dashboard/products");
    } catch (error) {
        console.error("Error deleting product:", error);
        throw new Error("Failed to delete product");
    }
}

export async function updateStock(productId: string, quantity: number) {
    try {
        const { shopId } = await requirePermission("inventory.adjust");
        const adjustment = z.object({
            productId: z.string().uuid(),
            quantity: z.number()
                .refine((value) => value !== 0)
                .refine((value) => Number(value.toFixed(3)) === value, "Quantity supports up to 3 decimal places"),
        }).parse({ productId, quantity });

        const product = await prisma.$transaction(async (tx) => {
            const existing = await tx.product.findUnique({
                where: { id_shopId: { id: adjustment.productId, shopId } },
            });
            if (!existing) throw new ProductError("Product not found");
            const currentQuantity = Number(existing.stockQuantity ?? 0);
            if (adjustment.quantity < 0 && currentQuantity < -adjustment.quantity) {
                throw new ProductError("Insufficient stock");
            }
            await ensurePrimaryWarehouseStock(
                tx,
                shopId,
                existing.id,
                existing.warehouseId,
                currentQuantity
            );
            const allocations = adjustment.quantity < 0
                ? await deductWarehouseStock(
                    tx,
                    shopId,
                    existing.id,
                    -adjustment.quantity,
                    existing.warehouseId,
                    currentQuantity
                )
                : [{ warehouseId: existing.warehouseId, quantity: adjustment.quantity }];
            const updated = await tx.product.updateMany({
                where: { id: existing.id, shopId, stockQuantity: existing.stockQuantity },
                data: { stockQuantity: currentQuantity + adjustment.quantity },
            });
            if (updated.count !== 1) throw new ProductError("Product stock changed. Refresh and retry.");
            if (adjustment.quantity > 0) {
                await addWarehouseStock(tx, shopId, existing.id, existing.warehouseId, adjustment.quantity);
            }
            await tx.inventoryTransaction.createMany({
                data: allocations.map((allocation) => ({
                    shopId,
                    productId: existing.id,
                    warehouseId: allocation.warehouseId,
                    quantity: adjustment.quantity > 0 ? allocation.quantity : -allocation.quantity,
                    transactionType: adjustment.quantity > 0 ? "stock_in" : "stock_out",
                    referenceType: "manual",
                    reason: "Correction",
                    notes: "Stock updated manually",
                })),
            });
            return tx.product.findUniqueOrThrow({
                where: { id_shopId: { id: existing.id, shopId } },
            });
        });

        revalidatePath("/dashboard/products");
        revalidatePath("/dashboard/inventory");
        return {
            ...product,
            purchasePrice: Number(product.purchasePrice),
            sellingPrice: Number(product.sellingPrice),
            stockQuantity: Number(product.stockQuantity ?? 0),
            minimumStock: Number(product.minimumStock ?? 0),
        };
    } catch (error) {
        console.error("Error updating stock:", error);
        throw new Error(error instanceof ProductError ? error.message : "Failed to update stock");
    }
}