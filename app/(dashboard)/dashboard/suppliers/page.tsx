import { getSuppliersPage } from "@/actions/suppliers";
import { SuppliersPageClient } from "@/components/suppliers/SuppliersPageClient";

type SearchParams = {
    page?: string | string[];
    q?: string | string[];
};

function firstParam(value: string | string[] | undefined) {
    return Array.isArray(value) ? value[0] : value;
}

export default async function SuppliersPage({
    searchParams,
}: {
    searchParams: Promise<SearchParams>;
}) {
    const params = await searchParams;
    const parsedPage = Number(firstParam(params.page));
    const page = Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
    const search = firstParam(params.q)?.trim().slice(0, 100) ?? "";
    const result = await getSuppliersPage({ page, search });

    return (
        <SuppliersPageClient
            suppliers={result.items}
            page={result.page}
            pageCount={result.pageCount}
            totalCount={result.totalCount}
            search={search}
        />
    );
}
