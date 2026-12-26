"use server";

import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { writeAuditLog } from "@/lib/audit";
import { revalidatePath } from "next/cache";
import { paginateQuery } from "@/lib/pagination";
import {
    addWarehouseStock,
    deductWarehouseStock,
    WarehouseStockError,
} from "@/lib/warehouse-stock";
import { getWalkInCustomerKey, getWalkInCustomerUpsertArgs } from "@/lib/walk-in-customer";

const orderItemSchema = z.object({
    productId: z.string(),
    quantity: z.number()
        .positive()
        .refine((quantity) => Number(quantity.toFixed(3)) === quantity, "Quantity supports up to 3 decimal places"),
    unitPrice: z.number().min(0).max(99_999_999.99).optional(),
});

const orderSchema = z.object({
    customerId: z.string().optional(),
    items: z.array(orderItemSchema).min(1),
    taxAmount: z.number().min(0).default(0),
    discountAmount: z.number().min(0).default(0),
    amountPaid: z.number().min(0).default(0),
    commissionType: z.enum(["percentage", "fixed"]).default("fixed"),
    commissionValue: z.number().min(0).max(99_999_999.99).default(0),
    // Accepted only so existing forms keep compiling. It is IGNORED: the
    // server recalculates the total from real product prices.
    totalAmount: z.number().optional(),
});

// Errors that are safe to show to the user. Anything else becomes a generic
// message so database internals never leak.
class UserError extends Error {}

const round2 = (n: number) => Math.round(n * 100) / 100;
const round3 = (n: number) => Math.round(n * 1_000) / 1_000;

const TX_OPTIONS = { maxWait: 10_000, timeout: 20_000 } as const;

type OrderWithDetails = Prisma.OrderGetPayload<{
    include: { customer: true; items: { include: { product: true } } };
}>;
type OrderDetailItem = OrderWithDetails["items"][number];
type OrderDecimalField =
    | "totalAmount"
    | "paidAmount"
    | "remainingBalance"
    | "taxAmount"
    | "discountAmount"
    | "priceAdjustment"
    | "commissionRate"
    | "commissionAmount";
type SerializedOrder = Omit<
    OrderWithDetails,
    "totalAmount" | "paidAmount" | "remainingBalance" | "taxAmount" | "discountAmount" |
    "priceAdjustment" | "commissionRate" | "commissionAmount" | "items"
> & {
    totalAmount: number;
    paidAmount: number;
    remainingBalance: number;
    taxAmount: number;
    discountAmount: number;
    priceAdjustment: number;
    commissionRate: number | null;
    commissionAmount: number;
    items: Array<Omit<
        OrderDetailItem,
        "quantity" | "unitPrice" | "baseUnitPrice" | "priceAdjustment" | "purchasePrice" | "totalPrice" | "profitAmount" | "product"
    > & {
        quantity: number;
        unitPrice: number;
        baseUnitPrice: number | null;
        priceAdjustment: number;
        purchasePrice: number;
        totalPrice: number;
        profitAmount: number;
        product: (Omit<NonNullable<OrderDetailItem["product"]>, "purchasePrice" | "sellingPrice" | "stockQuantity" | "minimumStock"> & {
            purchasePrice: number;
            sellingPrice: number;
            stockQuantity: number;
            minimumStock: number;
        }) | null;
    }>;
};

function serializeOrderAmounts<T extends Pick<OrderWithDetails, OrderDecimalField>>(order: T) {
    return {
        ...order,
        totalAmount: Number(order.totalAmount),
        paidAmount: Number(order.paidAmount),
        remainingBalance: Number(order.remainingBalance),
        taxAmount: Number(order.taxAmount),
        discountAmount: Number(order.discountAmount),
        priceAdjustment: Number(order.priceAdjustment),
        commissionRate: order.commissionRate === null ? null : Number(order.commissionRate),
        commissionAmount: Number(order.commissionAmount),
    };
}

