import type { Prisma } from "@prisma/client";

export type AuditEntry = {
    shopId: string;
    userId: string | null;
    action: string;
    entityType: string;
    entityId?: string;
    oldData?: Prisma.InputJsonValue;
    newData?: Prisma.InputJsonValue;
};

/**
 * Internal helper (NOT a server action, so it cannot be called from the
 * browser). Pass `tx` to make the audit row part of the same transaction.
 */
export async function writeAuditLog<
    T extends { auditLog: { create: (args: { data: AuditEntry }) => unknown } },
>(db: T, entry: AuditEntry) {
    await db.auditLog.create({ data: entry });
}
