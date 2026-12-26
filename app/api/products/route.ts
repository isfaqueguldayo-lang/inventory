import { NextRequest, NextResponse } from "next/server";
import { apiPermissionGuard } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { requireShopContext } from "@/lib/tenant";
import { z } from "zod";

const productSchema = z.object({
    name: z.string().min(2),
    sku: z.string().min(1),
    barcode: z.string().optional(),
    categoryId: z.string().optional(),
    supplierId: z.string().optional(),
    supplierName: z.string().trim().max(200).optional(),
    purchasePrice: z.number().min(0),
    sellingPrice: z.number().min(0),
    stockQuantity: z.number().min(0)
        .refine((quantity) => Number(quantity.toFixed(3)) === quantity, "Stock quantity supports up to 3 decimal places")
        .default(0),
    minimumStock: z.number().min(0)
        .refine((quantity) => Number(quantity.toFixed(3)) === quantity, "Minimum stock supports up to 3 decimal places")
        .default(0),
    description: z.string().optional(),
    imageUrl: z
        .string()
        .max(500)
        .refine((v) => v.startsWith("/uploads/") || v.startsWith("/api/uploads/") || /^https:\/\//.test(v), "Invalid image URL")
        .optional(),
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

export async function GET(request: NextRequest) {
    try {
        const denied = await apiPermissionGuard("products.view");
        if (denied) return denied;

        const { searchParams } = new URL(request.url);
        const search = searchParams.get("search");
        const categoryId = searchParams.get("categoryId");

        const products = await prisma.product.findMany({
            where: {
                ...(search
                    ? {
                        OR: [
                            { name: { contains: search } },
                            { sku: { contains: search } },
                        ],
                    }
                    : {}),
                ...(categoryId ? { categoryId } : {}),
            },
            include: {
                category: true,
                supplier: true,
                warehouse: true,
            },
            orderBy: { createdAt: "desc" },
        });

        return NextResponse.json({
            products: products.map((product) => ({
                ...product,
                purchasePrice: Number(product.purchasePrice),
                sellingPrice: Number(product.sellingPrice),
                stockQuantity: Number(product.stockQuantity ?? 0),
                minimumStock: Number(product.minimumStock ?? 0),
            })),
        });
    } catch (error) {
        console.error("GET /api/products error:", error);
        return NextResponse.json(
            { error: "Failed to fetch products" },
            { status: 500 }
        );
    }
}

export async function POST(request: NextRequest) {
    try {
        const denied = await apiPermissionGuard("products.manage");
        if (denied) return denied;

        const body = await request.json();
        const parsed = productSchema.safeParse(body);

        if (!parsed.success) {
            return NextResponse.json(
                { error: "Validation failed", details: parsed.error.flatten() },
                { status: 400 }
            );
        }

        const existing = await prisma.product.findFirst({
            where: { sku: parsed.data.sku },
        });

        if (existing) {
            return NextResponse.json(
                { error: "SKU already exists" },
                { status: 409 }
            );
        }

        const { shopId } = await requireShopContext();
        const supplierId = parsed.data.supplierId && parsed.data.supplierId !== "other"
            ? parsed.data.supplierId.trim() || null
            : null;
        if (supplierId) {
            const supplierExists = await prisma.supplier.count({ where: { id: supplierId, shopId } });
            if (!supplierExists) {
                return NextResponse.json(
                    { error: "The selected supplier no longer exists" },
                    { status: 400 }
                );
            }
        }
        const product = await prisma.product.create({
            data: {
                ...parsed.data,
                supplierId,
                supplierName: parsed.data.supplierId === "other" ? parsed.data.supplierName?.trim() || null : null,
                shopId,
            },
        });

        return NextResponse.json({
            product: {
                ...product,
                purchasePrice: Number(product.purchasePrice),
                sellingPrice: Number(product.sellingPrice),
                stockQuantity: Number(product.stockQuantity ?? 0),
                minimumStock: Number(product.minimumStock ?? 0),
            },
        }, { status: 201 });
    } catch (error) {
        console.error("POST /api/products error:", error);
        return NextResponse.json(
            { error: "Failed to create product" },
            { status: 500 }
        );
    }
}
