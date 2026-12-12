"use client";

import { useRef, useState } from "react";
import {
    Cell,
    Legend,
    Pie,
    PieChart,
    ResponsiveContainer,
    Tooltip,
} from "recharts";
import { getSalesOverview } from "@/actions/dashboard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { toast } from "@/components/ui/use-toast";

type SalesOverviewRange = "10days" | "1month" | "3months" | "all";
type SalesOverviewItem = { name: string; sales: number };

const RANGES: { value: SalesOverviewRange; label: string }[] = [
    { value: "10days", label: "Last 10 Days" },
    { value: "1month", label: "Last 1 Month" },
    { value: "3months", label: "Last 3 Months" },
    { value: "all", label: "All Time" },
];

const COLORS = [
    "#8b5cf6",
    "#06b6d4",
    "#f59e0b",
    "#10b981",
    "#f43f5e",
    "#6366f1",
    "#84cc16",
    "#ec4899",
    "#14b8a6",
    "#f97316",
];

interface SalesOverviewProps {
    data: SalesOverviewItem[];
}

export function SalesOverview({ data: initialData }: SalesOverviewProps) {
    const [range, setRange] = useState<SalesOverviewRange>("10days");
    const [data, setData] = useState(initialData);
    const [loading, setLoading] = useState(false);
    const requestId = useRef(0);
    const totalSales = data.reduce((sum, item) => sum + item.sales, 0);

    const handleRangeChange = (nextRange: SalesOverviewRange) => {
        const previousRange = range;
        const currentRequestId = ++requestId.current;
        setRange(nextRange);
        setLoading(true);

        getSalesOverview(nextRange)
            .then((nextData) => {
                if (requestId.current === currentRequestId) setData(nextData);
            })
            .catch((error: unknown) => {
                console.error("Failed to update sales overview:", error);
                if (requestId.current === currentRequestId) {
                    setRange(previousRange);
                    toast({
                        title: "Unable to update chart",
                        description: "Sales overview data could not be loaded.",
                        variant: "destructive",
                    });
                }
            })
            .finally(() => {
                if (requestId.current === currentRequestId) setLoading(false);
            });
    };

    return (
        <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-3">
                <CardTitle className="text-lg sm:text-xl">Sales Overview</CardTitle>
                <Select
                    value={range}
                    onValueChange={(value) => {
                        const selectedRange = RANGES.find((option) => option.value === value);
                        if (selectedRange) handleRangeChange(selectedRange.value);
                    }}
                >
                    <SelectTrigger aria-label="Sales overview date range" className="w-[165px]">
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
            </CardHeader>
            <CardContent>
                {data.length === 0 || totalSales === 0 ? (
                    <div className="flex h-[300px] items-center justify-center text-sm text-muted-foreground">
                        No sales data for this time range
                    </div>
                ) : (
                    <div className="relative h-[300px]" aria-busy={loading}>
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                                <Pie
                                    data={data}
                                    dataKey="sales"
                                    nameKey="name"
                                    innerRadius="58%"
                                    outerRadius="80%"
                                    paddingAngle={2}
                                    stroke="hsl(var(--card))"
                                    strokeWidth={2}
                                >
                                    {data.map((item, index) => (
                                        <Cell
                                            key={item.name}
                                            fill={COLORS[index % COLORS.length]}
                                        />
                                    ))}
                                </Pie>
                                <Tooltip
                                    formatter={(value) => [`${Number(value ?? 0)} sales`, "Sales"]}
                                    contentStyle={{
                                        backgroundColor: "hsl(var(--popover))",
                                        border: "1px solid hsl(var(--border))",
                                        borderRadius: "0.5rem",
                                        color: "hsl(var(--popover-foreground))",
                                    }}
                                    itemStyle={{ color: "hsl(var(--popover-foreground))" }}
                                />
                                <Legend
                                    verticalAlign="bottom"
                                    height={48}
                                    formatter={(value) => (
                                        <span className="text-xs text-foreground">{value}</span>
                                    )}
                                />
                            </PieChart>
                        </ResponsiveContainer>
                        <div className="pointer-events-none absolute left-1/2 top-[39%] flex -translate-x-1/2 -translate-y-1/2 flex-col items-center">
                            <span className="text-2xl font-semibold tabular-nums">{totalSales}</span>
                            <span className="text-xs text-muted-foreground">Sales</span>
                        </div>
                        {loading && (
                            <div
                                aria-live="polite"
                                className="absolute right-2 top-2 rounded bg-background/80 px-2 py-1 text-xs text-muted-foreground"
                            >
                                Updating...
                            </div>
                        )}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
