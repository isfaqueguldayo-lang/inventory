"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";

const shopSettingsSchema = z.object({
    shopName: z.string().trim().min(1).max(255),
    phone: z.string().trim().max(50).optional(),
    address: z.string().trim().max(2000).optional(),
    footerNote: z.string().trim().max(500).optional(),
    logoUrl: z.string().trim().max(500).refine(
        (value) => !value || value.startsWith("/") || value.startsWith("https://"),
        "Use a site-relative path or HTTPS image URL"
    ).optional(),
});

export async function getShopSettings() {
    const user = await requirePermission("settings.view");
    const settings = await prisma.shopSettings.findUnique({ where: { shopId: user.shopId } });
    return settings ?? {
        id: user.shopId,
        shopId: user.shopId,
        shopName: "My Shop",
        phone: null,
        address: null,
        logoUrl: null,
        footerNote: null,
        updatedAt: new Date(0),
    };
}

export async function updateShopSettings(input: z.infer<typeof shopSettingsSchema>) {
    try {
        const user = await requirePermission("settings.manage");
        const settings = shopSettingsSchema.parse(input);
        const saved = await prisma.shopSettings.upsert({
            where: { shopId: user.shopId },
            create: {
                shopId: user.shopId,
                shopName: settings.shopName,
                phone: settings.phone || null,
                address: settings.address || null,
                logoUrl: settings.logoUrl || null,
                footerNote: settings.footerNote || null,
            },
            update: {
                shopName: settings.shopName,
                phone: settings.phone || null,
                address: settings.address || null,
                logoUrl: settings.logoUrl || null,
                footerNote: settings.footerNote || null,
            },
        });

        revalidatePath("/dashboard/settings");
        revalidatePath("/dashboard/orders");
        return { ok: true as const, settings: saved };
    } catch (error) {
        console.error("Error saving shop settings:", error);
        return {
            ok: false as const,
            error: error instanceof z.ZodError
                ? error.issues[0]?.message ?? "Invalid shop details"
                : error instanceof Error && (error.message === "Unauthorized" || error.message === "Forbidden")
                    ? error.message
                    : "Failed to save shop settings",
        };
    }
}
