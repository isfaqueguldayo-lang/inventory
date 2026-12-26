"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { recordOrderPayment } from "@/actions/orders";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { toast } from "@/components/ui/use-toast";
import { ReceivePaymentDialog } from "@/components/customers/ReceivePaymentDialog";

type OutstandingOrder = {
    id: string;
    orderNumber: string;
    totalAmount: number;
    paidAmount: number;
    remainingBalance: number;
    orderDate: Date | null;
    createdAt: Date | null;
    items: { quantity: number; product: { name: string } }[];
};

type OutstandingCustomer = {
    id: string;
    name: string;
    totalOutstanding: number;
    oldestUnpaidDate: Date | null;
    orders: OutstandingOrder[];
};

export function OutstandingPageClient({
    customers,
    canReceivePayments,
}: {
    customers: OutstandingCustomer[];
    canReceivePayments: boolean;
}) {
    const router = useRouter();
    const [payments, setPayments] = useState<Record<string, string>>({});
    const [savingOrder, setSavingOrder] = useState<string | null>(null);
    const [paymentMethod, setPaymentMethod] = useState("Cash");
    const total = customers.reduce((sum, customer) => sum + customer.totalOutstanding, 0);

    const collectPayment = async (order: OutstandingOrder) => {
        const amount = Number(payments[order.id]);
        if (!Number.isFinite(amount) || amount <= 0) {
            toast({ title: "Enter a payment amount", variant: "destructive" });
            return;
        }
        setSavingOrder(order.id);
        const result = await recordOrderPayment(order.id, amount, { paymentMethod });
        setSavingOrder(null);
        if (!result.ok) {
            toast({ title: "Payment not recorded", description: result.error, variant: "destructive" });
            return;
        }
        toast({ title: "Payment recorded" });
        setPayments((current) => ({ ...current, [order.id]: "" }));
        router.refresh();
    };

    return (
        <div className="space-y-6">
            <header>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Outstanding Receivables</h1>
                <p className="text-sm text-muted-foreground">Customer balances and unpaid order details.</p>
            </header>

            <section className="rounded-xl border bg-card p-5">
                <p className="text-sm text-muted-foreground">Total Amount to Collect</p>
                <p className="text-3xl font-bold">Rs {total.toFixed(2)}</p>
                <div className="mt-4 max-w-xs space-y-2">
                    <label htmlFor="collection-payment-method" className="text-sm font-medium">Payment method for collections</label>
                    <select
                        id="collection-payment-method"
                        value={paymentMethod}
                        onChange={(event) => setPaymentMethod(event.target.value)}
                        className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    >
                        {["Cash", "Bank", "JazzCash", "EasyPaisa", "Other"].map((method) => (
                            <option key={method} value={method}>{method}</option>
                        ))}
                    </select>
                </div>
            </section>

            {customers.length === 0 ? (
                <div className="rounded-lg border p-8 text-center text-sm text-muted-foreground">
                    No customer balances are outstanding.
                </div>
            ) : (
                <div className="space-y-4">
                    {customers.map((customer) => (
                        <details key={customer.id} className="rounded-xl border bg-card" open>
                            <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-3 p-4">
                                <span>
                                    <Link
                                        href={`/dashboard/customers/${customer.id}`}
                                        onClick={(event) => event.stopPropagation()}
                                        className="block font-semibold hover:text-primary hover:underline"
                                    >
                                        {customer.name} · Open ledger
                                    </Link>
                                    <span className="text-sm text-muted-foreground">
                                        Oldest unpaid order: {customer.oldestUnpaidDate
                                            ? new Date(customer.oldestUnpaidDate).toLocaleString()
                                            : "-"}
                                    </span>
                                </span>
                                <span className="font-bold">Rs {customer.totalOutstanding.toFixed(2)}</span>
                            </summary>
                            <div className="border-t p-4">
                                {canReceivePayments && customer.totalOutstanding > 0 && (
                                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-background/60 p-3">
                                        <div>
                                            <p className="text-sm font-medium">Customer balance recovery</p>
                                            <p className="text-xs text-muted-foreground">Apply a payment across this customer&apos;s oldest unpaid orders.</p>
                                        </div>
                                        <ReceivePaymentDialog
                                            customers={[{
                                                id: customer.id,
                                                name: customer.name,
                                                totalOutstanding: customer.totalOutstanding,
                                            }]}
                                            triggerLabel="Receive Payment"
                                        />
                                    </div>
                                )}
                                <div className="space-y-4 xl:hidden">
                                    {customer.orders.map((order) => (
                                        <div key={order.id} className="space-y-2 rounded-lg border p-3">
                                            <div className="flex justify-between gap-3">
                                                <span className="font-medium">{order.orderNumber}</span>
                                                <span className="text-sm text-muted-foreground">
                                                    {order.orderDate ? new Date(order.orderDate).toLocaleDateString() : "-"}
                                                </span>
                                            </div>
                                            <p className="text-sm text-muted-foreground">
                                                {order.items.map((item) => `${item.product.name} × ${item.quantity}`).join(", ")}
                                            </p>
                                            <p className="text-sm">
                                                Bill Rs {order.totalAmount.toFixed(2)} · Paid Rs {order.paidAmount.toFixed(2)} ·
                                                <span className="font-semibold"> Balance Rs {order.remainingBalance.toFixed(2)}</span>
                                            </p>
                                            <div className="flex gap-2">
                                                <Input
                                                    aria-label={`Payment for ${order.orderNumber}`}
                                                    type="number"
                                                    min="0.01"
                                                    max={order.remainingBalance}
                                                    step="0.01"
                                                    placeholder="Payment amount"
                                                    value={payments[order.id] ?? ""}
                                                    onChange={(event) => setPayments({ ...payments, [order.id]: event.target.value })}
                                                />
                                                <Button size="sm" disabled={savingOrder === order.id} onClick={() => collectPayment(order)}>
                                                    {savingOrder === order.id ? "Saving..." : "Collect"}
                                                </Button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                                <div className="hidden overflow-x-auto xl:block">
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead>Order / Reason</TableHead>
                                                <TableHead>Date</TableHead>
                                                <TableHead>Bill</TableHead>
                                                <TableHead>Paid</TableHead>
                                                <TableHead>Balance</TableHead>
                                                <TableHead>Collect payment</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {customer.orders.map((order) => (
                                                <TableRow key={order.id}>
                                                    <TableCell>
                                                        <div className="font-medium">{order.orderNumber}</div>
                                                        <div className="text-xs text-muted-foreground">
                                                            {order.items.map((item) => `${item.product.name} × ${item.quantity}`).join(", ")}
                                                        </div>
                                                    </TableCell>
                                                    <TableCell className="whitespace-nowrap">
                                                        {order.orderDate ? new Date(order.orderDate).toLocaleString() : "-"}
                                                    </TableCell>
                                                    <TableCell>Rs {order.totalAmount.toFixed(2)}</TableCell>
                                                    <TableCell>Rs {order.paidAmount.toFixed(2)}</TableCell>
                                                    <TableCell className="font-semibold">Rs {order.remainingBalance.toFixed(2)}</TableCell>
                                                    <TableCell>
                                                        <div className="flex min-w-48 gap-2">
                                                            <Input
                                                                aria-label={`Payment for ${order.orderNumber}`}
                                                                type="number"
                                                                min="0.01"
                                                                max={order.remainingBalance}
                                                                step="0.01"
                                                                value={payments[order.id] ?? ""}
                                                                onChange={(event) => setPayments({ ...payments, [order.id]: event.target.value })}
                                                            />
                                                            <Button size="sm" disabled={savingOrder === order.id} onClick={() => collectPayment(order)}>
                                                                {savingOrder === order.id ? "Saving..." : "Collect"}
                                                            </Button>
                                                        </div>
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </div>
                            </div>
                        </details>
                    ))}
                </div>
            )}
        </div>
    );
}
