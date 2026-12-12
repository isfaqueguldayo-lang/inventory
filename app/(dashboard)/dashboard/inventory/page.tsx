import {
    getInventoryTransactionsPage,
} from "@/actions/inventory";
import { InventoryPageClient } from "@/components/inventory/InventoryPageClient";
import { requireRole } from "@/lib/rbac";
import { getEffectivePermissions } from "@/lib/permissions";

type SearchParams = {
    page?: string | string[];
    q?: string | string[];
};

function firstParam(value: string | string[] | undefined) {
    return Array.isArray(value) ? value[0] : value;
}

export default async function InventoryPage({
    searchParams,
}: {
    searchParams: Promise<SearchParams>;
}) {
    const params = await searchParams;
    const parsedPage = Number(firstParam(params.page));
    const page = Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
    const search = firstParam(params.q)?.trim().slice(0, 100) ?? "";
    const [result, user] = await Promise.all([
        getInventoryTransactionsPage({ page, search }),
        requireRole(),
    ]);
    const canAdjustStock = getEffectivePermissions(user.role, user.permissions).includes("inventory.adjust");

    return (
        <InventoryPageClient
            transactions={result.items}
            canAdjustStock={canAdjustStock}
            page={result.page}
            pageCount={result.pageCount}
            totalCount={result.totalCount}
            search={search}
        />
    );
}
