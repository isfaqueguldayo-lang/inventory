import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiGuard, requireRole } from "@/lib/rbac";

const columns = [
    "record_type",
    "id",
    "reference",
    "date",
    "name",
    "customer",
    "contact",
    "details",
    "quantity",
    "amount",
    "paid",
    "outstanding",
    "payment_method",
    "notes",
] as const;

function csvCell(value: unknown): string {
    let text = value == null ? "" : String(value);
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
}

export async function GET() {
    const denied = await apiGuard("Admin");
    if (denied) return denied;

    try {
        const { shopId } = await requireRole("Admin");
        const [customers, products, orders, customerPayments, legacyPayments] = await Promise.all([
            prisma.customer.findMany({
                where: { shopId },
                orderBy: { name: "asc" },
                select: {
                    id: true,
                    name: true,
                    email: true,
                    phone: true,
                    city: true,
                    address: true,
                    createdAt: true,
                    orders: {
                        select: {
                            paidAmount: true,
                            remainingBalance: true,
                            status: true,
                        },
                    },
                },
            }),
            prisma.product.findMany({
                where: { shopId },
                orderBy: { name: "asc" },
                select: {
                    id: true,
                    name: true,
                    sku: true,
                    barcode: true,
                    purchasePrice: true,
                    sellingPrice: true,
                    stockQuantity: true,
                    minimumStock: true,
                },
            }),
            prisma.order.findMany({
                where: { shopId },
                orderBy: { createdAt: "asc" },
                select: {
                    id: true,
                    orderNumber: true,
                    orderDate: true,
                    createdAt: true,
                    status: true,
                    totalAmount: true,
                    paidAmount: true,
                    remainingBalance: true,
                    customer: { select: { name: true } },
                    items: {
                        select: {
                            quantity: true,
                            unitPrice: true,
                            product: { select: { name: true, sku: true } },
                        },
                    },
                },
            }),
            prisma.customerPayment.findMany({
                where: { shopId },
                orderBy: { receivedAt: "asc" },
                select: {
                    id: true,
                    amount: true,
                    paymentMethod: true,
                    notes: true,
                    receivedAt: true,
                    customer: { select: { name: true, email: true, phone: true } },
                    orderPayments: {
                        select: { order: { select: { orderNumber: true } } },
                    },
                },
            }),
            prisma.orderPayment.findMany({
                where: { shopId, customerPaymentId: null },
                orderBy: { paidAt: "asc" },
                select: {
                    id: true,
                    amount: true,
                    paymentMethod: true,
                    notes: true,
                    paidAt: true,
                    order: {
                        select: {
                            orderNumber: true,
                            customer: { select: { name: true, email: true, phone: true } },
                        },
                    },
                },
            }),
        ]);

        const rows: unknown[][] = [];
        for (const customer of customers) {
            const totalPaid = customer.orders.reduce((sum, order) => sum + Number(order.paidAmount), 0);
            const outstanding = customer.orders.reduce(
                (sum, order) => sum + (order.status === "cancelled" ? 0 : Number(order.remainingBalance)),
                0,
            );
            rows.push([
                "customer", customer.id, "", customer.createdAt?.toISOString(), customer.name,
                customer.email, customer.phone, [customer.city, customer.address].filter(Boolean).join(" "),
                "", "", totalPaid.toFixed(2), outstanding.toFixed(2), "", "",
            ]);
            rows.push([
                "outstanding", customer.id, "", "", customer.name, customer.email, customer.phone,
                "Current receivable balance", "", "", totalPaid.toFixed(2), outstanding.toFixed(2), "", "",
            ]);
        }

        for (const product of products) {
            rows.push([
                "product", product.id, product.sku, "", product.name, "", product.barcode,
                `Purchase Rs ${product.purchasePrice}; selling Rs ${product.sellingPrice}; minimum stock ${product.minimumStock ?? 0}`,
                Number(product.stockQuantity ?? 0), "", "", "", "", "",
            ]);
        }

        for (const order of orders) {
            rows.push([
                "order", order.id, order.orderNumber, (order.orderDate ?? order.createdAt)?.toISOString(),
                "", order.customer?.name, "",                 `Status: ${order.status || "pending"}; ${order.items.map((item) =>
                    `${item.product.name} (${item.product.sku}) x ${item.quantity} @ Rs ${item.unitPrice}`,
                ).join("; ")}`,
                order.items.reduce((sum, item) => sum + Number(item.quantity), 0),
                Number(order.totalAmount).toFixed(2), Number(order.paidAmount).toFixed(2),
                order.status === "cancelled" ? "0.00" : Number(order.remainingBalance).toFixed(2),
                "", "",
            ]);
        }

        for (const payment of customerPayments) {
            rows.push([
                "payment", payment.id,
                payment.orderPayments.map((item) => item.order.orderNumber).join("; "),
                payment.receivedAt.toISOString(), "", payment.customer.name,
                payment.customer.email || payment.customer.phone,
                payment.orderPayments.map((item) => item.order.orderNumber).filter(Boolean).join("; "),
                "", Number(payment.amount).toFixed(2), "", "", payment.paymentMethod, payment.notes,
            ]);
        }
        for (const payment of legacyPayments) {
            rows.push([
                "payment", payment.id, payment.order.orderNumber, payment.paidAt.toISOString(),
                "", payment.order.customer?.name,
                payment.order.customer?.email || payment.order.customer?.phone,
                payment.order.orderNumber, "", Number(payment.amount).toFixed(2), "", "",
                payment.paymentMethod, payment.notes,
            ]);
        }

        const csv = [
            columns.map(csvCell).join(","),
            ...rows.map((row) => row.map(csvCell).join(",")),
        ].join("\r\n");
        const date = new Date().toISOString().slice(0, 10);
        return new NextResponse(`\uFEFF${csv}`, {
            headers: {
                "Content-Type": "text/csv; charset=utf-8",
                "Content-Disposition": `attachment; filename="inventory-backup-${date}.csv"`,
                "Cache-Control": "no-store",
            },
        });
    } catch (error) {
        console.error("Failed to export inventory backup:", error);
        return NextResponse.json({ error: "Could not create the backup file." }, { status: 500 });
    }
}
