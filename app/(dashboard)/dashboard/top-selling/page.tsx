import { getTopSellingProducts, type TopSellingRange } from "@/actions/dashboard";
import { TopSellingProducts } from "@/components/dashboard/TopSellingProducts";

type SearchParams = {
    range?: string | string[];
};

export default async function TopSellingPage({
    searchParams,
}: {
    searchParams: Promise<SearchParams>;
}) {
    const params = await searchParams;
    const rawRange = Array.isArray(params.range) ? params.range[0] : params.range;
    const range: TopSellingRange = rawRange === "1month" ? "1month" : "10days";
    const products = await getTopSellingProducts(range);

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Top Selling Products</h1>
                <p className="text-sm text-muted-foreground">Products ranked by quantity sold and sales amount.</p>
            </div>
            <TopSellingProducts products={products} initialRange={range} showAll />
        </div>
    );
}
