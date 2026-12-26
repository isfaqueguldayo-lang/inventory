"use server";

import { Prisma } from "@prisma/client";
import { subDays, subMonths } from "date-fns";
import { prisma } from "@/lib/prisma";
import { requireAnyPermission, requirePermission } from "@/lib/rbac";

type SalesOverviewRange = "10days" | "1month" | "3months" | "all";
export type TopSellingRange = "10days" | "1month";
const SHOP_TIME_ZONE = "Asia/Karachi";

function shopDateKey(date: Date) {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: SHOP_TIME_ZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).formatToParts(date);
    const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((value) => value.type === type)?.value ?? "";
    return `${part("year")}-${part("month")}-${part("day")}`;
}

function shopDateRange(dateKey: string) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
    if (!match) throw new Error("Invalid report date");
    const [, year, month, day] = match;
    const start = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day), -5));
    if (shopDateKey(start) !== dateKey) throw new Error("Invalid report date");
    return { start, end: new Date(start.getTime() + 24 * 60 * 60 * 1000) };
}

async function fetchSalesOverview(range: SalesOverviewRange, shopId: string) {
    let since: Date | null = null;
    if (range !== "all") {
        since = new Date();
        if (range === "10days") since.setDate(since.getDate() - 10);
        if (range === "1month") since.setMonth(since.getMonth() - 1);
        if (range === "3months") since.setMonth(since.getMonth() - 3);
    }

    const dateFilter = since
        ? Prisma.sql`AND o.order_date >= ${since}`
        : Prisma.empty;
    const rows = await prisma.$queryRaw<{ name: string; sales: bigint }[]>(Prisma.sql`
        SELECT
            c.name,
            COUNT(oi.id) AS sales
        FROM order_items oi
        JOIN products p ON oi.product_id = p.id AND oi.shop_id = p.shop_id
        JOIN categories c ON p.category_id = c.id AND p.shop_id = c.shop_id
        JOIN orders o ON oi.order_id = o.id AND oi.shop_id = o.shop_id
        WHERE oi.shop_id = ${shopId}
            AND p.shop_id = ${shopId}
            AND c.shop_id = ${shopId}
            AND o.shop_id = ${shopId}
            ${dateFilter}
        GROUP BY c.id, c.name
        ORDER BY c.name
    `);

    return rows.map((row) => ({ name: row.name, sales: Number(row.sales ?? 0) }));
}

