"use server";

import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import * as XLSX from "xlsx";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

type ReportPeriod = "daily" | "weekly" | "monthly";
type ReportType = "sales" | "inventory" | "revenue";

function getPeriodStart(period: ReportPeriod) {
    const start = new Date();
    if (period === "daily") start.setDate(start.getDate() - 1);
    if (period === "weekly") start.setDate(start.getDate() - 7);
    if (period === "monthly") start.setMonth(start.getMonth() - 1);
    return start;
}

type SalesReportData = Awaited<ReturnType<typeof generateSalesReport>>;
type InventoryReportData = Awaited<ReturnType<typeof generateInventoryReport>>;
type RevenueReportData = Awaited<ReturnType<typeof generateRevenueReport>>;
type ReportData = SalesReportData | InventoryReportData | RevenueReportData;

function isSalesReport(data: ReportData): data is SalesReportData {
    return "orders" in data;
}

function isInventoryReport(data: ReportData): data is InventoryReportData {
    return "products" in data;
}

function isRevenueReport(data: ReportData): data is RevenueReportData {
    return "periodData" in data;
}

export async function generateSalesReport(period: "daily" | "weekly" | "monthly") {
    try {
        const { shopId } = await requirePermission("reports.view");

        const orders = await prisma.order.findMany({
            where: {
                shopId,
                orderDate: {
                    gte: getPeriodStart(period),
                },
                status: "completed",
            },
            select: {
                id: true,
                orderNumber: true,
                orderDate: true,
                totalAmount: true,
                status: true,
                customer: { select: { name: true } },
            },
            orderBy: {
                orderDate: "desc",
            },
        });

        const serializedOrders = orders.map((order) => ({
            ...order,
            totalAmount: Number(order.totalAmount),
        }));

        const totalRevenue = serializedOrders.reduce((sum, order) => sum + order.totalAmount, 0);
        const averageOrderValue = serializedOrders.length > 0 ? totalRevenue / serializedOrders.length : 0;

        return {
            orders: serializedOrders,
            totalOrders: serializedOrders.length,
            totalRevenue,
            averageOrderValue,
        };
    } catch (error) {
        console.error("Error generating sales report:", error);
        throw new Error("Failed to generate sales report");
    }
}

export async function generateInventoryReport() {
    try {
        const { shopId } = await requirePermission("reports.view");

        const products = await prisma.product.findMany({
            where: { shopId },
            select: {
                id: true,
                name: true,
                sku: true,
                stockQuantity: true,
                minimumStock: true,
                purchasePrice: true,
                sellingPrice: true,
                category: { select: { name: true } },
            },
            orderBy: {
                name: "asc",
            },
        });

        const serializedProducts = products.map((p) => ({
            ...p,
            purchasePrice: Number(p.purchasePrice),
            sellingPrice: Number(p.sellingPrice),
            stockQuantity: Number(p.stockQuantity ?? 0),
            minimumStock: Number(p.minimumStock ?? 0),
        }));

        const lowStockItems = serializedProducts.filter(
            (p) => (p.stockQuantity ?? 0) <= (p.minimumStock ?? 0)
        );

        const totalValue = serializedProducts.reduce(
            (sum, p) => sum + (p.stockQuantity ?? 0) * p.purchasePrice,
            0
        );

        return {
            products: serializedProducts,
            totalProducts: serializedProducts.length,
            lowStockItems: lowStockItems.length,
            totalValue,
        };
    } catch (error) {
        console.error("Error generating inventory report:", error);
        throw new Error("Failed to generate inventory report");
    }
}

export async function generateRevenueReport(period: "daily" | "weekly" | "monthly") {
    try {
        const { shopId } = await requirePermission("reports.view");

        const orders = await prisma.order.findMany({
            where: {
                shopId,
                status: "completed",
                orderDate: { gte: getPeriodStart(period) },
            },
            select: {
                orderDate: true,
                totalAmount: true,
                taxAmount: true,
            },
        });

        const serializedOrders = orders.map((order) => ({
            ...order,
            totalAmount: Number(order.totalAmount),
            taxAmount: Number(order.taxAmount ?? 0),
        }));

        const totalRevenue = serializedOrders.reduce((sum, order) => sum + order.totalAmount, 0);
        const totalTax = serializedOrders.reduce((sum, order) => sum + order.taxAmount, 0);
        const netRevenue = totalRevenue - totalTax;

        // Group by period
        const groups: Record<string, {
            period: string;
            orders: number;
            revenue: number;
            tax: number;
            netRevenue: number;
        }> = {};

        serializedOrders.forEach((order) => {
            let key: string;
            const date = new Date(order.orderDate ?? Date.now());

            switch (period) {
                case "daily":
                    key = date.toISOString().split("T")[0];
                    break;
                case "weekly":
                    const weekNumber = Math.ceil((date.getDate() + 1) / 7);
                    key = `${date.getFullYear()}-W${String(weekNumber).padStart(2, "0")}`;
                    break;
                case "monthly":
                    key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
                    break;
                default:
                    key = date.toISOString().split("T")[0];
            }

            if (!groups[key]) {
                groups[key] = {
                    period: key,
                    orders: 0,
                    revenue: 0,
                    tax: 0,
                    netRevenue: 0,
                };
            }

            groups[key].orders += 1;
            groups[key].revenue += order.totalAmount;
            groups[key].tax += order.taxAmount;
            groups[key].netRevenue += order.totalAmount - order.taxAmount;
        });

        const periodData = Object.values(groups).sort((a, b) => a.period.localeCompare(b.period));

        const growthRate = periodData.length > 1
            && periodData[0].revenue !== 0
            ? ((periodData[periodData.length - 1].revenue - periodData[0].revenue) / periodData[0].revenue * 100).toFixed(2) + "%"
            : "0%";

        return {
            totalRevenue,
            totalTax,
            netRevenue,
            growthRate,
            periodData,
        };
    } catch (error) {
        console.error("Error generating revenue report:", error);
        throw new Error("Failed to generate revenue report");
    }
}

