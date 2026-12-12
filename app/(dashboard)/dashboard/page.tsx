import { auth } from "@/lib/auth";
import { StatsCards } from "@/components/dashboard/StatsCards";
import { RevenueChart } from "@/components/dashboard/RevenueChart";
import { SalesOverview } from "@/components/dashboard/SalesOverview";
import { RecentOrders } from "@/components/dashboard/RecentOrders";
import { LowStockAlert } from "@/components/dashboard/LowStockAlert";
import { getDashboardStats } from "@/actions/dashboard";
import { getDailyReport } from "@/actions/dashboard";
import { DailyMetrics } from "@/components/dashboard/DailyMetrics";
import { TopSellingProducts } from "@/components/dashboard/TopSellingProducts";
import { getTopSellingProducts } from "@/actions/dashboard";

export default async function DashboardPage() {
    const [session, stats, dailyReport, topSellingProducts] = await Promise.all([
        auth(),
        getDashboardStats(),
        getDailyReport(),
        getTopSellingProducts("10days", 5),
    ]);

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
                <p className="text-gray-500 dark:text-gray-400">
                    Welcome back, {session?.user?.name}!
                </p>
            </div>

            <StatsCards stats={stats} />
            <DailyMetrics report={dailyReport} />

            <TopSellingProducts products={topSellingProducts} />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <RevenueChart data={stats.monthlyRevenue} />
                <SalesOverview data={stats.salesOverview} />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <RecentOrders orders={stats.recentOrders} />
                <LowStockAlert products={stats.lowStockItems} />
            </div>
        </div>
    );
}
