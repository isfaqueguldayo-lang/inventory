import { Prisma, PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as typeof globalThis & {
    prismaAuth?: PrismaClient;
    prismaTenant?: ReturnType<typeof createTenantClient>;
};

const tenantModels = new Set([
    "User",
    "Category",
    "Supplier",
    "Warehouse",
    "Product",
    "WarehouseStock",
    "Customer",
    "ShopSettings",
    "Order",
    "OrderItem",
    "OrderPayment",
    "CustomerPayment",
    "Purchase",
    "PurchaseItem",
    "QarzLoan",
    "QarzPayment",
    "InterestTier",
    "InventoryTransaction",
    "Notification",
    "AuditLog",
]);

const nestedTenantModels: Record<string, Record<string, string>> = {
    Order: { items: "OrderItem", payments: "OrderPayment" },
    Purchase: { items: "PurchaseItem" },
};

function injectShopId(value: unknown, model: string, shopId: string, nested = false): unknown {
    if (Array.isArray(value)) {
        return value.map((item) => injectShopId(item, model, shopId, nested));
    }
    if (!value || typeof value !== "object") return value;

    const output: Record<string, unknown> = { ...(value as Record<string, unknown>) };
    if (nested) {
        output.shop = { connect: { id: shopId } };
    } else {
        output.shopId = shopId;
    }

    for (const [relation, childModel] of Object.entries(nestedTenantModels[model] ?? {})) {
        const nested = output[relation];
        if (!nested || typeof nested !== "object") continue;
        const nestedValue = nested as Record<string, unknown>;
        for (const operation of ["create", "createMany"] as const) {
            if (operation in nestedValue) {
                const nestedWrite = nestedValue[operation];
                if (
                    operation === "createMany" &&
                    nestedWrite &&
                    typeof nestedWrite === "object" &&
                    "data" in nestedWrite
                ) {
                    const createMany = { ...(nestedWrite as Record<string, unknown>) };
                    createMany.data = injectShopId(createMany.data, childModel, shopId, true);
                    nestedValue[operation] = createMany;
                } else {
                    nestedValue[operation] = injectShopId(nestedWrite, childModel, shopId, true);
                }
            }
        }
    }
    return output;
}

function scopedWhere(where: unknown, shopId: string): Prisma.InputJsonObject {
    const original = where && typeof where === "object" && !Array.isArray(where)
        ? where as Prisma.InputJsonObject
        : {};
    return { ...original, shopId };
}

const createAuthClient = () =>
    new PrismaClient({
        transactionOptions: { maxWait: 10_000, timeout: 20_000 },
    });

export const prismaAuth = globalForPrisma.prismaAuth ?? createAuthClient();

function createTenantClient() {
    return prismaAuth.$extends({
        name: "shop-tenant-scope",
        query: {
            $allModels: {
                async $allOperations({ model, operation, args, query }) {
                    if (model === "Shop") {
                        const { getSessionShopId } = await import("@/lib/tenant");
                        const shopId = await getSessionShopId();
                        if (!shopId) throw new Error("Unauthorized");
                        if (!["findUnique", "findUniqueOrThrow", "findFirst", "findFirstOrThrow", "findMany", "count", "aggregate"].includes(operation)) {
                            throw new Error("Forbidden");
                        }
                        const scopedArgs = { ...args } as Record<string, unknown>;
                        const originalWhere = scopedArgs.where && typeof scopedArgs.where === "object"
                            ? scopedArgs.where as Record<string, unknown>
                            : {};
                        scopedArgs.where = { ...originalWhere, id: shopId };
                        return query(scopedArgs as typeof args);
                    }
                    if (!model || !tenantModels.has(model)) return query(args);

                    const { getSessionShopId } = await import("@/lib/tenant");
                    const shopId = await getSessionShopId();
                    if (!shopId) throw new Error("Unauthorized");

                    const scopedArgs = { ...args } as Record<string, unknown>;
                    if ("where" in scopedArgs) {
                        scopedArgs.where = scopedWhere(scopedArgs.where, shopId);
                    }

                    if (operation === "create" || operation === "createMany" || operation === "createManyAndReturn") {
                        scopedArgs.data = injectShopId(scopedArgs.data, model, shopId);
                    } else if (operation === "upsert") {
                        scopedArgs.create = injectShopId(scopedArgs.create, model, shopId);
                        scopedArgs.update = injectShopId(scopedArgs.update, model, shopId);
                    } else if (operation === "update" || operation === "updateMany" || operation === "updateManyAndReturn") {
                        scopedArgs.data = injectShopId(scopedArgs.data, model, shopId);
                    }

                    return query(scopedArgs as typeof args);
                },
            },
        },
    });
}

export const prisma = globalForPrisma.prismaTenant ?? createTenantClient();

if (process.env.NODE_ENV !== "production") {
    globalForPrisma.prismaAuth = prismaAuth;
    globalForPrisma.prismaTenant = prisma;
}
