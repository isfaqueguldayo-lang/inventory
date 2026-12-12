import type { Prisma, PrismaClient } from "@prisma/client";

type StockDb = Pick<PrismaClient | Prisma.TransactionClient, "warehouseStock">;

export class WarehouseStockError extends Error {}

export type StockAllocation = {
    warehouseId: string | null;
    quantity: number;
};

export async function ensurePrimaryWarehouseStock(
    db: StockDb,
    productId: string,
    warehouseId: string | null,
    legacyQuantity: number
) {
    if (!warehouseId) return [];
    let stocks = await db.warehouseStock.findMany({ where: { productId } });
    if (stocks.length === 0) {
        await db.warehouseStock.upsert({
            where: { productId_warehouseId: { productId, warehouseId } },
            create: { productId, warehouseId, quantity: legacyQuantity },
            update: {},
        });
        stocks = await db.warehouseStock.findMany({ where: { productId } });
    }
    return stocks;
}

export async function addWarehouseStock(
    db: StockDb,
    productId: string,
    warehouseId: string | null,
    quantity: number
) {
    if (!warehouseId || quantity === 0) return;
    await db.warehouseStock.upsert({
        where: { productId_warehouseId: { productId, warehouseId } },
        create: { productId, warehouseId, quantity },
        update: { quantity: { increment: quantity } },
    });
}

export async function deductWarehouseStock(
    db: StockDb,
    productId: string,
    quantity: number,
    preferredWarehouseId: string | null,
    legacyQuantity: number
): Promise<StockAllocation[]> {
    const stocks = await ensurePrimaryWarehouseStock(
        db,
        productId,
        preferredWarehouseId,
        legacyQuantity
    );
    if (stocks.length === 0) return [{ warehouseId: null, quantity }];

    const available = stocks.reduce((sum, stock) => sum + stock.quantity, 0);
    if (available < quantity) throw new WarehouseStockError("Insufficient stock at the selected warehouses");

    const sortedStocks = [...stocks].sort((a, b) => {
        if (a.warehouseId === preferredWarehouseId) return -1;
        if (b.warehouseId === preferredWarehouseId) return 1;
        return a.warehouseId.localeCompare(b.warehouseId);
    });
    let remaining = quantity;
    const allocations: StockAllocation[] = [];

    for (const stock of sortedStocks) {
        if (remaining === 0) break;
        const allocation = Math.min(stock.quantity, remaining);
        if (allocation <= 0) continue;
        const updated = await db.warehouseStock.updateMany({
            where: { id: stock.id, quantity: { gte: allocation } },
            data: { quantity: { decrement: allocation } },
        });
        if (updated.count !== 1) throw new WarehouseStockError("Warehouse stock changed. Refresh and retry.");
        allocations.push({ warehouseId: stock.warehouseId, quantity: allocation });
        remaining -= allocation;
    }

    if (remaining > 0) throw new WarehouseStockError("Insufficient stock at the selected warehouses");
    return allocations;
}
