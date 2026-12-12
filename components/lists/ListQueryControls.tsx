"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface ListQueryControlsProps {
    basePath: string;
    page: number;
    pageCount: number;
    totalCount: number;
    search: string;
    noun: string;
    preservedParams?: Record<string, string>;
}

export function ListQueryControls({
    basePath,
    page,
    pageCount,
    totalCount,
    search,
    noun,
    preservedParams = {},
}: ListQueryControlsProps) {
    const pageHref = (nextPage: number) => {
        const params = new URLSearchParams();
        params.set("page", String(nextPage));
        if (search) params.set("q", search);
        for (const [key, value] of Object.entries(preservedParams)) {
            if (value) params.set(key, value);
        }
        return `${basePath}?${params.toString()}`;
    };

    return (
        <div className="space-y-3">
            <form action={basePath} method="GET" className="flex gap-2">
                {Object.entries(preservedParams).map(([key, value]) => (
                    <input key={key} type="hidden" name={key} value={value} />
                ))}
                <Input
                    name="q"
                    placeholder={`Search ${noun}...`}
                    defaultValue={search}
                    className="min-w-0 flex-1"
                />
                <Button type="submit" variant="outline">Search</Button>
            </form>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-muted-foreground">
                    {totalCount === 0
                        ? `No ${noun}`
                        : `Showing ${(page - 1) * 20 + 1}-${Math.min(page * 20, totalCount)} of ${totalCount} ${noun}`}
                </p>
                <div className="flex items-center gap-2">
                    {page <= 1 ? (
                        <Button variant="outline" size="sm" disabled>Previous</Button>
                    ) : (
                        <Button asChild variant="outline" size="sm">
                            <Link href={pageHref(page - 1)}>Previous</Link>
                        </Button>
                    )}
                    <span className="text-sm text-muted-foreground">Page {page} of {pageCount}</span>
                    {page >= pageCount ? (
                        <Button variant="outline" size="sm" disabled>Next</Button>
                    ) : (
                        <Button asChild variant="outline" size="sm">
                            <Link href={pageHref(page + 1)}>Next</Link>
                        </Button>
                    )}
                </div>
            </div>
        </div>
    );
}
