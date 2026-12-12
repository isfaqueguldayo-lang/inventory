"use client";

import Link from "next/link";
import { ArrowLeft, BookOpen, Download, Phone, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/use-toast";
import { ReceivePaymentDialog } from "@/components/customers/ReceivePaymentDialog";

type CustomerLedger = Awaited<ReturnType<typeof import("@/actions/customers").getCustomerLedger>>;

function formatDate(date: Date | string | null) {
    return date ? new Date(date).toLocaleString() : "-";
}

export function CustomerLedgerClient({
    ledger,
    canReceivePayments,
}: {
    ledger: CustomerLedger;
    canReceivePayments: boolean;
}) {
    const printStatement = () => {
        const printWindow = window.open("", "_blank");
        if (!printWindow) {
            toast({
                title: "Statement could not be printed",
                description: "Allow pop-ups to print the customer statement.",
                variant: "destructive",
            });
            return;
        }
        const escapeHtml = (value: string) => value
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
        const rows = ledger.statement.map((entry) => `
            <tr>
                <td>${escapeHtml(formatDate(entry.date))}<br>${escapeHtml(entry.description)}</td>
                <td class="amount">${entry.debit ? `Rs ${entry.debit.toFixed(2)}` : "-"}</td>
                <td class="amount">${entry.credit ? `Rs ${entry.credit.toFixed(2)}` : "-"}</td>
                <td class="amount">Rs ${entry.runningBalance.toFixed(2)}</td>
            </tr>
        `).join("");
        const customerDetails = [
            ledger.customer.phone ? `Phone: ${ledger.customer.phone}` : "",
            ledger.customer.email ? `Email: ${ledger.customer.email}` : "",
            [ledger.customer.address, ledger.customer.city].filter(Boolean).join(", "),
        ].filter(Boolean).map((detail) => `<p>${escapeHtml(detail)}</p>`).join("");

        printWindow.document.write(`<!doctype html>
            <html><head><title>Statement - ${escapeHtml(ledger.customer.name)}</title>
            <style>
                @page { size: A4; margin: 14mm; }
                body { font: 12px Arial, sans-serif; color: #111; }
                h1 { font-size: 20px; margin-bottom: 4px; }
                h2 { font-size: 15px; margin-bottom: 4px; }
                p { margin: 2px 0; color: #444; }
                .outstanding { margin: 16px 0; padding: 10px; background: #fee2e2; color: #991b1b; font-weight: bold; }
                table { width: 100%; border-collapse: collapse; }
                th, td { padding: 7px 5px; border-bottom: 1px solid #ddd; text-align: left; }
                th { background: #f1f5f9; }
                .amount { text-align: right; white-space: nowrap; }
            </style></head><body>
                <h1>Customer Account Statement</h1>
                <h2>${escapeHtml(ledger.customer.name)}</h2>
                ${customerDetails}
                <div class="outstanding">Current Outstanding: Rs ${ledger.totalOutstanding.toFixed(2)}</div>
                <table><thead><tr><th>Date / Details</th><th class="amount">Debit</th><th class="amount">Credit</th><th class="amount">Balance</th></tr></thead>
                <tbody>${rows || '<tr><td colspan="4">No ledger activity.</td></tr>'}</tbody></table>
            </body></html>`);
        printWindow.document.close();
        printWindow.focus();
        window.setTimeout(() => printWindow.print(), 250);
    };

    const downloadStatement = async () => {
        try {
            const { jsPDF } = await import("jspdf");
            const doc = new jsPDF({ unit: "mm", format: "a4" });
            const margin = 14;
            const pageWidth = doc.internal.pageSize.getWidth();
            const pageHeight = doc.internal.pageSize.getHeight();
            const right = pageWidth - margin;
            let y = 18;

            const drawTableHeader = () => {
                doc.setFillColor(238, 242, 247);
                doc.rect(margin, y - 5, right - margin, 9, "F");
                doc.setFont("helvetica", "bold");
                doc.setFontSize(8);
                doc.text("Date / Details", margin + 2, y);
                doc.text("Debit", 125, y, { align: "right" });
                doc.text("Credit", 158, y, { align: "right" });
                doc.text("Balance", right - 2, y, { align: "right" });
                y += 8;
                doc.setFont("helvetica", "normal");
            };

            doc.setFont("helvetica", "bold");
            doc.setFontSize(18);
            doc.text("Customer Account Statement", margin, y);
            y += 10;
            doc.setFont("helvetica", "bold");
            doc.setFontSize(12);
            doc.text(ledger.customer.name, margin, y);
            y += 6;
            doc.setFont("helvetica", "normal");
            doc.setFontSize(9);
            for (const detail of [
                ledger.customer.phone ? `Phone: ${ledger.customer.phone}` : "",
                ledger.customer.email ? `Email: ${ledger.customer.email}` : "",
                [ledger.customer.address, ledger.customer.city].filter(Boolean).join(", "),
            ].filter(Boolean)) {
                const lines = doc.splitTextToSize(detail, right - margin) as string[];
                doc.text(lines, margin, y);
                y += lines.length * 4;
            }
            y += 4;
            doc.setFillColor(254, 226, 226);
            doc.roundedRect(margin, y - 4, right - margin, 12, 2, 2, "F");
            doc.setTextColor(153, 27, 27);
            doc.setFont("helvetica", "bold");
            doc.setFontSize(11);
            doc.text(`Current Outstanding: Rs ${ledger.totalOutstanding.toFixed(2)}`, margin + 3, y + 3);
            doc.setTextColor(0, 0, 0);
            y += 16;
            drawTableHeader();

            for (const entry of ledger.statement) {
                const description = doc.splitTextToSize(
                    `${formatDate(entry.date)} · ${entry.description}`,
                    82
                ) as string[];
                const rowHeight = Math.max(7, description.length * 4);
                if (y + rowHeight > pageHeight - margin) {
                    doc.addPage();
                    y = 18;
                    drawTableHeader();
                }
                doc.setFontSize(8);
                doc.text(description, margin + 2, y);
                doc.text(entry.debit ? `Rs ${entry.debit.toFixed(2)}` : "-", 125, y, { align: "right" });
                doc.text(entry.credit ? `Rs ${entry.credit.toFixed(2)}` : "-", 158, y, { align: "right" });
                doc.text(`Rs ${entry.runningBalance.toFixed(2)}`, right - 2, y, { align: "right" });
                y += rowHeight;
                doc.setDrawColor(225);
                doc.line(margin, y - 2, right, y - 2);
            }

            const filename = ledger.customer.name.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "customer";
            doc.save(`${filename}-statement.pdf`);
        } catch (error) {
            console.error("Failed to download customer statement:", error);
            toast({
                title: "Statement could not be downloaded",
                description: error instanceof Error ? error.message : "Please try again.",
                variant: "destructive",
            });
        }
    };

    return (
        <div className="space-y-6">
            <header className="flex min-w-0 flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="flex min-w-0 items-start gap-3">
                    <Button variant="outline" size="icon" asChild aria-label="Back to customers">
                        <Link href="/dashboard/customers"><ArrowLeft className="h-4 w-4" /></Link>
                    </Button>
                    <div className="min-w-0">
                        <h1 className="break-words text-2xl font-bold tracking-tight sm:text-3xl">{ledger.customer.name}</h1>
                        <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
                            {ledger.customer.phone && <span className="inline-flex min-w-0 items-center gap-1"><Phone className="h-3.5 w-3.5 shrink-0" /><span className="break-all">{ledger.customer.phone}</span></span>}
                            {ledger.customer.email && <span className="break-all">{ledger.customer.email}</span>}
                        </p>
                        {ledger.customer.address && <p className="mt-1 break-words text-sm text-muted-foreground">{ledger.customer.address}{ledger.customer.city ? `, ${ledger.customer.city}` : ""}</p>}
                    </div>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap lg:justify-end">
                    <Button type="button" variant="outline" className="w-full text-xs sm:w-auto sm:text-sm" onClick={printStatement}>
                        <Printer className="mr-2 h-4 w-4" />Print Statement
                    </Button>
                    <Button type="button" variant="outline" className="w-full text-xs sm:w-auto sm:text-sm" onClick={downloadStatement}>
                        <Download className="mr-2 h-4 w-4" />Download Statement PDF
                    </Button>
                    {canReceivePayments && <ReceivePaymentDialog
                        customers={[{
                            id: ledger.customer.id,
                            name: ledger.customer.name,
                            totalOutstanding: ledger.totalOutstanding,
                        }]}
                        emphasized
                    />}
                    <Button variant="outline" className="w-full text-xs sm:w-auto sm:text-sm" asChild>
                        <Link href="/dashboard/customers"><BookOpen className="mr-2 h-4 w-4" />All Customers</Link>
                    </Button>
                </div>
            </header>

            <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                <div className="rounded-xl border bg-card p-5">
                    <p className="text-sm text-muted-foreground">Total Orders</p>
                    <p className="mt-1 text-2xl font-bold">{ledger.totalOrders}</p>
                </div>
                <div className="rounded-xl border bg-card p-5">
                    <p className="text-sm text-muted-foreground">Total Paid · Lifetime</p>
                    <p className="mt-1 text-2xl font-bold text-emerald-600">Rs {ledger.totalPaid.toFixed(2)}</p>
                </div>
                <div className="rounded-xl border border-red-300 bg-red-50 p-5 dark:border-red-900 dark:bg-red-950/30">
                    <p className="text-sm font-medium text-red-700 dark:text-red-300">Current Outstanding · Udhaar</p>
                    <p className="mt-1 text-3xl font-bold tracking-tight text-red-700 dark:text-red-300">Rs {ledger.totalOutstanding.toFixed(2)}</p>
                </div>
            </section>

            <section className="space-y-3">
                <h2 className="text-lg font-semibold">Orders · Paid and Remaining</h2>
                {ledger.orders.length === 0 ? (
                    <div className="rounded-lg border p-6 text-center text-sm text-muted-foreground">No orders for this customer yet.</div>
                ) : (
                    <>
                    <div className="space-y-3 xl:hidden">
                        {ledger.orders.map((order) => (
                            <article key={order.id} className="space-y-3 rounded-xl border bg-card p-4">
                                <div className="flex min-w-0 items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <p className="font-semibold">{order.orderNumber}</p>
                                        <p className="text-xs text-muted-foreground">{formatDate(order.orderDate ?? order.createdAt)}</p>
                                    </div>
                                    <span className="shrink-0 font-semibold">Rs {order.totalAmount.toFixed(2)}</span>
                                </div>
                                <p className="break-words text-xs text-muted-foreground">
                                    {order.items.map((item) => `${item.product.name} × ${item.quantity}`).join(", ")}
                                </p>
                                <div className="grid grid-cols-2 gap-3 border-t pt-3 text-sm">
                                    <div>
                                        <p className="text-xs text-muted-foreground">Paid</p>
                                        <p className="font-medium">Rs {order.paidAmount.toFixed(2)}</p>
                                    </div>
                                    <div>
                                        <p className="text-xs text-muted-foreground">Remaining</p>
                                        <p className={`font-semibold ${order.remainingBalance > 0 ? "text-red-600" : "text-emerald-600"}`}>
                                            Rs {order.remainingBalance.toFixed(2)}
                                        </p>
                                    </div>
                                </div>
                            </article>
                        ))}
                    </div>
                    <div className="hidden overflow-x-auto rounded-xl border bg-card xl:block">
                        <table className="w-full text-sm">
                            <thead className="border-b text-left text-muted-foreground">
                                <tr>
                                    <th className="p-3 font-medium">Order / Items</th>
                                    <th className="p-3 font-medium">Date</th>
                                    <th className="p-3 text-right font-medium">Total</th>
                                    <th className="p-3 text-right font-medium">Paid</th>
                                    <th className="p-3 text-right font-medium">Remaining</th>
                                </tr>
                            </thead>
                            <tbody>
                                {ledger.orders.map((order) => (
                                    <tr key={order.id} className="border-b last:border-0">
                                        <td className="p-3">
                                            <p className="font-medium">{order.orderNumber}</p>
                                            <p className="max-w-sm text-xs text-muted-foreground">
                                                {order.items.map((item) => `${item.product.name} × ${item.quantity}`).join(", ")}
                                            </p>
                                        </td>
                                        <td className="whitespace-nowrap p-3">{formatDate(order.orderDate ?? order.createdAt)}</td>
                                        <td className="whitespace-nowrap p-3 text-right">Rs {order.totalAmount.toFixed(2)}</td>
                                        <td className="whitespace-nowrap p-3 text-right">Rs {order.paidAmount.toFixed(2)}</td>
                                        <td className={`whitespace-nowrap p-3 text-right font-semibold ${order.remainingBalance > 0 ? "text-red-600" : "text-emerald-600"}`}>
                                            Rs {order.remainingBalance.toFixed(2)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    </>
                )}
            </section>

            <section className="grid gap-6 xl:grid-cols-2">
                <div className="space-y-3">
                    <h2 className="text-lg font-semibold">Payments Received</h2>
                    <div className="space-y-3 xl:hidden">
                        {ledger.payments.map((payment) => (
                            <article key={payment.id} className="space-y-2 rounded-xl border bg-card p-4">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <p className="font-medium">{formatDate(payment.receivedAt)}</p>
                                        <p className="text-sm text-muted-foreground">{payment.paymentMethod}</p>
                                    </div>
                                    <p className="shrink-0 font-semibold text-emerald-600">Rs {payment.amount.toFixed(2)}</p>
                                </div>
                                {payment.notes && <p className="break-words text-sm text-muted-foreground">{payment.notes}</p>}
                                {payment.orderNumbers.length > 0 && <p className="break-words text-xs text-muted-foreground">Order {payment.orderNumbers.join(", ")}</p>}
                            </article>
                        ))}
                        {ledger.payments.length === 0 && <div className="rounded-xl border p-6 text-center text-sm text-muted-foreground">No payments recorded yet.</div>}
                    </div>
                    <div className="hidden overflow-x-auto rounded-xl border bg-card xl:block">
                        <table className="w-full text-sm">
                            <thead className="border-b text-left text-muted-foreground">
                                <tr>
                                    <th className="p-3 font-medium">Date</th>
                                    <th className="p-3 font-medium">Method / Note</th>
                                    <th className="p-3 text-right font-medium">Amount</th>
                                </tr>
                            </thead>
                            <tbody>
                                {ledger.payments.map((payment) => (
                                    <tr key={payment.id} className="border-b last:border-0">
                                        <td className="whitespace-nowrap p-3">{formatDate(payment.receivedAt)}</td>
                                        <td className="p-3">
                                            <p>{payment.paymentMethod}</p>
                                            {payment.notes && <p className="text-xs text-muted-foreground">{payment.notes}</p>}
                                            {payment.orderNumbers.length > 0 && <p className="text-xs text-muted-foreground">Order {payment.orderNumbers.join(", ")}</p>}
                                        </td>
                                        <td className="whitespace-nowrap p-3 text-right font-semibold text-emerald-600">Rs {payment.amount.toFixed(2)}</td>
                                    </tr>
                                ))}
                                {ledger.payments.length === 0 && <tr><td colSpan={3} className="p-6 text-center text-muted-foreground">No payments recorded yet.</td></tr>}
                            </tbody>
                        </table>
                    </div>
                </div>

                <div className="space-y-3">
                    <h2 className="text-lg font-semibold">Date-wise Statement</h2>
                    <div className="max-h-[34rem] space-y-3 overflow-y-auto xl:hidden">
                        {ledger.statement.map((entry) => (
                            <article key={entry.id} className="space-y-3 rounded-xl border bg-card p-4">
                                <div>
                                    <p className="break-words font-medium">{entry.description}</p>
                                    <p className="mt-1 text-xs text-muted-foreground">{formatDate(entry.date)}</p>
                                </div>
                                <div className="grid grid-cols-2 gap-3 border-t pt-3 text-sm">
                                    <div>
                                        <p className="text-xs text-muted-foreground">Debit</p>
                                        <p>{entry.debit ? `Rs ${entry.debit.toFixed(2)}` : "-"}</p>
                                    </div>
                                    <div>
                                        <p className="text-xs text-muted-foreground">Credit</p>
                                        <p>{entry.credit ? `Rs ${entry.credit.toFixed(2)}` : "-"}</p>
                                    </div>
                                    <div className="col-span-2">
                                        <p className="text-xs text-muted-foreground">Running balance</p>
                                        <p className="font-semibold">Rs {entry.runningBalance.toFixed(2)}</p>
                                    </div>
                                </div>
                            </article>
                        ))}
                        {ledger.statement.length === 0 && <div className="rounded-xl border p-6 text-center text-sm text-muted-foreground">No ledger activity yet.</div>}
                    </div>
                    <div className="hidden max-h-[34rem] overflow-auto rounded-xl border bg-card xl:block">
                        <table className="w-full text-sm">
                            <thead className="sticky top-0 border-b bg-card text-left text-muted-foreground">
                                <tr>
                                    <th className="p-3 font-medium">Date / Details</th>
                                    <th className="p-3 text-right font-medium">Debit</th>
                                    <th className="p-3 text-right font-medium">Credit</th>
                                    <th className="p-3 text-right font-medium">Balance</th>
                                </tr>
                            </thead>
                            <tbody>
                                {ledger.statement.map((entry) => (
                                    <tr key={entry.id} className="border-b last:border-0">
                                        <td className="p-3">
                                            <p className="font-medium">{entry.description}</p>
                                            <p className="text-xs text-muted-foreground">{formatDate(entry.date)}</p>
                                        </td>
                                        <td className="whitespace-nowrap p-3 text-right">{entry.debit ? `Rs ${entry.debit.toFixed(2)}` : "-"}</td>
                                        <td className="whitespace-nowrap p-3 text-right">{entry.credit ? `Rs ${entry.credit.toFixed(2)}` : "-"}</td>
                                        <td className="whitespace-nowrap p-3 text-right font-semibold">Rs {entry.runningBalance.toFixed(2)}</td>
                                    </tr>
                                ))}
                                {ledger.statement.length === 0 && <tr><td colSpan={4} className="p-6 text-center text-muted-foreground">No ledger activity yet.</td></tr>}
                            </tbody>
                        </table>
                    </div>
                </div>
            </section>
        </div>
    );
}
