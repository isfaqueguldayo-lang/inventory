import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
    Package,
    Boxes,
    Users,
    ShoppingCart,
    ChartNoAxesCombined,
    AlertTriangle,
    ArrowUpRight,
    HandCoins,
} from "lucide-react";

interface StatsCardsProps {
    stats: {
        totalProducts: number;
        totalCategories: number;
        totalCustomers: number;
        totalOrders: number;
        revenue: number;
        outstanding: number;
        totalProfit: number;
        qarzOutstanding: number;
        lowStockCount: number;
        lowStockItems: unknown[];
    };
}

export function StatsCards({ stats }: StatsCardsProps) {
    const cards = [
        {
            title: "Total Products",
            value: stats?.totalProducts || 0,
            icon: Package,
            color: "bg-blue-500",
            href: "/dashboard/products",
        },
        {
            title: "Total Categories",
            value: stats?.totalCategories || 0,
            icon: Boxes,
            color: "bg-green-500",
            href: "/dashboard/categories",
        },
        {
            title: "Total Customers",
            value: stats?.totalCustomers || 0,
            icon: Users,
            color: "bg-purple-500",
            href: "/dashboard/customers",
        },
        {
            title: "Total Orders",
            value: stats?.totalOrders || 0,
            icon: ShoppingCart,
            color: "bg-orange-500",
            href: "/dashboard/orders",
        },
        {
            title: "Revenue",
            value: `Rs ${stats?.revenue?.toFixed(2) || "0.00"}`,
            icon: ChartNoAxesCombined,
            color: "bg-emerald-500",
            href: "/dashboard/reports",
        },
        {
            title: "Amount to Collect",
            value: `Rs ${stats?.outstanding?.toFixed(2) || "0.00"}`,
            icon: HandCoins,
            color: "bg-amber-500",
            href: "/dashboard/outstanding",
        },
        {
            title: "Total Profit",
            value: `Rs ${stats?.totalProfit?.toFixed(2) || "0.00"}`,
            icon: ChartNoAxesCombined,
            color: "bg-teal-500",
            href: "/dashboard/profit",
        },
        {
            title: "Qarz Outstanding",
            value: `Rs ${stats?.qarzOutstanding?.toFixed(2) || "0.00"}`,
            icon: HandCoins,
            color: "bg-rose-500",
            href: "/dashboard/qarz",
        },
        {
            title: "Low Stock Items",
            value: stats?.lowStockCount || 0,
            icon: AlertTriangle,
            color: "bg-red-500",
            href: "/dashboard/products?filter=low-stock",
        },
    ];

    return (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
            {cards.map((card) => (
                <Link
                    key={card.title}
                    href={card.href}
                    className="group block rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                    <Card className="h-full transition-all duration-150 group-hover:border-blue-500/50 group-hover:shadow-md group-active:scale-[0.99]">
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 p-4 pb-2">
                            <CardTitle className="text-xs sm:text-sm font-medium">
                                {card.title}
                            </CardTitle>
                            <div className={`p-1.5 sm:p-2 rounded-full ${card.color} bg-opacity-10 shrink-0`}>
                                <card.icon className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${card.color.replace("bg-", "text-")}`} />
                            </div>
                        </CardHeader>
                        <CardContent className="p-4 pt-0 flex items-end justify-between gap-2">
                            <div className="text-xl sm:text-2xl font-bold truncate">{card.value}</div>
                            <ArrowUpRight className="h-4 w-4 text-gray-400 opacity-70 group-hover:opacity-100 group-hover:text-blue-600 transition-opacity shrink-0" />
                        </CardContent>
                    </Card>
                </Link>
            ))}
        </div>
    );
}