function isTransientDbError(error: unknown): boolean {
    if (!error || typeof error !== "object") return false;
    const code = (error as { code?: string }).code;
    // P2028: Transaction API error (cold-start / pooler timeout before commit)
    // P1001 / P1017: DB unreachable / server closed connection on wake-up
    return code === "P2028" || code === "P1001" || code === "P1017";
}

// Allowed status moves. completed / cancelled are final.
const TRANSITIONS: Record<string, string[]> = {
    pending: ["processing", "completed", "cancelled"],
    processing: ["completed", "cancelled"],
    completed: [],
    cancelled: [],
};

// Prisma returns Decimal instances for @db.Decimal fields. These can't be
// passed from a Server Action straight into a Client Component, so every
// order (and nested items/products) is converted to plain numbers here.
function serializeOrder(order: OrderWithDetails): SerializedOrder {
    return {
        ...serializeOrderAmounts(order),
        items: order.items.map((item) => ({
            ...item,
            quantity: Number(item.quantity),
            unitPrice: Number(item.unitPrice),
            baseUnitPrice: item.baseUnitPrice === null ? null : Number(item.baseUnitPrice),
            priceAdjustment: Number(item.priceAdjustment),
            purchasePrice: Number(item.purchasePrice),
            totalPrice: Number(item.totalPrice),
            profitAmount: Number(item.profitAmount),
            product: item.product
                ? {
                    ...item.product,
                    purchasePrice: Number(item.product.purchasePrice),
                    sellingPrice: Number(item.product.sellingPrice),
                    stockQuantity: Number(item.product.stockQuantity ?? 0),
                    minimumStock: Number(item.product.minimumStock ?? 0),
                }
                : item.product,
        })),
    };
}

export async function getOrders() {
    try {
        const { shopId } = await requirePermission("orders.view");

        const orders = await prisma.order.findMany({
            where: { shopId },
            include: {
                customer: true,
                items: {
                    include: {
                        product: true,
                    },
                },
            },
            orderBy: {
                createdAt: "desc",
            },
            take: 200, // newest 200 only: loading every order ever made makes the page crawl
        });

        return orders.map(serializeOrder);
    } catch (error) {
        console.error("Error fetching orders:", error);
        throw new Error("Failed to fetch orders");
    }
}

export async function getOrdersPage(input: { page: number; search?: string }) {
    try {
        const { shopId } = await requirePermission("orders.view");

        const pageSize = 20;
        const search = typeof input.search === "string" ? input.search.trim().slice(0, 100) : "";
        const where = search
            ? {
                shopId,
                OR: [
                    { orderNumber: { contains: search } },
                    { customer: { is: { name: { contains: search } } } },
                ],
            }
            : { shopId };

        const pageResult = await paginateQuery({
            page: input.page,
            pageSize,
            count: () => prisma.order.count({ where }),
            fetchPage: (skip) => prisma.order.findMany({
                where,
                orderBy: [{ createdAt: "desc" }, { id: "desc" }],
                skip,
                take: pageSize,
                select: {
                    id: true,
                    orderNumber: true,
                    customerId: true,
                    totalAmount: true,
                    paidAmount: true,
                    remainingBalance: true,
                    taxAmount: true,
                    discountAmount: true,
                    priceAdjustment: true,
                    commissionRate: true,
                    commissionAmount: true,
                    status: true,
                    orderDate: true,
                    createdAt: true,
                    customer: { select: { id: true, name: true } },
                    items: {
                        select: {
                            id: true,
                            quantity: true,
                            unitPrice: true,
                            baseUnitPrice: true,
                            priceAdjustment: true,
                            totalPrice: true,
                            profitAmount: true,
                            product: {
                                select: {
                                    id: true,
                                    name: true,
                                    sku: true,
                                    purchasePrice: true,
                                    sellingPrice: true,
                                },
                            },
                        },
                    },
                },
            }),
        });

        return {
            orders: pageResult.items.map((order) => ({
                ...order,
                totalAmount: Number(order.totalAmount),
                paidAmount: Number(order.paidAmount),
                remainingBalance: Number(order.remainingBalance),
                taxAmount: Number(order.taxAmount ?? 0),
                discountAmount: Number(order.discountAmount ?? 0),
                priceAdjustment: Number(order.priceAdjustment),
                commissionRate: order.commissionRate === null ? null : Number(order.commissionRate),
                commissionAmount: Number(order.commissionAmount),
                status: order.status ?? "pending",
                items: order.items.map((item) => ({
                    ...item,
                    quantity: Number(item.quantity),
                    unitPrice: Number(item.unitPrice),
                    baseUnitPrice: item.baseUnitPrice === null ? null : Number(item.baseUnitPrice),
                    priceAdjustment: Number(item.priceAdjustment),
                    totalPrice: Number(item.totalPrice),
                    profitAmount: Number(item.profitAmount),
                    product: {
                        ...item.product,
                        purchasePrice: Number(item.product.purchasePrice),
                        sellingPrice: Number(item.product.sellingPrice),
                    },
                })),
            })),
            totalCount: pageResult.totalCount,
            page: pageResult.page,
            pageCount: pageResult.pageCount,
            pageSize: pageResult.pageSize,
        };
    } catch (error) {
        console.error("Error fetching paginated orders:", error);
        throw new Error("Failed to fetch orders");
    }
}

