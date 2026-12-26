"use server";

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { revalidatePath } from "next/cache";
import { paginateQuery } from "@/lib/pagination";
import { writeAuditLog } from "@/lib/audit";
import { getWalkInCustomerKey, getWalkInCustomerUpsertArgs } from "@/lib/walk-in-customer";

const round2 = (value: number) => Math.round(value * 100) / 100;
const paymentMethods = ["Cash", "Bank", "JazzCash", "EasyPaisa", "Other"] as const;

class CustomerPaymentError extends Error {}

const customerSchema = z.object({
    name: z.string().trim().min(2).max(255),
    email: z.string().trim().email().optional().or(z.literal("")),
    phone: z.string().trim().max(50).optional(),
    city: z.string().trim().max(255).optional(),
    address: z.string().trim().max(2000).optional(),
});

const orderCustomerSchema = z.object({
    name: z.string().trim().min(2).max(255),
    phone: z.string().trim().max(50).optional().or(z.literal("")),
});

export async function getOrderCustomers() {
    try {
        const { shopId } = await requirePermission("orders.create");
        await prisma.customer.upsert(getWalkInCustomerUpsertArgs(shopId));

        const customers = await prisma.customer.findMany({
            where: { shopId },
            orderBy: [{ name: "asc" }, { id: "asc" }],
            select: { id: true, name: true, email: true, phone: true, walkInKey: true },
        });

        return customers.map(({ walkInKey, ...customer }) => ({
            ...customer,
            isWalkIn: walkInKey === getWalkInCustomerKey(shopId),
        }));
    } catch (error) {
        console.error("Error fetching order customers:", error);
        throw new Error("Failed to fetch customers");
    }
}

export async function createOrderCustomer(input: { name: string; phone?: string }) {
    try {
        const { shopId } = await requirePermission("orders.create");
        const validated = orderCustomerSchema.parse(input);
        const customer = await prisma.customer.create({
            data: {
                shopId,
                name: validated.name,
                phone: validated.phone || null,
            },
            select: { id: true, name: true, email: true, phone: true },
        });

        revalidatePath("/dashboard/customers");
        return { ...customer, isWalkIn: false };
    } catch (error) {
        console.error("Error creating order customer:", error);
        throw new Error("Failed to create customer");
    }
}

export async function getCustomers() {
    try {
        const { shopId } = await requirePermission("customers.view");

        const customers = await prisma.customer.findMany({
            where: { shopId },
            include: {
                _count: {
                    select: { orders: true },
                },
            },
            orderBy: {
                name: "asc",
            },
        });

        return customers;
    } catch (error) {
        console.error("Error fetching customers:", error);
        throw new Error("Failed to fetch customers");
    }
}

export async function getCustomersPage(input: { page: number; search?: string }) {
    try {
        const { shopId } = await requirePermission("customers.view");
        const pageSize = 20;
        const search = typeof input.search === "string" ? input.search.trim().slice(0, 100) : "";
        const where = search
            ? {
                shopId,
                OR: [
                    { name: { contains: search } },
                    { email: { contains: search } },
                    { phone: { contains: search } },
                ],
            }
            : { shopId };
        const pageResult = await paginateQuery({
            page: input.page,
            pageSize,
            count: () => prisma.customer.count({ where }),
            fetchPage: (skip) => prisma.customer.findMany({
                where,
                orderBy: [{ name: "asc" }, { id: "asc" }],
                skip,
                take: pageSize,
                select: {
                    id: true,
                    name: true,
                    email: true,
                    phone: true,
                    city: true,
                    address: true,
                    _count: { select: { orders: true } },
                },
            }),
        });
        const outstandingTotals = await prisma.order.groupBy({
            by: ["customerId"],
            where: {
                shopId,
                customerId: { in: pageResult.items.map((customer) => customer.id) },
                remainingBalance: { gt: 0 },
                status: { not: "cancelled" },
            },
            _sum: { remainingBalance: true },
        });
        const outstandingByCustomer = new Map<string, number>();
        for (const item of outstandingTotals) {
            if (item.customerId) {
                outstandingByCustomer.set(item.customerId, Number(item._sum.remainingBalance ?? 0));
            }
        }
        return {
            ...pageResult,
            items: pageResult.items.map((customer) => ({
                ...customer,
                totalOutstanding: round2(outstandingByCustomer.get(customer.id) ?? 0),
            })),
        };
    } catch (error) {
        console.error("Error fetching paginated customers:", error);
        throw new Error("Failed to fetch customers");
    }
}

