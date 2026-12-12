import type { Prisma, PrismaClient } from "@prisma/client";

// Works with both the normal client and an interactive-transaction client.
type Db = Pick<PrismaClient | Prisma.TransactionClient, "auditLog">;

export type AuditEntry = {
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
export async function writeAuditLog(db: Db, entry: AuditEntry) {
    await db.auditLog.create({ data: entry });
}
