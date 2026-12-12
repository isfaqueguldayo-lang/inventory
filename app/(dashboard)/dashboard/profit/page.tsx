import Link from "next/link";
import { getProfitBreakdown } from "@/actions/dashboard";
import { getProductProfitBreakdown } from "@/actions/dashboard";
import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";

export default async function ProfitPage() {
    const [items, products] = await Promise.all([
        getProfitBreakdown(),
        getProductProfitBreakdown(),
    ]);
    const totalProfit = items.reduce((sum, item) => sum + item.profitAmount, 0);

    return (
        <div className="space-y-6">
            <header>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Profit Breakdown</h1>
                <p className="text-sm text-muted-foreground">Completed sales, calculated from each item&apos;s sale and purchase price.</p>
            </header>
            <Card>
                <CardHeader>
                    <CardTitle className="text-base">Total Profit</CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-3xl font-bold">Rs {totalProfit.toFixed(2)}</p>
                </CardContent>
            </Card>
            <section className="space-y-3">
                <h2 className="text-xl font-semibold">Profit by Product</h2>
                <div className="space-y-3 xl:hidden">
                    {products.map((product) => (
                        <article key={product.productId} className="flex items-start justify-between gap-3 rounded-xl border bg-card p-4">
                            <div className="min-w-0">
                                <Link href={`/dashboard/products/${product.productId}`} className="break-words font-semibold hover:text-primary hover:underline">
                                    {product.productName}
                                </Link>
                                <p className="text-sm text-muted-foreground">Quantity sold: {product.quantitySold}</p>
                            </div>
                            <p className="shrink-0 font-semibold">Rs {product.profit.toFixed(2)}</p>
                        </article>
                    ))}
                    {products.length === 0 && <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">No completed sales yet.</p>}
                </div>
                <div className="hidden overflow-x-auto rounded-lg border bg-card xl:block">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Product</TableHead>
                                <TableHead>Quantity Sold</TableHead>
                                <TableHead className="text-right">Total Profit</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {products.map((product) => (
                                <TableRow key={product.productId}>
                                    <TableCell className="font-medium">
                                        <Link href={`/dashboard/products/${product.productId}`} className="hover:text-primary hover:underline">
                                            {product.productName}
                                        </Link>
                                    </TableCell>
                                    <TableCell>{product.quantitySold}</TableCell>
                                    <TableCell className="text-right font-semibold">Rs {product.profit.toFixed(2)}</TableCell>
                                </TableRow>
                            ))}
                            {products.length === 0 && (
                                <TableRow><TableCell colSpan={3} className="py-8 text-center text-muted-foreground">No completed sales yet.</TableCell></TableRow>
                            )}
                        </TableBody>
                    </Table>
                </div>
            </section>
            <div className="space-y-3 xl:hidden">
                {items.map((item) => (
                    <article key={item.id} className="space-y-3 rounded-xl border bg-card p-4">
                        <div className="flex min-w-0 items-start justify-between gap-3">
                            <div className="min-w-0">
                                <p className="break-words font-semibold">{item.product.name}</p>
                                <p className="break-all text-xs text-muted-foreground">{item.order.orderNumber}</p>
                            </div>
                            <p className="shrink-0 font-semibold">Rs {item.profitAmount.toFixed(2)}</p>
                        </div>
                        <p className="text-xs text-muted-foreground">
                            {item.order.orderDate ? new Date(item.order.orderDate).toLocaleDateString() : "-"}
                        </p>
                        <div className="grid grid-cols-2 gap-3 border-t pt-3 text-sm">
                            <div><p className="text-xs text-muted-foreground">Quantity</p><p>{item.quantity}</p></div>
                            <div><p className="text-xs text-muted-foreground">Buy price</p><p>Rs {item.purchasePrice.toFixed(2)}</p></div>
                            <div><p className="text-xs text-muted-foreground">Selling price</p><p>Rs {item.unitPrice.toFixed(2)}</p></div>
                        </div>
                    </article>
                ))}
                {items.length === 0 && <p className="rounded-xl border p-6 text-center text-sm text-muted-foreground">No completed order items yet.</p>}
            </div>
            <div className="hidden overflow-x-auto rounded-lg border bg-card xl:block">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Product / Order</TableHead>
                            <TableHead>Date</TableHead>
                            <TableHead>Quantity</TableHead>
                            <TableHead>Buy Price</TableHead>
                            <TableHead>Selling Price</TableHead>
                            <TableHead>Profit</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {items.map((item) => (
                            <TableRow key={item.id}>
                                <TableCell>
                                    <div className="font-medium">{item.product.name}</div>
                                    <div className="text-xs text-muted-foreground">{item.order.orderNumber}</div>
                                </TableCell>
                                <TableCell className="whitespace-nowrap">
                                    {item.order.orderDate ? new Date(item.order.orderDate).toLocaleDateString() : "-"}
                                </TableCell>
                                <TableCell>{item.quantity}</TableCell>
                                <TableCell>Rs {item.purchasePrice.toFixed(2)}</TableCell>
                                <TableCell>Rs {item.unitPrice.toFixed(2)}</TableCell>
                                <TableCell className="font-semibold">
                                    Rs {item.profitAmount.toFixed(2)}
                                </TableCell>
                            </TableRow>
                        ))}
                        {items.length === 0 && (
                            <TableRow>
                                <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                                    No completed order items yet.
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>
        </div>
    );
}