export async function getDashboardStats() {
    try {
        const { shopId } = await requirePermission("dashboard.view");

        const lowStockWhere = {
            shopId,
            isActive: true,
            stockQuantity: { lte: prisma.product.fields.minimumStock },
        };
        const sixMonthsAgo = new Date();
        sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

        const [
            totalProducts,
            totalCategories,
            totalCustomers,
            totalOrders,
            revenue,
            outstanding,
            profit,
            qarzOutstanding,
            recentOrders,
            monthlyRevenue,
            salesOverview,
            lowStockItems,
            lowStockCount,
        ] = await Promise.all([
            prisma.product.count({ where: { shopId } }),
            prisma.category.count({ where: { shopId } }),
            prisma.customer.count({ where: { shopId } }),
            prisma.order.count({ where: { shopId } }),
            prisma.order.aggregate({
                _sum: { totalAmount: true },
                where: { shopId, status: "completed" },
            }),
            prisma.order.aggregate({
                _sum: { remainingBalance: true },
                where: {
                    shopId,
                    customerId: { not: null },
                    remainingBalance: { gt: 0 },
                    status: { not: "cancelled" },
                },
            }),
            prisma.orderItem.aggregate({
                _sum: { profitAmount: true },
                where: { shopId, order: { is: { shopId, status: "completed" } } },
            }),
            prisma.qarzLoan.aggregate({
                _sum: { remainingAmount: true },
                where: { shopId },
            }),
            prisma.order.findMany({
                where: { shopId },
                take: 5,
                orderBy: { createdAt: "desc" },
                select: {
                    id: true,
                    orderNumber: true,
                    totalAmount: true,
                    status: true,
                    customer: { select: { id: true, name: true } },
                },
            }),
            prisma.$queryRaw`
                SELECT
                    TO_CHAR(DATE_TRUNC('month', order_date), 'YYYY-MM') AS month,
                    SUM(total_amount) AS revenue
                FROM orders
                WHERE shop_id = ${shopId}
                    AND order_date >= ${sixMonthsAgo}
                GROUP BY DATE_TRUNC('month', order_date)
                ORDER BY DATE_TRUNC('month', order_date)
            `,
            fetchSalesOverview("10days", shopId),
            prisma.product.findMany({
                where: lowStockWhere,
                orderBy: { stockQuantity: "asc" },
                take: 5,
                select: {
                    id: true,
                    name: true,
                    stockQuantity: true,
                    minimumStock: true,
                },
            }),
            prisma.product.count({ where: lowStockWhere }),
        ]);

        return {
            totalProducts,
            totalCategories,
            totalCustomers,
            totalOrders,
            revenue: Number(revenue._sum.totalAmount ?? 0),
            outstanding: Number(outstanding._sum.remainingBalance ?? 0),
            totalProfit: Number(profit._sum.profitAmount ?? 0),
            qarzOutstanding: Number(qarzOutstanding._sum.remainingAmount ?? 0),
            lowStockCount,
            lowStockItems: lowStockItems.map((product) => ({
                ...product,
                stockQuantity: Number(product.stockQuantity ?? 0),
                minimumStock: Number(product.minimumStock ?? 0),
            })),
            recentOrders: recentOrders.map((order) => ({
                ...order,
                totalAmount: Number(order.totalAmount),
                status: order.status ?? "pending",
            })),
            monthlyRevenue: (monthlyRevenue as { month: string; revenue: unknown }[]).map((row) => ({
                month: new Date(`${row.month}-01T00:00:00.000Z`).toLocaleString("en-US", {
                    month: "short",
                    timeZone: "UTC",
                }),
                revenue: Number(row.revenue ?? 0),
            })),
            salesOverview,
        };
    } catch (error) {
        console.error("Error fetching dashboard stats:", error);
        throw new Error("Failed to fetch dashboard stats");
    }
}

