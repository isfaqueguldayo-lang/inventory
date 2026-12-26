"use server";

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { revalidatePath } from "next/cache";
import { paginateQuery } from "@/lib/pagination";

const supplierSchema = z.object({
    name: z.string().min(2),
    email: z.string().email().optional().or(z.literal("")),
    phone: z.string().optional(),
    address: z.string().optional(),
    company: z.string().optional(),
});

export async function getSuppliers() {
    try {
        const { shopId } = await requirePermission("suppliers.view");

        const suppliers = await prisma.supplier.findMany({
            where: { shopId },
            include: {
                _count: {
                    select: { products: true, purchases: true },
                },
            },
            orderBy: {
                name: "asc",
            },
        });

        return suppliers;
    } catch (error) {
        console.error("Error fetching suppliers:", error);
        throw new Error("Failed to fetch suppliers");
    }
}

export async function getSuppliersPage(input: { page: number; search?: string }) {
    try {
        const { shopId } = await requirePermission("suppliers.view");
        const pageSize = 20;
        const search = typeof input.search === "string" ? input.search.trim().slice(0, 100) : "";
        const where = search
            ? {
                shopId,
                OR: [
                    { name: { contains: search } },
                    { company: { contains: search } },
                    { email: { contains: search } },
                    { phone: { contains: search } },
                ],
            }
            : { shopId };
        const pageResult = await paginateQuery({
            page: input.page,
            pageSize,
            count: () => prisma.supplier.count({ where }),
            fetchPage: (skip) => prisma.supplier.findMany({
                where,
                orderBy: [{ name: "asc" }, { id: "asc" }],
                skip,
                take: pageSize,
                select: {
                    id: true,
                    name: true,
                    email: true,
                    phone: true,
                    address: true,
                    company: true,
                    _count: { select: { products: true, purchases: true } },
                },
            }),
        });
        return pageResult;
    } catch (error) {
        console.error("Error fetching paginated suppliers:", error);
        throw new Error("Failed to fetch suppliers");
    }
}

export async function getSupplier(id: string) {
    try {
        const { shopId } = await requirePermission("suppliers.view");

        const supplier = await prisma.supplier.findUnique({
            where: { id_shopId: { id, shopId } },
            include: {
                products: true,
                purchases: true,
            },
        });

        if (!supplier) {
            throw new Error("Supplier not found");
        }

        return supplier;
    } catch (error) {
        console.error("Error fetching supplier:", error);
        throw new Error("Failed to fetch supplier");
    }
}

export async function createSupplier(data: z.infer<typeof supplierSchema>) {
    try {
        const { shopId } = await requirePermission("suppliers.manage");

        const validated = supplierSchema.parse(data);

        const supplier = await prisma.supplier.create({
            data: {
                shopId,
                name: validated.name,
                email: validated.email || null,
                phone: validated.phone || null,
                address: validated.address || null,
                company: validated.company || null,
            },
        });

        revalidatePath("/dashboard/suppliers");
        return supplier;
    } catch (error) {
        console.error("Error creating supplier:", error);
        throw new Error("Failed to create supplier");
    }
}

export async function updateSupplier(
    id: string,
    data: z.infer<typeof supplierSchema>
) {
    try {
        const { shopId } = await requirePermission("suppliers.manage");

        const validated = supplierSchema.parse(data);

        const supplier = await prisma.supplier.update({
            where: { id_shopId: { id, shopId } },
            data: {
                name: validated.name,
                email: validated.email || null,
                phone: validated.phone || null,
                address: validated.address || null,
                company: validated.company || null,
            },
        });

        revalidatePath("/dashboard/suppliers");
        return supplier;
    } catch (error) {
        console.error("Error updating supplier:", error);
        throw new Error("Failed to update supplier");
    }
}

export async function deleteSupplier(id: string) {
    try {
        const { shopId } = await requirePermission("suppliers.manage");

        // Check if supplier has products or purchases
        const products = await prisma.product.count({
            where: { supplierId: id, shopId },
        });

        const purchases = await prisma.purchase.count({
            where: { supplierId: id, shopId },
        });

        if (products > 0 || purchases > 0) {
            throw new Error("Cannot delete supplier with associated products or purchases");
        }

        await prisma.supplier.delete({
            where: { id_shopId: { id, shopId } },
        });

        revalidatePath("/dashboard/suppliers");
    } catch (error) {
        console.error("Error deleting supplier:", error);
        throw new Error("Failed to delete supplier");
    }
}