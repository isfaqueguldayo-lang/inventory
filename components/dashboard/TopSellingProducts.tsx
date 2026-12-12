"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { getTopSellingProducts, type TopSellingRange } from "@/actions/dashboard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { toast } from "@/components/ui/use-toast";

type ProductSales = {
    productId: string;
    productName: string;
    quantitySold: number;
    salesAmount: number;
};

const RANGES: { value: TopSellingRange; label: string }[] = [
    { value: "10days", label: "Last 10 Days" },
    { value: "1month", label: "Last 1 Month" },
];

export function TopSellingProducts({
    products: initialProducts,
    initialRange = "10days",
    showAll = false,
}: {
    products: ProductSales[];
    initialRange?: TopSellingRange;
    showAll?: boolean;
}) {
    const [products, setProducts] = useState(initialProducts);
    const [range, setRange] = useState<TopSellingRange>(initialRange);
    const [loading, setLoading] = useState(false);
    const requestId = useRef(0);

    const handleRangeChange = (nextRange: TopSellingRange) => {
        const previousRange = range;
        const currentRequestId = ++requestId.current;
        setRange(nextRange);
        setLoading(true);
        getTopSellingProducts(nextRange, showAll ? undefined : 5)
            .then((result) => {
                if (requestId.current === currentRequestId) setProducts(result);
            })
            .catch((error: unknown) => {
                console.error("Failed to update top-selling products:", error);
                if (requestId.current === currentRequestId) {
                    setRange(previousRange);
                    toast({
                        title: "Unable to update top-selling products",
                        description: "Sales data could not be loaded.",
                        variant: "destructive",
                    });
                }
            })
            .finally(() => {
                if (requestId.current === currentRequestId) setLoading(false);
            });
    };

    return (
        <Card aria-busy={loading}>
            <CardHeader className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
                <CardTitle className="text-lg sm:text-xl">Top Selling Products</CardTitle>
                <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
                    {!showAll && (
                        <Link
                            href={`/dashboard/top-selling?range=${range}`}
                            className="text-sm text-blue-600 hover:underline sm:whitespace-nowrap"
                        >
                            View full list
                        </Link>
                    )}
                    <Select
                        value={range}
                        onValueChange={(value) => {
                            const selectedRange = RANGES.find((option) => option.value === value);
                            if (selectedRange) handleRangeChange(selectedRange.value);
                        }}
                    >
                        <SelectTrigger aria-label="Top selling products date range" className="w-full sm:w-[165px]">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {RANGES.map((option) => (
                                <SelectItem key={option.value} value={option.value}>
                                    {option.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
            </CardHeader>
            <CardContent>
                <div className="space-y-3 sm:hidden">
                    {products.map((product) => (
                        <div key={product.productId} className="flex items-start justify-between gap-3 rounded-lg border p-3">
                            <p className="min-w-0 break-words text-sm font-medium">{product.productName}</p>
                            <div className="shrink-0 text-right">
                                <p className="text-xs text-muted-foreground">{product.quantitySold} sold</p>
                                <p className="text-sm font-semibold tabular-nums">Rs {product.salesAmount.toFixed(2)}</p>
                            </div>
                        </div>
                    ))}
                    {products.length === 0 && (
                        <p className="rounded-lg border p-6 text-center text-sm text-muted-foreground">
                            No completed sales in this time range.
                        </p>
                    )}
                </div>
                <div className="hidden overflow-x-auto sm:block">
                    <table className="w-full text-sm">
                        <thead className="border-b text-left text-muted-foreground">
                            <tr>
                                <th className="pb-3 pr-4 font-medium">Product</th>
                                <th className="pb-3 px-4 text-right font-medium">Quantity sold</th>
                                <th className="pb-3 pl-4 text-right font-medium">Sales amount</th>
                            </tr>
                        </thead>
                        <tbody>
                            {products.map((product) => (
                                <tr key={product.productId} className="border-b last:border-0">
                                    <td className="py-3 pr-4 font-medium">{product.productName}</td>
                                    <td className="px-4 py-3 text-right tabular-nums">{product.quantitySold}</td>
                                    <td className="py-3 pl-4 text-right font-semibold tabular-nums">
                                        Rs {product.salesAmount.toFixed(2)}
                                    </td>
                                </tr>
                            ))}
                            {products.length === 0 && (
                                <tr>
                                    <td colSpan={3} className="p-6 text-center text-muted-foreground">
                                        No completed sales in this time range.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </CardContent>
        </Card>
    );
}
