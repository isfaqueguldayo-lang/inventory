import { getWarehousesPage } from "@/actions/warehouses";
import { WarehousesPageClient } from "@/components/warehouses/WarehousesPageClient";
import { requireRole } from "@/lib/rbac";
import { getEffectivePermissions } from "@/lib/permissions";

type SearchParams = {
    page?: string | string[];
    q?: string | string[];
};

function firstParam(value: string | string[] | undefined) {
    return Array.isArray(value) ? value[0] : value;
}

export default async function WarehousesPage({
    searchParams,
}: {
    searchParams: Promise<SearchParams>;
}) {
    const params = await searchParams;
    const parsedPage = Number(firstParam(params.page));
    const page = Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
    const search = firstParam(params.q)?.trim().slice(0, 100) ?? "";
    const [result, user] = await Promise.all([
        getWarehousesPage({ page, search }),
        requireRole(),
    ]);
    const canManageWarehouses = getEffectivePermissions(user.role, user.permissions).includes("warehouses.manage");

    return (
        <WarehousesPageClient
            warehouses={result.items}
            page={result.page}
            pageCount={result.pageCount}
            totalCount={result.totalCount}
            search={search}
            canManageWarehouses={canManageWarehouses}
        />
    );
}
