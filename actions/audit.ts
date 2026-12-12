"use server";

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { paginateQuery } from "@/lib/pagination";

export async function getAuditLogs(entityType?: string, action?: string) {
    try {
        await requirePermission("audit.view");

        const where: Prisma.AuditLogWhereInput = {};
        if (entityType && entityType !== "all") where.entityType = entityType;
        if (action && action !== "all") {
            where.action = { contains: action, mode: "insensitive" };
        }

        return prisma.auditLog.findMany({
            where,
            select: {
                id: true,
                action: true,
                entityType: true,
                entityId: true,
                oldData: true,
                newData: true,
                ipAddress: true,
                createdAt: true,
                user: { select: { name: true } },
            },
            orderBy: { createdAt: "desc" },
            take: 100,
        });
    } catch (error) {
        console.error("Error fetching audit logs:", error);
        throw new Error("Failed to fetch audit logs");
    }
}

export async function getAuditLogsPage(input: {
    page: number;
    search?: string;
    entityType?: string;
    action?: string;
}) {
    try {
        await requirePermission("audit.view");
        const pageSize = 20;
        const search = typeof input.search === "string" ? input.search.trim().slice(0, 100) : "";
        const entityType = input.entityType && input.entityType !== "all" ? input.entityType : undefined;
        const action = input.action && input.action !== "all" ? input.action : undefined;
        const where: Prisma.AuditLogWhereInput = {
            ...(entityType ? { entityType } : {}),
            ...(action ? { action: { contains: action, mode: "insensitive" } } : {}),
            ...(search
                ? {
                    OR: [
                        { action: { contains: search, mode: "insensitive" } },
                        { entityType: { contains: search, mode: "insensitive" } },
                        { user: { is: { name: { contains: search, mode: "insensitive" } } } },
                    ],
                }
                : {}),
        };
        const pageResult = await paginateQuery({
            page: input.page,
            pageSize,
            count: () => prisma.auditLog.count({ where }),
            fetchPage: (skip) => prisma.auditLog.findMany({
                where,
                orderBy: [{ createdAt: "desc" }, { id: "desc" }],
                skip,
                take: pageSize,
                select: {
                    id: true,
                    action: true,
                    entityType: true,
                    entityId: true,
                    oldData: true,
                    newData: true,
                    ipAddress: true,
                    createdAt: true,
                    user: { select: { name: true } },
                },
            }),
        });
        return pageResult;
    } catch (error) {
        console.error("Error fetching paginated audit logs:", error);
        throw new Error("Failed to fetch audit logs");
    }
}
