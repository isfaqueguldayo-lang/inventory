"use server";

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { revalidatePath } from "next/cache";
import { paginateQuery } from "@/lib/pagination";

const warehouseSchema = z.object({
    name: z.string().min(2),
    location: z.string().optional(),
    isActive: z.boolean().default(true),
});

export async function getWarehouses() {
    try {
        const { shopId } = await requirePermission("warehouses.view");

        const warehouses = await prisma.warehouse.findMany({
            where: { shopId },
            include: {
                _count: {
                    select: { products: true },
                },
            },
            orderBy: {
                name: "asc",
            },
        });

        return warehouses;
    } catch (error) {
        console.error("Error fetching warehouses:", error);
        throw new Error("Failed to fetch warehouses");
    }
}

export async function getWarehousesPage(input: { page: number; search?: string }) {
    try {
        const { shopId } = await requirePermission("warehouses.view");
        const pageSize = 20;
        const search = typeof input.search === "string" ? input.search.trim().slice(0, 100) : "";
        const where = search
            ? {
                shopId,
                OR: [
                    { name: { contains: search } },
                    { location: { contains: search } },
                ],
            }
            : { shopId };
        const pageResult = await paginateQuery({
            page: input.page,
            pageSize,
            count: () => prisma.warehouse.count({ where }),
            fetchPage: (skip) => prisma.warehouse.findMany({
                where,
                orderBy: [{ name: "asc" }, { id: "asc" }],
                skip,
                take: pageSize,
                select: {
                    id: true,
                    name: true,
                    location: true,
                    isActive: true,
                    _count: { select: { products: true } },
                },
            }),
        });
        return pageResult;
    } catch (error) {
        console.error("Error fetching paginated warehouses:", error);
        throw new Error("Failed to fetch warehouses");
    }
}

export async function getWarehouse(id: string) {
    try {
        const { shopId } = await requirePermission("warehouses.view");

        const warehouse = await prisma.warehouse.findUnique({
            where: { id_shopId: { id, shopId } },
            include: {
                products: true,
            },
        });

        if (!warehouse) {
            throw new Error("Warehouse not found");
        }

        return warehouse;
    } catch (error) {
        console.error("Error fetching warehouse:", error);
        throw new Error("Failed to fetch warehouse");
    }
}

export async function createWarehouse(data: z.infer<typeof warehouseSchema>) {
    try {
        const { shopId } = await requirePermission("warehouses.manage");

        const validated = warehouseSchema.parse(data);

        const warehouse = await prisma.warehouse.create({
            data: {
                shopId,
                name: validated.name,
                location: validated.location || null,
                isActive: validated.isActive,
            },
        });

        revalidatePath("/dashboard/warehouses");
        return warehouse;
    } catch (error) {
        console.error("Error creating warehouse:", error);
        throw new Error("Failed to create warehouse");
    }
}

export async function updateWarehouse(
    id: string,
    data: z.infer<typeof warehouseSchema>
) {
    try {
        const { shopId } = await requirePermission("warehouses.manage");

        const validated = warehouseSchema.parse(data);

        const warehouse = await prisma.warehouse.update({
            where: { id_shopId: { id, shopId } },
            data: {
                name: validated.name,
                location: validated.location || null,
                isActive: validated.isActive,
            },
        });

        revalidatePath("/dashboard/warehouses");
        return warehouse;
    } catch (error) {
        console.error("Error updating warehouse:", error);
        throw new Error("Failed to update warehouse");
    }
}

export async function deleteWarehouse(id: string) {
    try {
        const { shopId } = await requirePermission("warehouses.manage");

        const [products, stocks, transactions] = await Promise.all([
            prisma.product.count({ where: { warehouseId: id, shopId } }),
            prisma.warehouseStock.count({ where: { warehouseId: id, shopId, quantity: { gt: 0 } } }),
            prisma.inventoryTransaction.count({ where: { warehouseId: id, shopId } }),
        ]);

        if (products > 0 || stocks > 0 || transactions > 0) {
            throw new Error("Cannot delete a warehouse with assigned products, stock, or movement history");
        }

        await prisma.warehouse.delete({
            where: { id_shopId: { id, shopId } },
        });

        revalidatePath("/dashboard/warehouses");
    } catch (error) {
        console.error("Error deleting warehouse:", error);
        throw new Error("Failed to delete warehouse");
    }
}