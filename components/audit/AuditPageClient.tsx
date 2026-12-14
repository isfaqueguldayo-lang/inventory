"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { ListQueryControls } from "@/components/lists/ListQueryControls";

interface AuditPageClientProps {
    logs: AuditLogRow[];
    page: number;
    pageCount: number;
    totalCount: number;
    search: string;
    entityType: string;
    action: string;
}

interface AuditLogRow {
    id: string;
    action: string;
    entityType: string;
    entityId: string | null;
    oldData: unknown;
    newData: unknown;
    ipAddress: string | null;
    createdAt: Date | null;
    user: { name: string } | null;
}

function getAuditDataEntries(value: unknown): [string, unknown][] | null {
    if (value && typeof value === "object" && !Array.isArray(value)) {
        return Object.entries(value);
    }

    return null;
}

function formatAuditField(field: string) {
    return field
        .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
        .replace(/[_-]/g, " ")
        .replace(/^./, (character) => character.toUpperCase());
}

function formatAuditValue(value: unknown): string {
    if (value === null || value === undefined) return "—";
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
        return String(value);
    }
    if (Array.isArray(value)) return value.map(formatAuditValue).join(", ");
    return JSON.stringify(value);
}

export function AuditPageClient({ logs, page, pageCount, totalCount, search, entityType: initialEntityType, action: initialAction }: AuditPageClientProps) {
    const router = useRouter();
    const [entityType, setEntityType] = useState(initialEntityType);
    const [action, setAction] = useState(initialAction);

    const updateFilter = (nextEntityType: string, nextAction: string) => {
        setEntityType(nextEntityType);
        setAction(nextAction);
        const params = new URLSearchParams();
        if (nextEntityType !== "all") params.set("entityType", nextEntityType);
        if (nextAction !== "all") params.set("action", nextAction);
        if (search) params.set("q", search);
        const query = params.toString();
        router.push(query ? `/dashboard/audit?${query}` : "/dashboard/audit");
    };

    const getActionColor = (action: string) => {
        if (action.includes("create")) return "success";
        if (action.includes("price_override")) return "warning";
        if (action.includes("update") || action.includes("edit")) return "warning";
        if (action.includes("delete") || action.includes("remove")) return "destructive";
        if (action.includes("login")) return "info";
        return "secondary";
    };

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-3xl font-bold tracking-tight">Audit Logs</h1>
                <p className="text-gray-500 dark:text-gray-400">
                    Track all system activities and changes
                </p>
            </div>

            <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3 sm:gap-4">
                <div className="w-full sm:w-48">
                    <Select value={entityType} onValueChange={(value) => updateFilter(value, action)}>
                        <SelectTrigger>
                            <SelectValue placeholder="Entity Type" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All Types</SelectItem>
                            <SelectItem value="user">User</SelectItem>
                            <SelectItem value="product">Product</SelectItem>
                            <SelectItem value="order">Order</SelectItem>
                            <SelectItem value="purchase">Purchase</SelectItem>
                            <SelectItem value="customer">Customer</SelectItem>
                            <SelectItem value="supplier">Supplier</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
                <div className="w-full sm:w-48">
                    <Select value={action} onValueChange={(value) => updateFilter(entityType, value)}>
                        <SelectTrigger>
                            <SelectValue placeholder="Action" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All Actions</SelectItem>
                            <SelectItem value="create">Create</SelectItem>
                            <SelectItem value="update">Update</SelectItem>
                            <SelectItem value="delete">Delete</SelectItem>
                            <SelectItem value="login">Login</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
            </div>

            <ListQueryControls
                basePath="/dashboard/audit"
                page={page}
                pageCount={pageCount}
                totalCount={totalCount}
                search={search}
                noun="audit logs"
                preservedParams={{
                    ...(entityType !== "all" ? { entityType } : {}),
                    ...(action !== "all" ? { action } : {}),
                }}
            />

            <div className="border rounded-lg">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>User</TableHead>
                            <TableHead>Action</TableHead>
                            <TableHead>Entity</TableHead>
                            <TableHead>Changes</TableHead>
                            <TableHead>IP Address</TableHead>
                            <TableHead>Date</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {logs.map((log) => (
                            <TableRow key={log.id}>
                                <TableCell className="font-medium">
                                    {log.user?.name || "System"}
                                </TableCell>
                                <TableCell>
                                    <Badge variant={getActionColor(log.action)}>
                                        {log.action}
                                    </Badge>
                                </TableCell>
                                <TableCell>
                                    <span className="capitalize">{log.entityType}</span>
                                    {log.entityId && (
                                        <span className="text-xs text-gray-400 ml-1">
                                            #{log.entityId.slice(0, 8)}
                                        </span>
                                    )}
                                </TableCell>
                                <TableCell>
                                    {(() => {
                                        const oldEntries = getAuditDataEntries(log.oldData);
                                        const newEntries = getAuditDataEntries(log.newData);
                                        const oldValues = new Map(oldEntries ?? []);
                                        const newValues = new Map(newEntries ?? []);
                                        const fields = [...new Set([...oldValues.keys(), ...newValues.keys()])]
                                            .filter((field) => field !== "priceAdjustmentLabel");

                                        if (fields.length === 0) return "-";
                                        const priceAdjustmentLabel = newValues.get("priceAdjustmentLabel");
                                        const isPriceIncrease = typeof priceAdjustmentLabel === "string" && priceAdjustmentLabel.startsWith("+");
                                        const visibleFields = log.action === "order.price_override" ? fields : fields.slice(0, 4);

                                        return (
                                            <div className="max-w-72 space-y-1 text-xs">
                                                {log.action === "order.price_override" && typeof priceAdjustmentLabel === "string" && (
                                                    <Badge variant={isPriceIncrease ? "warning" : "secondary"}>
                                                        Price adjustment {priceAdjustmentLabel}
                                                    </Badge>
                                                )}
                                                {visibleFields.map((field) => {
                                                    const hasOldValue = oldValues.has(field);
                                                    const hasNewValue = newValues.has(field);
                                                    const oldValue = formatAuditValue(oldValues.get(field));
                                                    const newValue = formatAuditValue(newValues.get(field));

                                                    return (
                                                        <div key={field} className="flex min-w-0 items-center gap-1">
                                                            <span className="shrink-0 font-medium text-muted-foreground">
                                                                {formatAuditField(field)}:
                                                            </span>
                                                            {hasOldValue && (
                                                                <span className="max-w-24 truncate text-red-600" title={oldValue}>
                                                                    {oldValue}
                                                                </span>
                                                            )}
                                                            {hasOldValue && hasNewValue && (
                                                                <span className="shrink-0 text-muted-foreground">→</span>
                                                            )}
                                                            {hasNewValue && (
                                                                <span className="max-w-24 truncate text-green-600" title={newValue}>
                                                                    {newValue}
                                                                </span>
                                                            )}
                                                        </div>
                                                    );
                                                })}
                                                {log.action !== "order.price_override" && fields.length > 4 && (
                                                    <span className="text-muted-foreground">
                                                        +{fields.length - 4} more
                                                    </span>
                                                )}
                                            </div>
                                        );
                                    })()}
                                </TableCell>
                                <TableCell>{log.ipAddress || "-"}</TableCell>
                                <TableCell>
                                    {log.createdAt ? new Date(log.createdAt).toLocaleString() : "-"}
                                </TableCell>
                            </TableRow>
                        ))}
                        {logs.length === 0 && (
                            <TableRow><TableCell colSpan={6} className="h-24 text-center text-muted-foreground">No audit logs match your filters.</TableCell></TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>
        </div>
    );
}