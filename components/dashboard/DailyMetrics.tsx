import Link from "next/link";
import { ArrowUpRight, ChartNoAxesCombined, HandCoins, Wallet } from "lucide-react";

type DailySummary = {
    date: string;
    todayCash: number;
    newUdhaar: number;
    todayProfit: number;
};

export function DailyMetrics({ report }: { report: DailySummary }) {
    const cards = [
        { title: "Payments Received Today", value: report.todayCash, icon: Wallet, href: "/dashboard/daily-report#payments", color: "text-emerald-500" },
        { title: "New Udhaar Today", value: report.newUdhaar, icon: HandCoins, href: "/dashboard/daily-report#udhaar", color: "text-amber-500" },
        { title: "Profit Today", value: report.todayProfit, icon: ChartNoAxesCombined, href: "/dashboard/daily-report#profit", color: "text-teal-500" },
    ];

    return (
        <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-semibold">Today at a glance</h2>
                <Link href="/dashboard/daily-report" className="text-sm text-primary hover:underline">Full daily report</Link>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
                {cards.map(({ title, value, icon: Icon, href, color }) => (
                    <Link key={title} href={href} className="group rounded-xl border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-muted/30">
                        <div className="flex items-center justify-between gap-3">
                            <span className="text-sm text-muted-foreground">{title}</span>
                            <Icon className={`h-4 w-4 ${color}`} />
                        </div>
                        <div className="mt-2 flex items-center justify-between">
                            <span className="text-2xl font-bold">Rs {value.toFixed(2)}</span>
                            <ArrowUpRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                        </div>
                    </Link>
                ))}
            </div>
        </section>
    );
}