export async function getCustomer(id: string) {
    try {
        const { shopId } = await requirePermission("customers.view");

        const customer = await prisma.customer.findUnique({
            where: { id_shopId: { id, shopId } },
            include: {
                orders: {
                    include: {
                        items: true,
                    },
                },
            },
        });

        if (!customer) {
            throw new Error("Customer not found");
        }

        return {
            ...customer,
            orders: customer.orders.map((order) => ({
                ...order,
                totalAmount: Number(order.totalAmount),
                paidAmount: Number(order.paidAmount),
                remainingBalance: Number(order.remainingBalance),
                taxAmount: order.taxAmount === null ? null : Number(order.taxAmount),
                discountAmount: order.discountAmount === null ? null : Number(order.discountAmount),
                priceAdjustment: Number(order.priceAdjustment),
                commissionRate: order.commissionRate === null ? null : Number(order.commissionRate),
                commissionAmount: Number(order.commissionAmount),
                items: order.items.map((item) => ({
                    ...item,
                    unitPrice: Number(item.unitPrice),
                    baseUnitPrice: item.baseUnitPrice === null ? null : Number(item.baseUnitPrice),
                    priceAdjustment: Number(item.priceAdjustment),
                    purchasePrice: Number(item.purchasePrice),
                    profitAmount: Number(item.profitAmount),
                    totalPrice: Number(item.totalPrice),
                })),
            })),
        };
    } catch (error) {
        console.error("Error fetching customer:", error);
        throw new Error("Failed to fetch customer");
    }
}

export async function getCustomerLedger(id: string) {
    try {
        const { shopId } = await requirePermission("ledger.view");

        const customer = await prisma.customer.findUnique({
            where: { id_shopId: { id, shopId } },
            select: {
                id: true,
                name: true,
                email: true,
                phone: true,
                city: true,
                address: true,
                orders: {
                    orderBy: [{ orderDate: "desc" }, { createdAt: "desc" }],
                    select: {
                        id: true,
                        orderNumber: true,
                        totalAmount: true,
                        paidAmount: true,
                        remainingBalance: true,
                        status: true,
                        orderDate: true,
                        createdAt: true,
                        items: {
                            select: {
                                quantity: true,
                                unitPrice: true,
                                totalPrice: true,
                                product: { select: { name: true, sku: true } },
                            },
                        },
                    },
                },
            },
        });

        if (!customer) throw new Error("Customer not found");

        const [customerPayments, previousOrderPayments] = await Promise.all([
            prisma.customerPayment.findMany({
                where: { customerId: id, shopId },
                orderBy: [{ receivedAt: "desc" }, { id: "desc" }],
                include: {
                    orderPayments: {
                        select: {
                            order: { select: { orderNumber: true } },
                        },
                    },
                },
            }),
            prisma.orderPayment.findMany({
                where: {
                    shopId,
                    customerPaymentId: null,
                    order: { is: { shopId, customerId: id } },
                },
                orderBy: [{ paidAt: "desc" }, { id: "desc" }],
                include: { order: { select: { orderNumber: true } } },
            }),
        ]);

        const payments = [
            ...customerPayments.map((payment) => ({
                id: payment.id,
                amount: Number(payment.amount),
                paymentMethod: payment.paymentMethod,
                notes: payment.notes,
                receivedAt: payment.receivedAt,
                orderNumbers: [...new Set(payment.orderPayments.map((item) => item.order.orderNumber))],
            })),
            ...previousOrderPayments.map((payment) => ({
                id: payment.id,
                amount: Number(payment.amount),
                paymentMethod: payment.paymentMethod,
                notes: payment.notes,
                receivedAt: payment.paidAt,
                orderNumbers: [payment.order.orderNumber],
            })),
        ].sort((a, b) => b.receivedAt.getTime() - a.receivedAt.getTime());

        const totalOutstanding = round2(customer.orders.reduce(
            (sum, order) => sum + (order.status === "cancelled" ? 0 : Number(order.remainingBalance)),
            0
        ));
        let runningBalance = 0;
        const statement = [
            ...customer.orders.filter((order) => order.status !== "cancelled").map((order) => ({
                id: `order-${order.id}`,
                date: order.orderDate ?? order.createdAt,
                type: "order" as const,
                description: `Order ${order.orderNumber}`,
                orderNumber: order.orderNumber,
                debit: Number(order.totalAmount),
                credit: 0,
            })),
            ...payments.map((payment) => ({
                id: `payment-${payment.id}`,
                date: payment.receivedAt,
                type: "payment" as const,
                description: [
                    `Payment received · ${payment.paymentMethod}`,
                    payment.orderNumbers.length ? `Order ${payment.orderNumbers.join(", ")}` : "",
                    payment.notes ?? "",
                ].filter(Boolean).join(" · "),
                orderNumber: payment.orderNumbers.join(", ") || null,
                debit: 0,
                credit: payment.amount,
            })),
        ]
            .sort((a, b) => {
                const dateDifference = (a.date?.getTime() ?? 0) - (b.date?.getTime() ?? 0);
                if (dateDifference !== 0) return dateDifference;
                if (a.type !== b.type) return a.type === "order" ? -1 : 1;
                return a.id.localeCompare(b.id);
            })
            .map((entry) => {
                runningBalance = round2(runningBalance + entry.debit - entry.credit);
                return { ...entry, runningBalance };
            });

        return {
            customer: {
                id: customer.id,
                name: customer.name,
                email: customer.email,
                phone: customer.phone,
                city: customer.city,
                address: customer.address,
            },
            totalOutstanding,
            totalPaid: round2(payments.reduce((sum, payment) => sum + payment.amount, 0)),
            totalOrders: customer.orders.filter((order) => order.status !== "cancelled").length,
            orders: customer.orders.map((order) => ({
                ...order,
                totalAmount: Number(order.totalAmount),
                paidAmount: Number(order.paidAmount),
                remainingBalance: Number(order.remainingBalance),
                items: order.items.map((item) => ({
                    ...item,
                    unitPrice: Number(item.unitPrice),
                    totalPrice: Number(item.totalPrice),
                })),
            })),
            payments,
            statement,
        };
    } catch (error) {
        console.error("Error fetching customer ledger:", error);
        throw new Error("Failed to fetch customer ledger");
    }
}