export async function getDailyReport(dateKey?: string) {
    try {
        const { shopId } = await requireAnyPermission(["dashboard.view", "reports.view"]);
        const selectedDate = dateKey ?? shopDateKey(new Date());
        const { start, end } = shopDateRange(selectedDate);

        const [customerPayments, standalonePayments, orders, profitItems] = await Promise.all([
            prisma.customerPayment.findMany({
                where: { shopId, receivedAt: { gte: start, lt: end } },
                orderBy: [{ receivedAt: "desc" }, { id: "desc" }],
                select: {
                    id: true,
                    amount: true,
                    paymentMethod: true,
                    notes: true,
                    receivedAt: true,
                    customer: { select: { name: true } },
                    orderPayments: { select: { order: { select: { orderNumber: true } } } },
                },
            }),
            prisma.orderPayment.findMany({
                where: {
                    shopId,
                    customerPaymentId: null,
                    paidAt: { gte: start, lt: end },
                },
                orderBy: [{ paidAt: "desc" }, { id: "desc" }],
                select: {
                    id: true,
                    amount: true,
                    paymentMethod: true,
                    notes: true,
                    paidAt: true,
                    order: {
                        select: {
                            orderNumber: true,
                            customer: { select: { name: true } },
                        },
                    },
                },
            }),
            prisma.order.findMany({
                where: {
                    shopId,
                    orderDate: { gte: start, lt: end },
                    status: { not: "cancelled" },
                    customerId: { not: null },
                },
                orderBy: [{ orderDate: "desc" }, { id: "desc" }],
                select: {
                    id: true,
                    orderNumber: true,
                    totalAmount: true,
                    paidAmount: true,
                    commissionAmount: true,
                    remainingBalance: true,
                    orderDate: true,
                    customer: { select: { name: true } },
                    payments: {
                        where: { shopId, notes: "Payment at order creation" },
                        select: { amount: true },
                    },
                },
            }),
            prisma.orderItem.findMany({
                where: {
                    shopId,
                    order: {
                        is: {
                            shopId,
                            status: "completed",
                            orderDate: { gte: start, lt: end },
                        },
                    },
                },
                select: {
                    productId: true,
                    quantity: true,
                    unitPrice: true,
                    purchasePrice: true,
                    product: { select: { name: true } },
                },
            }),
        ]);

        const payments = [
            ...customerPayments.map((payment) => ({
                id: payment.id,
                amount: Number(payment.amount),
                paymentMethod: payment.paymentMethod,
                notes: payment.notes,
                receivedAt: payment.receivedAt,
                customerName: payment.customer.name,
                orderNumbers: [...new Set(payment.orderPayments.map((item) => item.order.orderNumber))],
            })),
            ...standalonePayments.map((payment) => ({
                id: payment.id,
                amount: Number(payment.amount),
                paymentMethod: payment.paymentMethod,
                notes: payment.notes,
                receivedAt: payment.paidAt,
                customerName: payment.order.customer?.name ?? "Walk-in customer",
                orderNumbers: [payment.order.orderNumber],
            })),
        ].sort((a, b) => b.receivedAt.getTime() - a.receivedAt.getTime());

        const productProfit = new Map<string, { productId: string; productName: string; quantitySold: number; profit: number }>();
        for (const item of profitItems) {
            const existing = productProfit.get(item.productId) ?? {
                productId: item.productId,
                productName: item.product.name,
                quantitySold: 0,
                profit: 0,
            };
            existing.quantitySold += Number(item.quantity);
            existing.profit += (Number(item.unitPrice) - Number(item.purchasePrice)) * Number(item.quantity);
            productProfit.set(item.productId, existing);
        }

        const todayCash = payments.reduce((sum, payment) => sum + payment.amount, 0);
        const newUdhaar = orders.reduce((sum, order) => {
            const initialPayment = order.payments.reduce((paid, payment) => paid + Number(payment.amount), 0);
            return sum + Math.max(
                0,
                Number(order.totalAmount) + Number(order.commissionAmount) - initialPayment
            );
        }, 0);
        const products = [...productProfit.values()]
            .map((product) => ({ ...product, profit: Math.round(product.profit * 100) / 100 }))
            .sort((a, b) => b.profit - a.profit);

        return {
            date: selectedDate,
            todayCash: Math.round(todayCash * 100) / 100,
            newUdhaar: Math.round(newUdhaar * 100) / 100,
            todayProfit: Math.round(products.reduce((sum, product) => sum + product.profit, 0) * 100) / 100,
            payments,
            orders: orders.map((order) => ({
                ...order,
                totalAmount: Number(order.totalAmount),
                paidAmount: Number(order.paidAmount),
                remainingBalance: Number(order.remainingBalance),
            })),
            products,
        };
    } catch (error) {
        console.error("Error fetching daily report:", error);
        throw new Error("Failed to fetch daily report");
    }
}

export async function getSalesOverview(range: SalesOverviewRange) {
    try {
        const { shopId } = await requirePermission("dashboard.view");
        if (!["10days", "1month", "3months", "all"].includes(range)) {
            throw new Error("Invalid sales overview range");
        }
        return await fetchSalesOverview(range, shopId);
    } catch (error) {
        console.error("Error fetching sales overview:", error);
        throw new Error("Failed to fetch sales overview");
    }
}

export async function getTopSellingProducts(range: TopSellingRange, limit?: number) {
    try {
        const { shopId } = await requirePermission("dashboard.view");
        if (range !== "10days" && range !== "1month") {
            throw new Error("Invalid top-selling date range");
        }
        if (limit !== undefined && (!Number.isInteger(limit) || limit < 1 || limit > 100)) {
            throw new Error("Invalid top-selling product limit");
        }

        const now = new Date();
        const since = range === "10days" ? subDays(now, 10) : subMonths(now, 1);

        const totals = await prisma.orderItem.groupBy({
            by: ["productId"],
            where: {
                shopId,
                order: {
                    is: {
                        shopId,
                        status: "completed",
                        orderDate: { gte: since },
                    },
                },
            },
            _sum: {
                quantity: true,
                totalPrice: true,
            },
        });
        const products = await prisma.product.findMany({
            where: { shopId, id: { in: totals.map((item) => item.productId) } },
            select: { id: true, name: true },
        });
        const productNames = new Map(products.map((product) => [product.id, product.name]));

        const productsBySales = totals
            .map((item) => ({
                productId: item.productId,
                productName: productNames.get(item.productId) ?? "Deleted product",
                quantitySold: Number(item._sum.quantity ?? 0),
                salesAmount: Number(item._sum.totalPrice ?? 0),
            }))
            .sort((a, b) => b.quantitySold - a.quantitySold || b.salesAmount - a.salesAmount);
        return limit === undefined ? productsBySales : productsBySales.slice(0, limit);
    } catch (error) {
        console.error("Error fetching top-selling products:", error);
        throw new Error("Failed to fetch top-selling products");
    }
}

