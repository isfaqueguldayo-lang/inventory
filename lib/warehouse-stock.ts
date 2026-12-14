import type { Prisma } from "@prisma/client";

type StockDb = Pick<Prisma.TransactionClient, "warehouseStock">;

function warehouseStocks(db: unknown) {
    return (db as StockDb).warehouseStock;
}

export class WarehouseStockError extends Error {}

export type StockAllocation = {
    warehouseId: string | null;
    quantity: number;
};

export async function ensurePrimaryWarehouseStock(
    db: unknown,
    shopId: string,
    productId: string,
    warehouseId: string | null,
    legacyQuantity: number
) {
    if (!warehouseId) return [];
    const stockDb = warehouseStocks(db);
    let stocks = await stockDb.findMany({ where: { productId } });
    if (stocks.length === 0) {
        await stockDb.upsert({
            where: { productId_warehouseId: { productId, warehouseId } },
            create: { shopId, productId, warehouseId, quantity: legacyQuantity },
            update: {},
        });
        stocks = await stockDb.findMany({ where: { productId } });
    }
    return stocks;
}

export async function addWarehouseStock(
    db: unknown,
    shopId: string,
    productId: string,
    warehouseId: string | null,
    quantity: number
) {
    if (!warehouseId || quantity === 0) return;
    await warehouseStocks(db).upsert({
        where: { productId_warehouseId: { productId, warehouseId } },
        create: { shopId, productId, warehouseId, quantity },
        update: { quantity: { increment: quantity } },
    });
}

export async function deductWarehouseStock(
    db: unknown,
    shopId: string,
    productId: string,
    quantity: number,
    preferredWarehouseId: string | null,
    legacyQuantity: number
): Promise<StockAllocation[]> {
    const stockDb = warehouseStocks(db);
    const stocks = await ensurePrimaryWarehouseStock(
        db,
        shopId,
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
        const updated = await stockDb.updateMany({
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
