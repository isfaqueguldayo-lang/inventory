"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { toast } from "@/components/ui/use-toast";
import { Download } from "lucide-react";
import {
    generateSalesReport,
    generateInventoryReport,
    generateRevenueReport,
    exportToPDF,
    exportToExcel,
} from "@/actions/reports";

type ReportType = "sales" | "inventory" | "revenue";
type ReportPeriod = "daily" | "weekly" | "monthly";
type SalesReportData = Awaited<ReturnType<typeof generateSalesReport>>;
type InventoryReportData = Awaited<ReturnType<typeof generateInventoryReport>>;
type RevenueReportData = Awaited<ReturnType<typeof generateRevenueReport>>;
type ReportData = SalesReportData | InventoryReportData | RevenueReportData;
type ReportState = { key: string; data: ReportData } | { key: string; error: string };

function isSalesReport(data: ReportData): data is SalesReportData {
    return "orders" in data;
}

function isInventoryReport(data: ReportData): data is InventoryReportData {
    return "products" in data;
}

function isRevenueReport(data: ReportData): data is RevenueReportData {
    return "periodData" in data;
}

export default function ReportsPage() {
    const [reportType, setReportType] = useState<ReportType>("sales");
    const [period, setPeriod] = useState<ReportPeriod>("monthly");
    const [requestVersion, setRequestVersion] = useState(0);
    const [reportState, setReportState] = useState<ReportState | null>(null);
    const reportKey = `${reportType}:${period}:${requestVersion}`;
    const currentReportState = reportState?.key === reportKey ? reportState : null;
    const data = currentReportState && "data" in currentReportState ? currentReportState.data : null;
    const errorMessage = currentReportState && "error" in currentReportState ? currentReportState.error : null;
    const loading = currentReportState === null;

    useEffect(() => {
        let cancelled = false;
        const loadReport = async () => {
            try {
                let result: ReportData;
                switch (reportType) {
                    case "sales":
                        result = await generateSalesReport(period);
                        break;
                    case "inventory":
                        result = await generateInventoryReport();
                        break;
                    case "revenue":
                        result = await generateRevenueReport(period);
                        break;
                }
                if (!cancelled) setReportState({ key: reportKey, data: result });
            } catch (error) {
                if (!cancelled) {
                    setReportState({
                        key: reportKey,
                        error: error instanceof Error ? error.message : "Failed to generate report",
                    });
                }
            }
        };
        void loadReport();
        return () => {
            cancelled = true;
        };
    }, [period, reportKey, reportType]);

    const handleExport = async (format: "pdf" | "excel") => {
        if (!data) return;

        try {
            const result =
                format === "pdf"
                    ? await exportToPDF(data, reportType)
                    : await exportToExcel(data, reportType);

            const mimeType =
                format === "pdf"
                    ? "application/pdf"
                    : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

            const byteCharacters = atob(result.base64);
            const byteNumbers = new Array(byteCharacters.length);
            for (let i = 0; i < byteCharacters.length; i++) {
                byteNumbers[i] = byteCharacters.charCodeAt(i);
            }
            const byteArray = new Uint8Array(byteNumbers);
            const blob = new Blob([byteArray], { type: mimeType });

            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = result.filename;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            window.setTimeout(() => URL.revokeObjectURL(url), 1_000);

            toast({
                title: "Success",
                description: `Report exported as ${format.toUpperCase()}`,
            });
        } catch (error) {
            toast({
                title: "Error",
                description: error instanceof Error
                    ? error.message
                    : `Failed to export as ${format.toUpperCase()}`,
                variant: "destructive",
            });
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Reports</h1>
                    <p className="text-sm sm:text-base text-gray-500 dark:text-gray-400">
                        Generate and export reports
                    </p>
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" className="flex-1 sm:flex-initial" disabled={!data || loading} onClick={() => handleExport("pdf")}>
                        <Download className="h-4 w-4 mr-2" />
                        PDF
                    </Button>
                    <Button variant="outline" className="flex-1 sm:flex-initial" disabled={!data || loading} onClick={() => handleExport("excel")}>
                        <Download className="h-4 w-4 mr-2" />
                        Excel
                    </Button>
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                    <label className="text-sm font-medium">Report Type</label>
                    <Select
                        value={reportType}
                        onValueChange={(value) => {
                            setReportType(value as ReportType);
                            setRequestVersion((version) => version + 1);
                        }}
                    >
                        <SelectTrigger>
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="sales">Sales Report</SelectItem>
                            <SelectItem value="inventory">Inventory Report</SelectItem>
                            <SelectItem value="revenue">Revenue Report</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
                <div className="space-y-2">
                    <label className="text-sm font-medium">Period</label>
                    <Select
                        value={period}
                        disabled={reportType === "inventory"}
                        onValueChange={(value) => {
                            setPeriod(value as ReportPeriod);
                            setRequestVersion((version) => version + 1);
                        }}
                    >
                        <SelectTrigger>
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="daily">Daily</SelectItem>
                            <SelectItem value="weekly">Weekly</SelectItem>
                            <SelectItem value="monthly">Monthly</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
            </div>

            {errorMessage && (
                <Card>
                    <CardContent className="pt-6 text-red-500">
                        Could not load this report: {errorMessage}
                    </CardContent>
                </Card>
            )}

            {data && (
                <Card>
                    <CardHeader>
                        <CardTitle>{reportType.charAt(0).toUpperCase() + reportType.slice(1)} Report</CardTitle>
                        <CardDescription>
                            {new Date().toLocaleDateString()} - Generated report
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        {reportType === "sales" && isSalesReport(data) && (
                            <div className="space-y-4">
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                    <div className="border rounded-lg p-4">
                                        <p className="text-sm text-gray-500">Total Orders</p>
                                        <p className="text-2xl font-bold">{data.totalOrders || 0}</p>
                                    </div>
                                    <div className="border rounded-lg p-4">
                                        <p className="text-sm text-gray-500">Total Revenue</p>
                                        <p className="text-2xl font-bold">Rs {data.totalRevenue?.toFixed(2) || "0.00"}</p>
                                    </div>
                                    <div className="border rounded-lg p-4">
                                        <p className="text-sm text-gray-500">Average Order Value</p>
                                        <p className="text-2xl font-bold">Rs {data.averageOrderValue?.toFixed(2) || "0.00"}</p>
                                    </div>
                                </div>
                                <div className="space-y-3 xl:hidden">
                                    {data.orders.map((order) => (
                                        <article key={order.id} className="space-y-2 rounded-lg border p-4">
                                            <div className="flex items-start justify-between gap-3">
                                                <div className="min-w-0">
                                                    <p className="break-all font-semibold">{order.orderNumber}</p>
                                                    <p className="break-words text-sm text-muted-foreground">{order.customer?.name || "Guest"}</p>
                                                </div>
                                                <p className="shrink-0 font-semibold">Rs {order.totalAmount.toFixed(2)}</p>
                                            </div>
                                            <div className="flex justify-between gap-3 border-t pt-2 text-xs text-muted-foreground">
                                                <span>{order.orderDate?.toLocaleDateString() ?? "-"}</span>
                                                <span className="capitalize">{order.status ?? "Unknown"}</span>
                                            </div>
                                        </article>
                                    ))}
                                    {data.orders.length === 0 && <p className="rounded-lg border p-6 text-center text-sm text-muted-foreground">No sales in this period.</p>}
                                </div>
                                <div className="hidden overflow-x-auto xl:block">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Order #</TableHead>
                                            <TableHead>Date</TableHead>
                                            <TableHead>Customer</TableHead>
                                            <TableHead>Total</TableHead>
                                            <TableHead>Status</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {data.orders.map((order) => (
                                            <TableRow key={order.id}>
                                                <TableCell>{order.orderNumber}</TableCell>
                                                <TableCell>{order.orderDate?.toLocaleDateString() ?? "-"}</TableCell>
                                                <TableCell>{order.customer?.name || "Guest"}</TableCell>
                                                <TableCell>Rs {order.totalAmount.toFixed(2)}</TableCell>
                                                <TableCell>{order.status ?? "Unknown"}</TableCell>
                                            </TableRow>
                                        ))}
                                        {data.orders.length === 0 && <TableRow><TableCell colSpan={5} className="py-8 text-center text-muted-foreground">No sales in this period.</TableCell></TableRow>}
                                    </TableBody>
                                </Table>
                                </div>
                            </div>
                        )}

                        {reportType === "inventory" && isInventoryReport(data) && (
                            <div className="space-y-4">
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                    <div className="border rounded-lg p-4">
                                        <p className="text-sm text-gray-500">Total Products</p>
                                        <p className="text-2xl font-bold">{data.totalProducts || 0}</p>
                                    </div>
                                    <div className="border rounded-lg p-4">
                                        <p className="text-sm text-gray-500">Low Stock Items</p>
                                        <p className="text-2xl font-bold text-red-500">{data.lowStockItems || 0}</p>
                                    </div>
                                    <div className="border rounded-lg p-4">
                                        <p className="text-sm text-gray-500">Total Value</p>
                                        <p className="text-2xl font-bold">Rs {data.totalValue?.toFixed(2) || "0.00"}</p>
                                    </div>
                                </div>
                                <div className="space-y-3 xl:hidden">
                                    {data.products.map((product) => (
                                        <article key={product.id} className="space-y-2 rounded-lg border p-4">
                                            <div className="flex items-start justify-between gap-3">
                                                <div className="min-w-0">
                                                    <p className="break-words font-semibold">{product.name}</p>
                                                    <p className="break-all text-xs text-muted-foreground">{product.sku}</p>
                                                </div>
                                                <span className={`shrink-0 text-xs font-medium ${(product.stockQuantity ?? 0) <= (product.minimumStock ?? 0) ? "text-red-500" : "text-green-500"}`}>
                                                    {(product.stockQuantity ?? 0) <= (product.minimumStock ?? 0) ? "Low Stock" : "In Stock"}
                                                </span>
                                            </div>
                                            <div className="grid grid-cols-2 gap-3 border-t pt-2 text-sm">
                                                <div><p className="text-xs text-muted-foreground">Category</p><p className="break-words">{product.category?.name || "-"}</p></div>
                                                <div><p className="text-xs text-muted-foreground">Stock / minimum</p><p>{product.stockQuantity ?? 0} / {product.minimumStock ?? 0}</p></div>
                                            </div>
                                        </article>
                                    ))}
                                    {data.products.length === 0 && <p className="rounded-lg border p-6 text-center text-sm text-muted-foreground">No products found.</p>}
                                </div>
                                <div className="hidden overflow-x-auto xl:block">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Product</TableHead>
                                            <TableHead>SKU</TableHead>
                                            <TableHead>Category</TableHead>
                                            <TableHead>Stock</TableHead>
                                            <TableHead>Min Stock</TableHead>
                                            <TableHead>Status</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {data.products.map((product) => (
                                            <TableRow key={product.id}>
                                                <TableCell>{product.name}</TableCell>
                                                <TableCell>{product.sku}</TableCell>
                                                <TableCell>{product.category?.name || "-"}</TableCell>
                                                <TableCell>{product.stockQuantity ?? 0}</TableCell>
                                                <TableCell>{product.minimumStock ?? 0}</TableCell>
                                                <TableCell>
                                                    {(product.stockQuantity ?? 0) <= (product.minimumStock ?? 0) ? (
                                                        <span className="text-red-500 font-medium">Low Stock</span>
                                                    ) : (
                                                        <span className="text-green-500">In Stock</span>
                                                    )}
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                        {data.products.length === 0 && <TableRow><TableCell colSpan={6} className="py-8 text-center text-muted-foreground">No products found.</TableCell></TableRow>}
                                    </TableBody>
                                </Table>
                                </div>
                            </div>
                        )}

                        {reportType === "revenue" && isRevenueReport(data) && (
                            <div className="space-y-4">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="border rounded-lg p-4">
                                        <p className="text-sm text-gray-500">Total Revenue</p>
                                        <p className="text-2xl font-bold">Rs {data.totalRevenue?.toFixed(2) || "0.00"}</p>
                                    </div>
                                    <div className="border rounded-lg p-4">
                                        <p className="text-sm text-gray-500">Revenue Growth</p>
                                        <p className="text-2xl font-bold">
                                            {data.growthRate || "0%"}
                                        </p>
                                    </div>
                                </div>
                                <div className="space-y-3 xl:hidden">
                                    {data.periodData.map((item) => (
                                        <article key={item.period} className="space-y-2 rounded-lg border p-4">
                                            <div className="flex items-center justify-between gap-3">
                                                <p className="font-semibold">{item.period}</p>
                                                <p className="text-sm text-muted-foreground">{item.orders} orders</p>
                                            </div>
                                            <div className="grid grid-cols-2 gap-3 border-t pt-2 text-sm">
                                                <div><p className="text-xs text-muted-foreground">Revenue</p><p>Rs {item.revenue.toFixed(2)}</p></div>
                                                <div><p className="text-xs text-muted-foreground">Tax</p><p>Rs {item.tax.toFixed(2)}</p></div>
                                                <div className="col-span-2"><p className="text-xs text-muted-foreground">Net revenue</p><p className="font-semibold">Rs {item.netRevenue.toFixed(2)}</p></div>
                                            </div>
                                        </article>
                                    ))}
                                    {data.periodData.length === 0 && <p className="rounded-lg border p-6 text-center text-sm text-muted-foreground">No revenue in this period.</p>}
                                </div>
                                <div className="hidden overflow-x-auto xl:block">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Period</TableHead>
                                            <TableHead>Orders</TableHead>
                                            <TableHead>Revenue</TableHead>
                                            <TableHead>Tax</TableHead>
                                            <TableHead>Net Revenue</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {data.periodData.map((item) => (
                                            <TableRow key={item.period}>
                                                <TableCell>{item.period}</TableCell>
                                                <TableCell>{item.orders}</TableCell>
                                                <TableCell>Rs {item.revenue?.toFixed(2) || "0.00"}</TableCell>
                                                <TableCell>Rs {item.tax?.toFixed(2) || "0.00"}</TableCell>
                                                <TableCell>Rs {item.netRevenue?.toFixed(2) || "0.00"}</TableCell>
                                            </TableRow>
                                        ))}
                                        {data.periodData.length === 0 && <TableRow><TableCell colSpan={5} className="py-8 text-center text-muted-foreground">No revenue in this period.</TableCell></TableRow>}
                                    </TableBody>
                                </Table>
                                </div>
                            </div>
                        )}
                    </CardContent>
                </Card>
            )}
        </div>
    );
}