export async function receiveCustomerPayment(input: {
    customerId: string;
    amount: number;
    paymentMethod: (typeof paymentMethods)[number];
    notes?: string;
}) {
    try {
        const user = await requirePermission("payments.receive");
        const validated = z.object({
            customerId: z.string().uuid(),
            amount: z.number().positive().max(99_999_999.99),
            paymentMethod: z.enum(paymentMethods),
            notes: z.string().trim().max(500).optional(),
        }).parse(input);
        const amount = round2(validated.amount);
        if (amount <= 0) throw new CustomerPaymentError("Payment must be greater than zero");

        await prisma.$transaction(async (tx) => {
            const customer = await tx.customer.findUnique({
                where: { id_shopId: { id: validated.customerId, shopId: user.shopId } },
                select: { id: true },
            });
            if (!customer) throw new CustomerPaymentError("Customer not found");

            const unpaidOrders = await tx.order.findMany({
                where: {
                    shopId: user.shopId,
                    customerId: validated.customerId,
                    remainingBalance: { gt: 0 },
                    status: { not: "cancelled" },
                },
                orderBy: [{ orderDate: "asc" }, { createdAt: "asc" }, { id: "asc" }],
                select: { id: true, orderNumber: true, remainingBalance: true },
            });
            const outstanding = round2(unpaidOrders.reduce(
                (sum, order) => sum + Number(order.remainingBalance),
                0
            ));
            if (outstanding <= 0) {
                throw new CustomerPaymentError("This customer has no outstanding balance");
            }
            if (amount > outstanding) {
                throw new CustomerPaymentError(
                    `Payment cannot exceed the outstanding balance of Rs ${outstanding.toFixed(2)}`
                );
            }

            const payment = await tx.customerPayment.create({
                data: {
                    shopId: user.shopId,
                    customerId: validated.customerId,
                    amount,
                    paymentMethod: validated.paymentMethod,
                    notes: validated.notes || null,
                },
            });
            let amountLeft = amount;
            const allocations: { orderId: string; amount: number }[] = [];

            for (const order of unpaidOrders) {
                if (amountLeft <= 0) break;
                const balance = Number(order.remainingBalance);
                const allocation = round2(Math.min(balance, amountLeft));
                const updated = await tx.order.updateMany({
                    where: { id: order.id, shopId: user.shopId, remainingBalance: order.remainingBalance },
                    data: {
                        paidAmount: { increment: allocation },
                        remainingBalance: { decrement: allocation },
                    },
                });
                if (updated.count === 0) {
                    throw new CustomerPaymentError("Customer balance changed. Refresh and try again.");
                }
                await tx.orderPayment.create({
                    data: {
                        shopId: user.shopId,
                        orderId: order.id,
                        customerPaymentId: payment.id,
                        amount: allocation,
                        paymentMethod: validated.paymentMethod,
                        notes: validated.notes || null,
                    },
                });
                allocations.push({ orderId: order.id, amount: allocation });
                amountLeft = round2(amountLeft - allocation);
            }

            if (amountLeft > 0) {
                throw new CustomerPaymentError("Could not apply the full payment. Refresh and try again.");
            }

            await writeAuditLog(tx, {
                shopId: user.shopId,
                userId: user.id,
                action: "customer.payment",
                entityType: "customer",
                entityId: validated.customerId,
                newData: {
                    paymentId: payment.id,
                    amount,
                    paymentMethod: validated.paymentMethod,
                    allocatedOrders: allocations.length,
                },
            });
        });

        revalidatePath(`/dashboard/customers/${validated.customerId}`);
        revalidatePath("/dashboard/customers");
        revalidatePath("/dashboard/orders");
        revalidatePath("/dashboard/outstanding");
        revalidatePath("/dashboard");
        return { ok: true as const };
    } catch (error) {
        console.error("Error receiving customer payment:", error);
        return {
            ok: false as const,
            error: error instanceof CustomerPaymentError
                ? error.message
                : error instanceof z.ZodError
                    ? error.issues[0]?.message ?? "Invalid payment details"
                    : error instanceof Error && (error.message === "Unauthorized" || error.message === "Forbidden")
                        ? error.message
                        : "Failed to record customer payment",
        };
    }
}

