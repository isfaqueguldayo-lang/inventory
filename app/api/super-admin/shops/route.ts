import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { PERMISSIONS } from "@/lib/permissions";
import { apiSuperAdminGuard } from "@/lib/tenant";
import { prismaAuth } from "@/lib/prisma";
import { getWalkInCustomerUpsertArgs } from "@/lib/walk-in-customer";

const passwordSchema = z.string()
    .min(8)
    .max(72)
    .regex(/[A-Za-z]/, "Password must contain a letter")
    .regex(/[0-9]/, "Password must contain a number");

const createShopSchema = z.object({
    shopName: z.string().trim().min(2).max(255),
    adminName: z.string().trim().min(2).max(255),
    adminEmail: z.string().trim().email().max(255),
    adminPassword: passwordSchema,
    expiresAt: z.string().datetime().optional().or(z.literal("")),
    phone: z.string().trim().max(50).optional(),
    address: z.string().trim().max(2000).optional(),
});

const updateShopSchema = z.object({
    shopId: z.string().uuid(),
    isActive: z.boolean().optional(),
    expiresAt: z.string().datetime().optional().nullable(),
    adminPassword: passwordSchema.optional(),
}).refine(
    (data) => data.isActive !== undefined || data.expiresAt !== undefined || data.adminPassword !== undefined,
    "At least one shop update is required"
);

function slugify(value: string) {
    return value
        .normalize("NFKD")
        .toLowerCase()
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
}

export async function GET() {
    const denied = await apiSuperAdminGuard();
    if (denied) return denied;

    try {
        const shops = await prismaAuth.shop.findMany({
            orderBy: { createdAt: "desc" },
            include: { _count: { select: { users: true, orders: true } } },
        });
        return NextResponse.json({ shops });
    } catch (error) {
        console.error("GET /api/super-admin/shops error:", error);
        return NextResponse.json({ error: "Failed to fetch shops" }, { status: 500 });
    }
}

export async function POST(request: NextRequest) {
    const denied = await apiSuperAdminGuard();
    if (denied) return denied;

    try {
        const parsed = createShopSchema.safeParse(await request.json());
        if (!parsed.success) {
            return NextResponse.json(
                { error: "Validation failed", details: parsed.error.flatten() },
                { status: 400 }
            );
        }

        const data = parsed.data;
        const slug = slugify(data.shopName);
        if (!slug) {
            return NextResponse.json({ error: "Shop name must include letters or numbers" }, { status: 400 });
        }

        const existingUser = await prismaAuth.user.findUnique({
            where: { email: data.adminEmail.toLowerCase() },
            select: { id: true },
        });
        if (existingUser) {
            return NextResponse.json({ error: "A user with this email already exists" }, { status: 409 });
        }
        const adminRole = await prismaAuth.role.findUnique({ where: { name: "Admin" } });
        if (!adminRole) {
            return NextResponse.json({ error: "Admin role is not configured" }, { status: 500 });
        }

        const shop = await prismaAuth.$transaction(async (tx) => {
            const createdShop = await tx.shop.create({
                data: {
                    name: data.shopName,
                    slug,
                    phone: data.phone || null,
                    address: data.address || null,
                    expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
                },
            });
            await tx.user.create({
                data: {
                    name: data.adminName,
                    email: data.adminEmail.toLowerCase(),
                    passwordHash: await bcrypt.hash(data.adminPassword, 10),
                    roleId: adminRole.id,
                    permissions: [...PERMISSIONS],
                    shopId: createdShop.id,
                    isActive: true,
                },
            });
            await tx.shopSettings.create({
                data: {
                    shopId: createdShop.id,
                    shopName: createdShop.name,
                    phone: createdShop.phone,
                    address: createdShop.address,
                },
            });
            await tx.customer.upsert(getWalkInCustomerUpsertArgs(createdShop.id));
            return createdShop;
        });

        return NextResponse.json({ shop }, { status: 201 });
    } catch (error) {
        console.error("POST /api/super-admin/shops error:", error);
        if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
            return NextResponse.json({ error: "A shop slug or Admin email already exists" }, { status: 409 });
        }
        return NextResponse.json({ error: "Failed to create shop" }, { status: 500 });
    }
}

export async function PATCH(request: NextRequest) {
    const denied = await apiSuperAdminGuard();
    if (denied) return denied;

    try {
        const parsed = updateShopSchema.safeParse(await request.json());
        if (!parsed.success) {
            return NextResponse.json(
                { error: "Validation failed", details: parsed.error.flatten() },
                { status: 400 }
            );
        }

        const data = parsed.data;
        const shop = await prismaAuth.$transaction(async (tx) => {
            const existing = await tx.shop.findUnique({ where: { id: data.shopId } });
            if (!existing) throw new Error("Shop not found");
            const update: { isActive?: boolean; expiresAt?: Date | null } = {};
            if (data.isActive !== undefined) update.isActive = data.isActive;
            if (data.expiresAt !== undefined) {
                update.expiresAt = data.expiresAt ? new Date(data.expiresAt) : null;
            }
            const updated = Object.keys(update).length
                ? await tx.shop.update({ where: { id: data.shopId }, data: update })
                : existing;

            if (data.adminPassword) {
                const admin = await tx.user.findFirst({
                    where: {
                        shopId: data.shopId,
                        isSuperAdmin: false,
                        role: { is: { name: "Admin" } },
                    },
                    orderBy: { createdAt: "asc" },
                    select: { id: true },
                });
                if (!admin) throw new Error("Shop Admin user not found");
                await tx.user.update({
                    where: { id_shopId: { id: admin.id, shopId: data.shopId } },
                    data: { passwordHash: await bcrypt.hash(data.adminPassword, 10) },
                });
            }
            return updated;
        });
        return NextResponse.json({ shop });
    } catch (error) {
        console.error("PATCH /api/super-admin/shops error:", error);
        if (error instanceof Error && error.message === "Shop Admin user not found") {
            return NextResponse.json({ error: error.message }, { status: 404 });
        }
        if (error instanceof Error && error.message === "Shop not found") {
            return NextResponse.json({ error: error.message }, { status: 404 });
        }
        return NextResponse.json({ error: "Failed to update shop" }, { status: 500 });
    }
}
