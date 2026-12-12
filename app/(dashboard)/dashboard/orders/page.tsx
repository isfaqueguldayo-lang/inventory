import { getOrdersPage } from "@/actions/orders";
import { getShopSettings } from "@/actions/shop-settings";
import { OrdersPageClient } from "@/components/orders/OrdersPageClient";
import { requireRole } from "@/lib/rbac";
import { getEffectivePermissions } from "@/lib/permissions";

type SearchParams = {
    page?: string | string[];
    q?: string | string[];
};

function firstParam(value: string | string[] | undefined) {
    return Array.isArray(value) ? value[0] : value;
}

export default async function OrdersPage({
    searchParams,
}: {
    searchParams: Promise<SearchParams>;
}) {
    const params = await searchParams;
    const parsedPage = Number(firstParam(params.page));
    const page = Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
    const search = firstParam(params.q)?.trim().slice(0, 100) ?? "";
    const [result, shopSettings, user] = await Promise.all([
        getOrdersPage({ page, search }),
        getShopSettings(),
        requireRole(),
    ]);
    const permissions = getEffectivePermissions(user.role, user.permissions);

    return (
        <OrdersPageClient
            orders={result.orders}
            page={result.page}
            pageCount={result.pageCount}
            totalCount={result.totalCount}
            search={search}
            shopSettings={{
                name: shopSettings.shopName,
                phone: shopSettings.phone,
                address: shopSettings.address,
                logoUrl: shopSettings.logoUrl,
                footer: shopSettings.footerNote,
            }}
            canCreateOrders={permissions.includes("orders.create")}
            canProgressOrders={permissions.includes("orders.progress")}
            canCancelOrders={permissions.includes("orders.cancel")}
        />
    );
}
