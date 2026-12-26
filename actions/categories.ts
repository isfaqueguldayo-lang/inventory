"use server";

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { revalidatePath } from "next/cache";
import { paginateQuery } from "@/lib/pagination";

const categorySchema = z.object({
    name: z.string().min(2),
    description: z.string().optional(),
});

export async function getcategories() {
    try {
        const { shopId } = await requirePermission("categories.view");

        const categories = await prisma.category.findMany({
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

        return categories;
    } catch (error) {
        console.error("Error fetching categories:", error);
        throw new Error("Failed to fetch categories");
    }
}

export async function getCategoriesPage(input: { page: number; search?: string }) {
    try {
        const { shopId } = await requirePermission("categories.view");
        const pageSize = 20;
        const search = typeof input.search === "string" ? input.search.trim().slice(0, 100) : "";
        const where = search
            ? { shopId, name: { contains: search } }
            : { shopId };
        const pageResult = await paginateQuery({
            page: input.page,
            pageSize,
            count: () => prisma.category.count({ where }),
            fetchPage: (skip) => prisma.category.findMany({
                where,
                orderBy: [{ name: "asc" }, { id: "asc" }],
                skip,
                take: pageSize,
                select: {
                    id: true,
                    name: true,
                    description: true,
                    _count: { select: { products: true } },
                },
            }),
        });
        return pageResult;
    } catch (error) {
        console.error("Error fetching paginated categories:", error);
        throw new Error("Failed to fetch categories");
    }
}

export async function createcategory(data: z.infer<typeof categorySchema>) {
    try {
        const { shopId } = await requirePermission("categories.manage");

        const validated = categorySchema.parse(data);

        const category = await prisma.category.create({
            data: {
                shopId,
                name: validated.name,
                description: validated.description,
            },
        });

        revalidatePath("/dashboard/categories");
        return category;
    } catch (error) {
        console.error("Error creating category:", error);
        throw new Error("Failed to create category");
    }
}

export async function updatecategory(
    id: string,
    data: z.infer<typeof categorySchema>
) {
    try {
        const { shopId } = await requirePermission("categories.manage");

        const validated = categorySchema.parse(data);

        const category = await prisma.category.update({
            where: { id_shopId: { id, shopId } },
            data: {
                name: validated.name,
                description: validated.description,
            },
        });

        revalidatePath("/dashboard/categories");
        return category;
    } catch (error) {
        console.error("Error updating category:", error);
        throw new Error("Failed to update category");
    }
}

export async function deletecategory(id: string) {
    try {
        const { shopId } = await requirePermission("categories.manage");

        // Check if FolderTree has products
        const products = await prisma.product.count({
            where: { categoryId: id, shopId },
        });

        if (products > 0) {
            throw new Error("Cannot delete category with associated products");
        }

        await prisma.category.delete({
            where: { id_shopId: { id, shopId } },
        });

        revalidatePath("/dashboard/categories");
    } catch (error) {
        console.error("Error deleting FolderTree:", error);
        throw new Error("Failed to delete FolderTree");
    }
}