export async function getOutstandingCustomers() {
    try {
        const { shopId } = await requirePermission("reports.view");

        const customers = await prisma.customer.findMany({
            where: {
                shopId,
                orders: {
                    some: {
                        shopId,
                        remainingBalance: { gt: 0 },
                        status: { not: "cancelled" },
                    },
                },
            },
            select: {
                id: true,
                name: true,
                orders: {
                    where: {
                        shopId,
                        remainingBalance: { gt: 0 },
                        status: { not: "cancelled" },
                    },
                    orderBy: [{ orderDate: "asc" }, { createdAt: "asc" }],
                    select: {
                        id: true,
                        orderNumber: true,
                        totalAmount: true,
                        paidAmount: true,
                        remainingBalance: true,
                        orderDate: true,
                        createdAt: true,
                        items: {
                            select: {
                                quantity: true,
                                product: { select: { name: true } },
                            },
                        },
                    },
                },
            },
            orderBy: { name: "asc" },
        });

        return customers.map((customer) => ({
            ...customer,
            orders: customer.orders.map((order) => ({
                ...order,
                totalAmount: Number(order.totalAmount),
                paidAmount: Number(order.paidAmount),
                remainingBalance: Number(order.remainingBalance),
                items: order.items.map((item) => ({
                    ...item,
                    quantity: Number(item.quantity),
                })),
            })),
            totalOutstanding: customer.orders.reduce(
                (sum, order) => sum + Number(order.remainingBalance),
                0
            ),
            oldestUnpaidDate: customer.orders.reduce<Date | null>((oldest, order) => {
                const date = order.orderDate ?? order.createdAt;
                return date && (!oldest || date < oldest) ? date : oldest;
            }, null),
        }));
    } catch (error) {
        console.error("Error fetching customer outstanding balances:", error);
        throw new Error("Failed to fetch outstanding balances");
    }
}

export async function getProfitBreakdown() {
    try {
        const { shopId } = await requirePermission("reports.view");

        const items = await prisma.orderItem.findMany({
            where: { shopId, order: { is: { shopId, status: "completed" } } },
            orderBy: { createdAt: "desc" },
            select: {
                id: true,
                quantity: true,
                unitPrice: true,
                purchasePrice: true,
                profitAmount: true,
                order: {
                    select: {
                        orderNumber: true,
                        orderDate: true,
                    },
                },
                product: { select: { name: true } },
            },
        });

        return items.map((item) => ({
            ...item,
            quantity: Number(item.quantity),
            unitPrice: Number(item.unitPrice),
            purchasePrice: Number(item.purchasePrice),
            profitAmount: Number(item.profitAmount),
        }));
    } catch (error) {
        console.error("Error fetching profit breakdown:", error);
        throw new Error("Failed to fetch profit breakdown");
    }
}

export async function getProductProfitBreakdown() {
    try {
        const { shopId } = await requirePermission("reports.view");
        const items = await prisma.orderItem.findMany({
            where: { shopId, order: { is: { shopId, status: "completed" } } },
            select: {
                productId: true,
                quantity: true,
                unitPrice: true,
                purchasePrice: true,
                product: { select: { name: true } },
            },
        });
        const totals = new Map<string, { productId: string; productName: string; quantitySold: number; profit: number }>();
        for (const item of items) {
            const result = totals.get(item.productId) ?? {
                productId: item.productId,
                productName: item.product.name,
                quantitySold: 0,
                profit: 0,
            };
            result.quantitySold += Number(item.quantity);
            result.profit += (Number(item.unitPrice) - Number(item.purchasePrice)) * Number(item.quantity);
            totals.set(item.productId, result);
        }
        return [...totals.values()]
            .map((item) => ({ ...item, profit: Math.round(item.profit * 100) / 100 }))
            .sort((a, b) => b.profit - a.profit);
    } catch (error) {
        console.error("Error fetching product profit breakdown:", error);
        throw new Error("Failed to fetch product profit breakdown");
    }
}
