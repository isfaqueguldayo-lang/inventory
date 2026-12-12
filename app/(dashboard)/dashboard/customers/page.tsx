import { getCustomersPage } from "@/actions/customers";
import { CustomersPageClient } from "@/components/customers/CustomersPageClient";
import { requireRole } from "@/lib/rbac";
import { getEffectivePermissions } from "@/lib/permissions";

type SearchParams = {
    page?: string | string[];
    q?: string | string[];
};

function firstParam(value: string | string[] | undefined) {
    return Array.isArray(value) ? value[0] : value;
}

export default async function CustomersPage({
    searchParams,
}: {
    searchParams: Promise<SearchParams>;
}) {
    const params = await searchParams;
    const parsedPage = Number(firstParam(params.page));
    const page = Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
    const search = firstParam(params.q)?.trim().slice(0, 100) ?? "";
    const [result, user] = await Promise.all([
        getCustomersPage({ page, search }),
        requireRole(),
    ]);
    const permissions = getEffectivePermissions(user.role, user.permissions);

    return (
        <CustomersPageClient
            customers={result.items}
            page={result.page}
            pageCount={result.pageCount}
            totalCount={result.totalCount}
            search={search}
            canManageCustomers={permissions.includes("customers.manage")}
            canDeleteCustomers={permissions.includes("customers.delete")}
            canReceivePayments={permissions.includes("payments.receive")}
        />
    );
}
