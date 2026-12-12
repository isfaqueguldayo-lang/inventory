import { getDailyReport } from "@/actions/dashboard";
import { DailyMetrics } from "@/components/dashboard/DailyMetrics";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type SearchParams = { date?: string | string[] };

function firstParam(value: string | string[] | undefined) {
    return Array.isArray(value) ? value[0] : value;
}

export default async function DailyReportPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
    const params = await searchParams;
    const requestedDate = firstParam(params.date);
    const date = requestedDate && /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) ? requestedDate : undefined;
    const report = await getDailyReport(date);

    return (
        <div className="space-y-6">
            <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Daily Cash & Profit</h1>
                    <p className="text-sm text-muted-foreground">Collections, today&apos;s remaining credit, and completed-sale profit.</p>
                </div>
                <form className="flex w-full items-end gap-2 sm:w-auto">
                    <div className="min-w-0 flex-1 space-y-1 sm:flex-none">
                        <label htmlFor="report-date" className="text-sm font-medium">Report date</label>
                        <Input id="report-date" name="date" type="date" defaultValue={report.date} />
                    </div>
                    <Button type="submit" variant="outline">View</Button>
                </form>
            </header>

            <DailyMetrics report={report} />

            <section id="payments" className="scroll-mt-6 space-y-3">
                <h2 className="text-xl font-semibold">Payments received · Rs {report.todayCash.toFixed(2)}</h2>
                <div className="space-y-3 xl:hidden">
                    {report.payments.map((payment) => (
                        <article key={payment.id} className="space-y-2 rounded-xl border bg-card p-4">
                            <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <p className="break-words font-semibold">{payment.customerName}</p>
                                    <p className="text-xs text-muted-foreground">
                                        {new Date(payment.receivedAt).toLocaleTimeString()} · {payment.paymentMethod}
                                    </p>
                                </div>
                                <p className="shrink-0 font-semibold">Rs {payment.amount.toFixed(2)}</p>
                            </div>
                            <p className="break-words text-sm text-muted-foreground">Order {payment.orderNumbers.join(", ") || "-"}</p>
                            {payment.notes && <p className="break-words text-sm text-muted-foreground">{payment.notes}</p>}
                        </article>
                    ))}
                    {report.payments.length === 0 && <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">No payments received on this date.</p>}
                </div>
                <div className="hidden overflow-x-auto rounded-xl border bg-card xl:block">
                    <Table>
                        <TableHeader><TableRow>
                            <TableHead>Time</TableHead><TableHead>Customer</TableHead><TableHead>Order</TableHead>
                            <TableHead>Method / Note</TableHead><TableHead className="text-right">Amount</TableHead>
                        </TableRow></TableHeader>
                        <TableBody>
                            {report.payments.map((payment) => (
                                <TableRow key={payment.id}>
                                    <TableCell className="whitespace-nowrap">{new Date(payment.receivedAt).toLocaleTimeString()}</TableCell>
                                    <TableCell>{payment.customerName}</TableCell>
                                    <TableCell>{payment.orderNumbers.join(", ") || "-"}</TableCell>
                                    <TableCell>{payment.paymentMethod}{payment.notes ? <span className="block text-xs text-muted-foreground">{payment.notes}</span> : null}</TableCell>
                                    <TableCell className="text-right font-semibold">Rs {payment.amount.toFixed(2)}</TableCell>
                                </TableRow>
                            ))}
                            {report.payments.length === 0 && <TableRow><TableCell colSpan={5} className="py-8 text-center text-muted-foreground">No payments received on this date.</TableCell></TableRow>}
                        </TableBody>
                    </Table>
                </div>
            </section>

            <section id="udhaar" className="scroll-mt-6 space-y-3">
                <h2 className="text-xl font-semibold">Udhaar from today&apos;s orders · Rs {report.newUdhaar.toFixed(2)}</h2>
                <div className="space-y-3 xl:hidden">
                    {report.orders.map((order) => (
                        <article key={order.id} className="space-y-3 rounded-xl border bg-card p-4">
                            <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <p className="break-words font-semibold">{order.orderNumber}</p>
                                    <p className="break-words text-sm text-muted-foreground">{order.customer?.name ?? "Walk-in"}</p>
                                </div>
                                <p className="shrink-0 font-semibold">Rs {order.remainingBalance.toFixed(2)}</p>
                            </div>
                            <div className="grid grid-cols-2 gap-3 border-t pt-3 text-sm">
                                <div><p className="text-xs text-muted-foreground">Total</p><p>Rs {order.totalAmount.toFixed(2)}</p></div>
                                <div><p className="text-xs text-muted-foreground">Paid</p><p>Rs {order.paidAmount.toFixed(2)}</p></div>
                            </div>
                        </article>
                    ))}
                    {report.orders.length === 0 && <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">No customer orders on this date.</p>}
                </div>
                <div className="hidden overflow-x-auto rounded-xl border bg-card xl:block">
                    <Table>
                        <TableHeader><TableRow>
                            <TableHead>Order</TableHead><TableHead>Customer</TableHead><TableHead>Total</TableHead>
                            <TableHead>Paid</TableHead><TableHead className="text-right">Remaining</TableHead>
                        </TableRow></TableHeader>
                        <TableBody>
                            {report.orders.map((order) => (
                                <TableRow key={order.id}>
                                    <TableCell>{order.orderNumber}</TableCell>
                                    <TableCell>{order.customer?.name ?? "Walk-in"}</TableCell>
                                    <TableCell>Rs {order.totalAmount.toFixed(2)}</TableCell>
                                    <TableCell>Rs {order.paidAmount.toFixed(2)}</TableCell>
                                    <TableCell className="text-right font-semibold">Rs {order.remainingBalance.toFixed(2)}</TableCell>
                                </TableRow>
                            ))}
                            {report.orders.length === 0 && <TableRow><TableCell colSpan={5} className="py-8 text-center text-muted-foreground">No customer orders on this date.</TableCell></TableRow>}
                        </TableBody>
                    </Table>
                </div>
            </section>

            <section id="profit" className="scroll-mt-6 space-y-3">
                <h2 className="text-xl font-semibold">Profit by Product · Rs {report.todayProfit.toFixed(2)}</h2>
                <div className="space-y-3 xl:hidden">
                    {report.products.map((product) => (
                        <article key={product.productId} className="flex items-start justify-between gap-3 rounded-xl border bg-card p-4">
                            <div className="min-w-0">
                                <p className="break-words font-semibold">{product.productName}</p>
                                <p className="text-sm text-muted-foreground">Quantity sold: {product.quantitySold}</p>
                            </div>
                            <p className="shrink-0 font-semibold">Rs {product.profit.toFixed(2)}</p>
                        </article>
                    ))}
                    {report.products.length === 0 && <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">No completed sales on this date.</p>}
                </div>
                <div className="hidden overflow-x-auto rounded-xl border bg-card xl:block">
                    <Table>
                        <TableHeader><TableRow>
                            <TableHead>Product</TableHead><TableHead>Quantity Sold</TableHead><TableHead className="text-right">Profit</TableHead>
                        </TableRow></TableHeader>
                        <TableBody>
                            {report.products.map((product) => (
                                <TableRow key={product.productId}>
                                    <TableCell className="font-medium">{product.productName}</TableCell>
                                    <TableCell>{product.quantitySold}</TableCell>
                                    <TableCell className="text-right font-semibold">Rs {product.profit.toFixed(2)}</TableCell>
                                </TableRow>
                            ))}
                            {report.products.length === 0 && <TableRow><TableCell colSpan={3} className="py-8 text-center text-muted-foreground">No completed sales on this date.</TableCell></TableRow>}
                        </TableBody>
                    </Table>
                </div>
            </section>
        </div>
    );
}