export async function createCustomer(data: z.infer<typeof customerSchema>) {
    try {
        const { shopId } = await requirePermission("customers.manage");

        const validated = customerSchema.parse(data);

        const email = validated.email || null;
        if (email) {
            const existingCustomer = await prisma.customer.findFirst({
                where: { email, shopId },
            });
            if (existingCustomer) {
                throw new Error("Customer with this email already exists");
            }
        }

        const customer = await prisma.customer.create({
            data: {
                shopId,
                name: validated.name,
                email,
                phone: validated.phone || null,
                city: validated.city || null,
                address: validated.address || null,
            },
        });

        revalidatePath("/dashboard/customers");
        return customer;
    } catch (error) {
        console.error("Error creating customer:", error);
        throw new Error("Failed to create customer");
    }
}

export async function updateCustomer(
    id: string,
    data: z.infer<typeof customerSchema>
) {
    try {
        const { shopId } = await requirePermission("customers.manage");

        const validated = customerSchema.parse(data);
        const email = validated.email || null;
        if (email) {
            const existingCustomer = await prisma.customer.findFirst({
                where: { email, id: { not: id }, shopId },
            });
            if (existingCustomer) {
                throw new Error("Customer with this email already exists");
            }
        }

        const customer = await prisma.customer.update({
            where: { id_shopId: { id, shopId } },
            data: {
                name: validated.name,
                email,
                phone: validated.phone || null,
                city: validated.city || null,
                address: validated.address || null,
            },
        });

        revalidatePath("/dashboard/customers");
        return customer;
    } catch (error) {
        console.error("Error updating customer:", error);
        throw new Error("Failed to update customer");
    }
}

export async function deleteCustomer(id: string) {
    try {
        const { shopId } = await requirePermission("customers.delete");

        // Check if customer has orders
        const orders = await prisma.order.count({
            where: { customerId: id, shopId },
        });

        if (orders > 0) {
            throw new Error("Cannot delete customer with associated orders");
        }

        await prisma.$transaction(async (tx) => {
            await tx.qarzLoan.updateMany({
                where: { customerId: id, shopId },
                data: { customerId: null },
            });
            await tx.customer.delete({
                where: { id_shopId: { id, shopId } },
            });
        });

        revalidatePath("/dashboard/customers");
    } catch (error) {
        console.error("Error deleting customer:", error);
        throw new Error("Failed to delete customer");
    }
}