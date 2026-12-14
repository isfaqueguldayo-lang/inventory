import "dotenv/config";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
    const products = await prisma.product.findMany({
        where: { warehouseId: { not: null } },
        select: { id: true, shopId: true, warehouseId: true, stockQuantity: true },
    });

    for (const product of products) {
        if (!product.warehouseId) continue;
        await prisma.warehouseStock.upsert({
            where: {
                productId_warehouseId: {
                    productId: product.id,
                    warehouseId: product.warehouseId,
                },
            },
            create: {
                shopId: product.shopId,
                productId: product.id,
                warehouseId: product.warehouseId,
                quantity: product.stockQuantity ?? 0,
            },
            update: {},
        });
    }

    console.log(`Warehouse stock rows checked for ${products.length} products.`);
}

main()
    .catch((error: unknown) => {
        console.error("Warehouse stock backfill failed:", error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