export async function exportToPDF(data: ReportData, reportType: ReportType) {
    try {
        await requirePermission("reports.view");
        const doc = new jsPDF();
        const currentDate = new Date().toLocaleDateString();

        // Add title
        doc.setFontSize(20);
        doc.text(`${reportType.charAt(0).toUpperCase() + reportType.slice(1)} Report`, 14, 20);
        doc.setFontSize(12);
        doc.text(`Generated: ${currentDate}`, 14, 30);

        // Add content based on report type
        const yPos = 40;
        if (reportType === "sales" && isSalesReport(data)) {
            const tableData = data.orders.map((order) => [
                order.orderNumber,
                order.orderDate?.toLocaleDateString() ?? "-",
                order.customer?.name || "Guest",
                `Rs ${order.totalAmount.toFixed(2)}`,
                order.status ?? "Unknown",
            ]);

            autoTable(doc, {
                head: [["Order #", "Date", "Customer", "Total", "Status"]],
                body: tableData,
                startY: yPos,
            });
        } else if (reportType === "inventory" && isInventoryReport(data)) {
            const tableData = data.products.map((product) => [
                product.name,
                product.sku,
                product.category?.name || "-",
                String(product.stockQuantity ?? 0),
                String(product.minimumStock ?? 0),
                (product.stockQuantity ?? 0) <= (product.minimumStock ?? 0) ? "Low Stock" : "In Stock",
            ]);

            autoTable(doc, {
                head: [["Product", "SKU", "Category", "Stock", "Min Stock", "Status"]],
                body: tableData,
                startY: yPos,
            });
        } else if (reportType === "revenue" && isRevenueReport(data)) {
            const tableData = data.periodData.map((item) => [
                item.period,
                String(item.orders),
                `Rs ${item.revenue.toFixed(2)}`,
                `Rs ${item.tax.toFixed(2)}`,
                `Rs ${item.netRevenue.toFixed(2)}`,
            ]);

            autoTable(doc, {
                head: [["Period", "Orders", "Revenue", "Tax", "Net Revenue"]],
                body: tableData,
                startY: yPos,
            });
        }

        // Server actions can't trigger a browser download directly, so we
        // return the PDF bytes as base64 and let the client turn it into a
        // Blob download (see reports/page.tsx handleExport).
        const base64 = doc.output("datauristring").split(",")[1];
        return {
            base64,
            filename: `${reportType}-report-${new Date().toISOString().split("T")[0]}.pdf`,
        };
    } catch (error) {
        console.error("Error exporting to PDF:", error);
        throw new Error("Failed to export to PDF");
    }
}

export async function exportToExcel(data: ReportData, reportType: ReportType) {
    try {
        await requirePermission("reports.view");
        let worksheetData: Array<Record<string, string | number>> = [];

        if (reportType === "sales" && isSalesReport(data)) {
            worksheetData = data.orders.map((order) => ({
                "Order #": order.orderNumber,
                Date: order.orderDate?.toLocaleDateString() ?? "-",
                Customer: order.customer?.name || "Guest",
                Total: `Rs ${order.totalAmount.toFixed(2)}`,
                Status: order.status ?? "Unknown",
            }));
        } else if (reportType === "inventory" && isInventoryReport(data)) {
            worksheetData = data.products.map((product) => ({
                Product: product.name,
                SKU: product.sku,
                Category: product.category?.name || "-",
                Stock: product.stockQuantity ?? 0,
                "Min Stock": product.minimumStock ?? 0,
                Status: (product.stockQuantity ?? 0) <= (product.minimumStock ?? 0) ? "Low Stock" : "In Stock",
                "Purchase Price": `Rs ${product.purchasePrice.toFixed(2)}`,
                "Selling Price": `Rs ${product.sellingPrice.toFixed(2)}`,
            }));
        } else if (reportType === "revenue" && isRevenueReport(data)) {
            worksheetData = data.periodData.map((item) => ({
                Period: item.period,
                Orders: item.orders,
                Revenue: `Rs ${item.revenue.toFixed(2)}`,
                Tax: `Rs ${item.tax.toFixed(2)}`,
                "Net Revenue": `Rs ${item.netRevenue.toFixed(2)}`,
            }));
        }

        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.json_to_sheet(worksheetData);
        XLSX.utils.book_append_sheet(wb, ws, "Report");

        // Same reasoning as exportToPDF: generate the bytes on the server
        // and hand them back to the client as base64 for download.
        const buffer = XLSX.write(wb, { type: "base64", bookType: "xlsx" });
        const currentDate = new Date().toISOString().split("T")[0];

        return {
            base64: buffer,
            filename: `${reportType}-report-${currentDate}.xlsx`,
        };
    } catch (error) {
        console.error("Error exporting to Excel:", error);
        throw new Error("Failed to export to Excel");
    }
}