export async function getOrder(id: string) {
    try {
        const { shopId } = await requirePermission("orders.view");

        const order = await prisma.order.findUnique({
            where: { id_shopId: { id, shopId } },
            include: {
                customer: true,
                items: {
                    include: {
                        product: true,
                    },
                },
            },
        });

        if (!order) {
            throw new Error("Order not found");
        }

        return serializeOrder(order);
    } catch (error) {
        console.error("Error fetching order:", error);
        throw new Error("Failed to fetch order");
    }
}

export async function createOrder(data: z.infer<typeof orderSchema>) {
    try {
        const user = await requirePermission("orders.create");
        const validated = orderSchema.parse(data);

        const productIds = [...new Set(validated.items.map((item) => item.productId))];

        const orderNumber = `ORD-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

        const runCreateTransaction = () =>
            prisma.$transaction(async (tx) => {
                const walkInCustomer = await tx.customer.upsert(getWalkInCustomerUpsertArgs(user.shopId));
                const products = await tx.product.findMany({
                    where: { id: { in: productIds }, shopId: user.shopId },
                });
                const productMap = new Map(products.map((p) => [p.id, p]));

                const groupedLines = new Map<string, {
                    productId: string;
                    name: string;
                    quantity: number;
                    unitPrice: number;
                    baseUnitPrice: number;
                    purchasePrice: number;
                }>();
                for (const item of validated.items) {
                    const product = productMap.get(item.productId);
                    if (!product) {
                        throw new UserError("One of the products no longer exists");
                    }
                    if (product.isActive === false) {
                        throw new UserError(`Product ${product.name} is inactive`);
                    }
                    const baseUnitPrice = round2(Number(product.sellingPrice));
                    const unitPrice = baseUnitPrice;
                    const key = `${product.id}:${unitPrice.toFixed(2)}`;
                    const existing = groupedLines.get(key);
                    if (existing) {
                        existing.quantity = round3(existing.quantity + item.quantity);
                    } else {
                        groupedLines.set(key, {
                            productId: product.id,
                            name: product.name,
                            quantity: Number(item.quantity),
                            unitPrice,
                            baseUnitPrice,
                            purchasePrice: Number(product.purchasePrice),
                        });
                    }
                }

                const lines = [...groupedLines.values()].map((line) => ({
                    ...line,
                    totalPrice: round2(line.unitPrice * line.quantity),
                    profitAmount: round2((line.unitPrice - line.purchasePrice) * line.quantity),
                    priceAdjustment: round2((line.unitPrice - line.baseUnitPrice) * line.quantity),
                }));
                const subtotal = round2(lines.reduce((sum, line) => sum + line.totalPrice, 0));
                const priceAdjustment = round2(lines.reduce((sum, line) => sum + line.priceAdjustment, 0));
                const taxAmount = round2(validated.taxAmount);
                const discountAmount = round2(validated.discountAmount);
                const amountPaid = round2(validated.amountPaid);

                if (discountAmount > subtotal) {
                    throw new UserError("Discount cannot be more than the order subtotal");
                }
                if (user.role === "Staff" && discountAmount > round2(subtotal * 0.05)) {
                    throw new UserError(
                        `Staff discount cannot exceed 5% of the subtotal (Rs. ${round2(subtotal * 0.05).toFixed(2)}).`
                    );
                }

                // Total is computed here, never taken from the browser.
                const totalAmount = round2(
                    subtotal - discountAmount + taxAmount
                );
                if (amountPaid > totalAmount) {
                    throw new UserError("Amount paid cannot exceed the order total");
                }
                if (validated.commissionType === "percentage" && validated.commissionValue > 100) {
                    throw new UserError("Commission rate cannot exceed 100%");
                }
                const baseRemainingBalance = round2(totalAmount - amountPaid);
                const commissionAmount = baseRemainingBalance > 0
                    ? round2(validated.commissionType === "percentage"
                        ? baseRemainingBalance * validated.commissionValue / 100
                        : validated.commissionValue)
                    : 0;
                const commissionRate = validated.commissionType === "percentage" && commissionAmount > 0
                    ? validated.commissionValue
                    : null;
                const remainingBalance = round2(baseRemainingBalance + commissionAmount);
                const customerId = validated.customerId || walkInCustomer.id;
                const customer = await tx.customer.findFirst({
                    where: { id: customerId, shopId: user.shopId },
                    select: { id: true, walkInKey: true },
                });
                if (!customer) {
                    throw new UserError("Selected customer no longer exists");
                }
                if (remainingBalance > 0 && customer.walkInKey === getWalkInCustomerKey(user.shopId)) {
                    throw new UserError("Select a regular customer for an order with an unpaid balance");
                }

                const createdOrder = await tx.order.create({
                    data: {
                        shopId: user.shopId,
                        orderNumber,
                        customerId,
                        totalAmount,
                        paidAmount: amountPaid,
                        remainingBalance,
                        taxAmount,
                        discountAmount,
                        priceAdjustment,
                        commissionRate,
                        commissionAmount,
                        status: "pending",
                        items: {
                            create: lines.map((l) => ({
                                quantity: l.quantity,
                                unitPrice: l.unitPrice,
                                baseUnitPrice: l.baseUnitPrice,
                                priceAdjustment: l.priceAdjustment,
                                purchasePrice: l.purchasePrice,
                                profitAmount: l.profitAmount,
                                totalPrice: l.totalPrice,
                                product: {
                                    connect: {
                                        id_shopId: { id: l.productId, shopId: user.shopId },
                                    },
                                },
                                shop: { connect: { id: user.shopId } },
                            })),
                        },
                        payments: amountPaid > 0
                            ? {
                                create: [{
                                    amount: amountPaid,
                                    notes: "Payment at order creation",
                                    shop: { connect: { id: user.shopId } },
                                }],
                            }
                            : undefined,
                    },
                    include: {
                        customer: true,
                        items: { include: { product: true } },
                    },
                });

                const stockMovements: {
                    shopId: string;
                    productId: string;
                    warehouseId: string | null;
                    quantity: number;
                    transactionType: string;
                    referenceId: string;
                    referenceType: string;
                    notes: string;
                }[] = [];
                const totalQuantities = new Map<string, number>();
                for (const line of lines) {
                    totalQuantities.set(
                        line.productId,
                        round3((totalQuantities.get(line.productId) ?? 0) + line.quantity)
                    );
                }
                for (const [productId, quantity] of totalQuantities) {
                    const product = productMap.get(productId);
                    if (!product) throw new UserError("One of the products no longer exists");
                    const result = await tx.product.updateMany({
                        where: { id: productId, stockQuantity: { gte: quantity } },
                        data: { stockQuantity: { decrement: quantity } },
                    });
                    if (result.count === 0) {
                        throw new UserError(`Insufficient stock for product ${product.name}`);
                    }
                    let allocations: Awaited<ReturnType<typeof deductWarehouseStock>>;
                    try {
                        allocations = await deductWarehouseStock(
                            tx,
                            user.shopId,
                            productId,
                            quantity,
                            product.warehouseId,
                            Number(product.stockQuantity ?? 0)
                        );
                    } catch (error) {
                        if (error instanceof WarehouseStockError) {
                            throw new UserError(`${error.message} (${product.name})`);
                        }
                        throw error;
                    }
                    for (const allocation of allocations) {
                        stockMovements.push({
                            shopId: user.shopId,
                            productId,
                            warehouseId: allocation.warehouseId,
                            quantity: -allocation.quantity,
                            transactionType: "stock_out",
                            referenceId: createdOrder.id,
                            referenceType: "order",
                            notes: `Stock deducted for order ${orderNumber}`,
                        });
                    }
                }

                if (stockMovements.length) {
                    await tx.inventoryTransaction.createMany({ data: stockMovements });
                }

                for (const item of createdOrder.items) {
                    const adjustment = Number(item.priceAdjustment);
                    if (adjustment === 0) continue;
                    const catalogUnitPrice = Number(item.baseUnitPrice ?? 0);
                    const soldUnitPrice = Number(item.unitPrice);
                    await writeAuditLog(tx, {
                        shopId: user.shopId,
                        userId: user.id,
                        action: "order.price_override",
                        entityType: "order",
                        entityId: createdOrder.id,
                        oldData: { catalogUnitPrice },
                        newData: {
                            staffName: user.name,
                            productName: item.product?.name ?? "Unknown product",
                            soldUnitPrice,
                            quantity: Number(item.quantity),
                            priceAdjustment: adjustment,
                            priceAdjustmentLabel: `${adjustment > 0 ? "+" : "-"}Rs. ${Math.abs(adjustment).toFixed(2)}`,
                        },
                    });
                }

                await writeAuditLog(tx, {
                    shopId: user.shopId,
                    userId: user.id,
                    action: "order.create",
                    entityType: "order",
                    entityId: createdOrder.id,
                    newData: {
                        orderNumber,
                        totalAmount,
                        items: lines.length,
                        priceAdjustment,
                        commissionRate,
                        commissionAmount,
                    },
                });

                return createdOrder;
            }, TX_OPTIONS);

        // Retry once if Neon serverless DB wakes up mid-transaction
        // (P2028/P1001/P1017). Before retrying, check whether the first
        // transaction committed and only the acknowledgement timed out.
        let order;
        try {
            order = await runCreateTransaction();
        } catch (err) {
            if (!isTransientDbError(err)) throw err;
            const existing = await prisma.order.findFirst({
                where: { orderNumber, shopId: user.shopId },
                include: { customer: true, items: { include: { product: true } } },
            });
            if (existing) {
                order = existing;
            } else {
                order = await runCreateTransaction();
            }
        }

        revalidatePath("/dashboard/orders");
        revalidatePath("/dashboard/products");
        revalidatePath("/dashboard/inventory");
        revalidatePath("/dashboard");
        revalidatePath("/dashboard/outstanding");
        revalidatePath("/dashboard/profit");

        return { ok: true as const, order: serializeOrder(order) };
    } catch (error) {
        console.error("Error creating order:", error);
        // Returned (not thrown): in production Next.js hides the message of
        // thrown server-action errors, so the cashier never saw WHY it failed.
        let message = "Failed to create order";
        if (error instanceof UserError) message = error.message;
        else if (isTransientDbError(error))
            message = "Database connection timed out. Please try again.";
        else if (error instanceof Error && error.message === "Unauthorized")
            message = "Session expired. Please log in again.";
        else if (error instanceof Error && error.message === "Forbidden")
            message = "You do not have permission to create orders.";
        else if (error instanceof z.ZodError)
            message = error.issues[0]?.message ?? "Invalid order data";
        return { ok: false as const, error: message };
    }
}

export async function recordOrderPayment(
    orderId: string,
    amount: number,
    options: { paymentMethod?: string; notes?: string } = {}
) {
    try {
        const user = await requirePermission("payments.receive");
        const parsedAmount = z.number().positive().max(99_999_999.99).parse(amount);
        const paymentAmount = round2(parsedAmount);
        const paymentMethod = z.enum(["Cash", "Bank", "JazzCash", "EasyPaisa", "Other"])
            .parse(options.paymentMethod ?? "Cash");
        const notes = z.string().trim().max(500).optional().parse(options.notes) || `Payment recorded by ${user.name}`;
        if (paymentAmount <= 0) throw new UserError("Payment must be greater than zero");

        const customerId = await prisma.$transaction(async (tx) => {
            const order = await tx.order.findUnique({
                where: { id_shopId: { id: orderId, shopId: user.shopId } },
            });
            if (!order) throw new UserError("Order not found");
            if (order.status === "cancelled") {
                throw new UserError("Cancelled orders cannot receive payments");
            }

            const balance = Number(order.remainingBalance);
            if (paymentAmount > balance) {
                throw new UserError("Payment cannot exceed the remaining balance");
            }

            const updated = await tx.order.updateMany({
                where: { id: orderId, shopId: user.shopId, remainingBalance: order.remainingBalance },
                data: {
                    paidAmount: { increment: paymentAmount },
                    remainingBalance: { decrement: paymentAmount },
                },
            });
            if (updated.count === 0) {
                throw new UserError("Order balance changed. Refresh and try again.");
            }

            const customerPayment = order.customerId
                ? await tx.customerPayment.create({
                    data: {
                        shopId: user.shopId,
                        customerId: order.customerId,
                        amount: paymentAmount,
                        paymentMethod,
                        notes,
                    },
                })
                : null;

            await tx.orderPayment.create({
                data: {
                    shopId: user.shopId,
                    orderId,
                    customerPaymentId: customerPayment?.id,
                    amount: paymentAmount,
                    paymentMethod,
                    notes,
                },
            });
            await writeAuditLog(tx, {
                shopId: user.shopId,
                userId: user.id,
                action: "order.payment",
                entityType: "order",
                entityId: orderId,
                oldData: { remainingBalance: balance },
                newData: {
                    paymentAmount,
                    paymentMethod,
                    remainingBalance: round2(balance - paymentAmount),
                },
            });
            return order.customerId;
        });

        if (customerId) revalidatePath(`/dashboard/customers/${customerId}`);
        revalidatePath("/dashboard/orders");
        revalidatePath("/dashboard/outstanding");
        revalidatePath("/dashboard");
        return { ok: true as const };
    } catch (error) {
        console.error("Error recording order payment:", error);
        const message = error instanceof UserError
            ? error.message
            : error instanceof z.ZodError
                ? error.issues[0]?.message ?? "Invalid payment amount"
                : "Failed to record order payment";
        return { ok: false as const, error: message };
    }
}

export async function updateOrderStatus(id: string, status: string) {
    try {
        if (!(status in TRANSITIONS)) {
            throw new UserError("Invalid status");
        }

        // Cancelling gives stock back, so it needs a Manager.
        const user = await requirePermission(status === "cancelled" ? "orders.cancel" : "orders.progress");

        await prisma.$transaction(async (tx) => {
            const order = await tx.order.findUnique({
                where: { id_shopId: { id, shopId: user.shopId } },
                include: { items: true },
            });
            if (!order) {
                throw new UserError("Order not found");
            }

            const current = order.status ?? "pending";
            if (!TRANSITIONS[current]?.includes(status)) {
                throw new UserError(`Cannot change an order from ${current} to ${status}`);
            }
            if (status === "cancelled" && Number(order.paidAmount) > 0) {
                throw new UserError("Refund the recorded payment before cancelling this order");
            }

            // Claim the transition atomically (fails if someone else moved it first)
            const claimed = await tx.order.updateMany({
                where: { id, shopId: user.shopId, status: order.status },
                data: { status },
            });
            if (claimed.count === 0) {
                throw new UserError("Order was changed by someone else. Refresh and try again.");
            }

            if (status === "cancelled") {
                const stockOuts = await tx.inventoryTransaction.findMany({
                    where: {
                        shopId: user.shopId,
                        referenceId: order.id,
                        referenceType: "order",
                        transactionType: "stock_out",
                    },
                    select: { productId: true, warehouseId: true, quantity: true },
                });
                const stockReturns: {
                    shopId: string;
                    productId: string;
                    warehouseId: string | null;
                    quantity: number;
                    transactionType: string;
                    referenceId: string;
                    referenceType: string;
                    notes: string;
                }[] = [];
                for (const item of order.items) {
                    const product = await tx.product.findUnique({
                        where: { id_shopId: { id: item.productId, shopId: user.shopId } },
                        select: { stockQuantity: true, warehouseId: true },
                    });
                    if (!product) throw new UserError("A product on this order no longer exists");
                    const updated = await tx.product.updateMany({
                        where: { id: item.productId, shopId: user.shopId, stockQuantity: product.stockQuantity },
                        data: { stockQuantity: Number(product.stockQuantity ?? 0) + Number(item.quantity) },
                    });
                    if (updated.count !== 1) throw new UserError("Product stock changed. Refresh and retry.");

                    const itemMovements = stockOuts.filter((movement) => movement.productId === item.productId);
                    if (itemMovements.length > 0) {
                        for (const movement of itemMovements) {
                            const quantityToReturn = Math.abs(Number(movement.quantity));
                            const warehouseId = movement.warehouseId ?? product.warehouseId;
                            await addWarehouseStock(tx, user.shopId, item.productId, warehouseId, quantityToReturn);
                            stockReturns.push({
                                shopId: user.shopId,
                                productId: item.productId,
                                warehouseId,
                                quantity: quantityToReturn,
                                transactionType: "stock_in",
                                referenceId: order.id,
                                referenceType: "order_cancel",
                                notes: `Stock returned: order ${order.orderNumber} cancelled`,
                            });
                        }
                    } else {
                        await addWarehouseStock(tx, user.shopId, item.productId, product.warehouseId, Number(item.quantity));
                        stockReturns.push({
                            shopId: user.shopId,
                            productId: item.productId,
                            warehouseId: product.warehouseId,
                            quantity: Number(item.quantity),
                            transactionType: "stock_in",
                            referenceId: order.id,
                            referenceType: "order_cancel",
                            notes: `Stock returned: order ${order.orderNumber} cancelled`,
                        });
                    }
                }
                if (stockReturns.length > 0) await tx.inventoryTransaction.createMany({ data: stockReturns });
            }

            await writeAuditLog(tx, {
                shopId: user.shopId,
                userId: user.id,
                action: "order.status",
                entityType: "order",
                entityId: id,
                oldData: { status: current },
                newData: { status },
            });
        }, TX_OPTIONS);

        const updated = await prisma.order.findUniqueOrThrow({
            where: { id_shopId: { id, shopId: user.shopId } },
        });

        revalidatePath("/dashboard/orders");
        revalidatePath("/dashboard/products");
        revalidatePath("/dashboard/inventory");
        revalidatePath("/dashboard");
        revalidatePath("/dashboard/outstanding");
        revalidatePath("/dashboard/profit");

        return serializeOrderAmounts(updated);
    } catch (error) {
        console.error("Error updating order status:", error);
        throw new Error(
            error instanceof UserError ? error.message : "Failed to update order status"
        );
    }
}
