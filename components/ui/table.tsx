import * as React from "react";
import { cn } from "@/lib/utils";

export const Table = ({
    className,
    ...props
}: React.TableHTMLAttributes<HTMLTableElement>) => (
    <div className="relative w-full overflow-x-auto">
        <table className={cn("w-full caption-bottom text-sm", className)} {...props} />
    </div>
);

export const TableHeader = ({
    className,
    ...props
}: React.HTMLAttributes<HTMLTableSectionElement>) => (
    <thead className={cn("[&_tr]:border-b", className)} {...props} />
);

export const TableBody = ({
    className,
    ...props
}: React.HTMLAttributes<HTMLTableSectionElement>) => (
    <tbody className={cn("[&_tr:last-child]:border-0", className)} {...props} />
);

export const TableFooter = ({
    className,
    ...props
}: React.HTMLAttributes<HTMLTableSectionElement>) => (
    <tfoot className={cn("border-t bg-muted/50 font-medium [&>tr]:last:border-b-0", className)} {...props} />
);

export const TableRow = ({
    className,
    ...props
}: React.HTMLAttributes<HTMLTableRowElement>) => (
    <tr
        className={cn("border-b transition-colors hover:bg-muted/50 data-[state=selected]:bg-muted", className)}
        {...props}
    />
);

export const TableHead = ({
    className,
    ...props
}: React.ThHTMLAttributes<HTMLTableCellElement>) => (
    <th
        className={cn(
            "h-10 px-3 text-left align-middle font-medium text-muted-foreground whitespace-nowrap [&:has([role=checkbox])]:pr-0",
            className
        )}
        {...props}
    />
);

export const TableCell = ({
    className,
    ...props
}: React.TdHTMLAttributes<HTMLTableCellElement>) => (
    <td className={cn("px-3 py-2.5 align-middle [&:has([role=checkbox])]:pr-0", className)} {...props} />
);

export const TableCaption = ({
    className,
    ...props
}: React.HTMLAttributes<HTMLTableCaptionElement>) => (
    <caption className={cn("mt-4 text-sm text-muted-foreground", className)} {...props} />
);
