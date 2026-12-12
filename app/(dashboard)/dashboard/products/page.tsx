import { getProductsPage } from "@/actions/products";
import { ProductsPageClient } from "@/components/products/ProductsPageClient";
import { requireRole } from "@/lib/rbac";
import { getEffectivePermissions } from "@/lib/permissions";

type ProductsSearchParams = {
    page?: string | string[];
    q?: string | string[];
    filter?: string | string[];
};

function firstParam(value: string | string[] | undefined) {
    return Array.isArray(value) ? value[0] : value;
}

export default async function ProductsPage({
    searchParams,
}: {
    searchParams: Promise<ProductsSearchParams>;
}) {
    const params = await searchParams;
    const parsedPage = Number(firstParam(params.page));
    const page = Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
    const search = firstParam(params.q)?.trim().slice(0, 100) ?? "";
    const lowStockOnly = firstParam(params.filter) === "low-stock";

    const [result, user] = await Promise.all([
        getProductsPage({ page, search, lowStockOnly }),
        requireRole(),
    ]);
    const permissions = getEffectivePermissions(user.role, user.permissions);

    return (
        <ProductsPageClient
            products={result.products}
            page={result.page}
            pageCount={result.pageCount}
            totalCount={result.totalCount}
            search={search}
            lowStockOnly={lowStockOnly}
            canManageProducts={permissions.includes("products.manage")}
            canDeleteProducts={permissions.includes("products.delete")}
        />
    );
}
