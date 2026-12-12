export interface PageResult<T> {
    items: T[];
    totalCount: number;
    page: number;
    pageCount: number;
    pageSize: number;
}

export async function paginateQuery<T>({
    page,
    pageSize,
    count,
    fetchPage,
}: {
    page: number;
    pageSize: number;
    count: () => Promise<number>;
    fetchPage: (skip: number) => Promise<T[]>;
}): Promise<PageResult<T>> {
    const requestedPage = Number.isInteger(page) && page > 0 ? page : 1;
    const [totalCount, firstPageItems] = await Promise.all([
        count(),
        fetchPage((requestedPage - 1) * pageSize),
    ]);

    const pageCount = Math.max(1, Math.ceil(totalCount / pageSize));
    const currentPage = Math.min(requestedPage, pageCount);
    const items = currentPage === requestedPage
        ? firstPageItems
        : await fetchPage((currentPage - 1) * pageSize);

    return {
        items,
        totalCount,
        page: currentPage,
        pageCount,
        pageSize,
    };
}
