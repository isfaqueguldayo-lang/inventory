import { getAuditLogsPage } from "@/actions/audit";
import { AuditPageClient } from "@/components/audit/AuditPageClient";

type SearchParams = {
    page?: string | string[];
    q?: string | string[];
    entityType?: string | string[];
    action?: string | string[];
};

function firstParam(value: string | string[] | undefined) {
    return Array.isArray(value) ? value[0] : value;
}

export default async function AuditPage({
    searchParams,
}: {
    searchParams: Promise<SearchParams>;
}) {
    const params = await searchParams;
    const parsedPage = Number(firstParam(params.page));
    const page = Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
    const search = firstParam(params.q)?.trim().slice(0, 100) ?? "";
    const entityType = firstParam(params.entityType) || "all";
    const action = firstParam(params.action) || "all";
    const result = await getAuditLogsPage({ page, search, entityType, action });

    return (
        <AuditPageClient
            logs={result.items}
            page={result.page}
            pageCount={result.pageCount}
            totalCount={result.totalCount}
            search={search}
            entityType={entityType}
            action={action}
        />
    );
}
