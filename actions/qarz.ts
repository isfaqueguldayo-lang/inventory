"use server";

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { revalidatePath } from "next/cache";
import { writeAuditLog } from "@/lib/audit";

const round2 = (value: number) => Math.round(value * 100) / 100;

const loanSchema = z.object({
    personName: z.string().trim().min(1).max(255),
    customerId: z.string().optional(),
    principalAmount: z.number().positive().max(1_000_000_000),
    loanDate: z.string().optional(),
    notes: z.string().max(2000).optional(),
});

const tierSchema = z.object({
    id: z.string().optional(),
    minAmount: z.number().min(0),
    maxAmount: z.number().min(0).nullable(),
    interestRate: z.number().min(0).max(1000),
}).refine(
    (tier) => tier.maxAmount === null || tier.maxAmount > tier.minAmount,
    { message: "Upper amount must be greater than lower amount", path: ["maxAmount"] }
);

export async function getQarzData() {
    try {
        const { shopId } = await requirePermission("qarz.view");

        const [loans, tiers] = await Promise.all([
            prisma.qarzLoan.findMany({
                where: { shopId },
                include: {
                    customer: { select: { name: true } },
                    payments: { orderBy: { paidAt: "desc" } },
                },
                orderBy: [{ loanDate: "desc" }, { createdAt: "desc" }],
            }),
            prisma.interestTier.findMany({ where: { shopId }, orderBy: { minAmount: "asc" } }),
        ]);

        return {
            loans: loans.map((loan) => ({
                ...loan,
                principalAmount: Number(loan.principalAmount),
                interestRate: Number(loan.interestRate),
                interestAmount: Number(loan.interestAmount),
                totalAmount: Number(loan.totalAmount),
                paidAmount: Number(loan.paidAmount),
                remainingAmount: Number(loan.remainingAmount),
                payments: loan.payments.map((payment) => ({
                    ...payment,
                    amount: Number(payment.amount),
                })),
            })),
            tiers: tiers.map((tier) => ({
                ...tier,
                minAmount: Number(tier.minAmount),
                maxAmount: tier.maxAmount === null ? null : Number(tier.maxAmount),
                interestRate: Number(tier.interestRate),
            })),
        };
    } catch (error) {
        console.error("Error fetching Qarz records:", error);
        throw new Error("Failed to fetch Qarz records");
    }
}

export async function createQarzLoan(data: z.infer<typeof loanSchema>) {
    try {
        const user = await requirePermission("qarz.manage");
        const validated = loanSchema.parse(data);
        const principalAmount = round2(validated.principalAmount);
        if (principalAmount <= 0) throw new Error("Loan amount must be greater than zero");
        const loanDate = validated.loanDate ? new Date(validated.loanDate) : new Date();
        if (Number.isNaN(loanDate.getTime())) throw new Error("Invalid loan date");
        if (validated.customerId) {
            const customer = await prisma.customer.findFirst({
                where: { id: validated.customerId, shopId: user.shopId },
                select: { id: true },
            });
            if (!customer) throw new Error("Customer not found");
        }

        const loan = await prisma.$transaction(async (tx) => {
            const tier = await tx.interestTier.findFirst({
                where: {
                    shopId: user.shopId,
                    minAmount: { lte: principalAmount },
                    OR: [
                        { maxAmount: null },
                        { maxAmount: { gte: principalAmount } },
                    ],
                },
                orderBy: { minAmount: "desc" },
            });
            const interestRate = Number(tier?.interestRate ?? 0);
            const interestAmount = round2(principalAmount * interestRate / 100);
            const totalAmount = round2(principalAmount + interestAmount);

            const created = await tx.qarzLoan.create({
                data: {
                    shopId: user.shopId,
                    personName: validated.personName,
                    customerId: validated.customerId || null,
                    principalAmount,
                    interestRate,
                    interestAmount,
                    totalAmount,
                    remainingAmount: totalAmount,
                    loanDate,
                    notes: validated.notes || null,
                },
            });
            await writeAuditLog(tx, {
                shopId: user.shopId,
                userId: user.id,
                action: "qarz.create",
                entityType: "qarz_loan",
                entityId: created.id,
                newData: { personName: created.personName, principalAmount, totalAmount },
            });
            return created;
        });

        revalidatePath("/dashboard/qarz");
        revalidatePath("/dashboard");
        return { ok: true as const, id: loan.id };
    } catch (error) {
        console.error("Error creating Qarz record:", error);
        return {
            ok: false as const,
            error: error instanceof z.ZodError
                ? error.issues[0]?.message ?? "Invalid loan details"
                : error instanceof Error && (error.message === "Unauthorized" || error.message === "Forbidden")
                    ? error.message
                    : "Failed to create Qarz record",
        };
    }
}

export async function recordQarzPayment(loanId: string, amount: number) {
    try {
        const user = await requirePermission("qarz.manage");
        const paymentAmount = round2(z.number().positive().max(1_000_000_000).parse(amount));
        if (paymentAmount <= 0) throw new Error("Payment must be greater than zero");

        await prisma.$transaction(async (tx) => {
            const loan = await tx.qarzLoan.findUnique({
                where: { id_shopId: { id: loanId, shopId: user.shopId } },
            });
            if (!loan) throw new Error("Qarz record not found");
            const remainingAmount = Number(loan.remainingAmount);
            if (paymentAmount > remainingAmount) {
                throw new Error("Payment cannot exceed the remaining amount");
            }
            const updated = await tx.qarzLoan.updateMany({
                where: { id: loanId, shopId: user.shopId, remainingAmount: loan.remainingAmount },
                data: {
                    paidAmount: { increment: paymentAmount },
                    remainingAmount: { decrement: paymentAmount },
                },
            });
            if (updated.count === 0) throw new Error("Qarz balance changed. Refresh and try again.");
            await tx.qarzPayment.create({ data: { shopId: user.shopId, loanId, amount: paymentAmount } });
            await writeAuditLog(tx, {
                shopId: user.shopId,
                userId: user.id,
                action: "qarz.payment",
                entityType: "qarz_loan",
                entityId: loanId,
                oldData: { remainingAmount },
                newData: { paymentAmount, remainingAmount: round2(remainingAmount - paymentAmount) },
            });
        });

        revalidatePath("/dashboard/qarz");
        revalidatePath("/dashboard");
        return { ok: true as const };
    } catch (error) {
        console.error("Error recording Qarz payment:", error);
        return {
            ok: false as const,
            error: error instanceof z.ZodError
                ? error.issues[0]?.message ?? "Invalid payment amount"
                : error instanceof Error && (error.message === "Unauthorized" || error.message === "Forbidden" ||
                    error.message.startsWith("Payment") || error.message.startsWith("Qarz"))
                    ? error.message
                    : "Failed to record Qarz payment",
        };
    }
}

export async function saveInterestTier(data: z.infer<typeof tierSchema>) {
    try {
        const { shopId } = await requirePermission("qarz.manage");
        const tier = tierSchema.parse(data);
        const minAmount = round2(tier.minAmount);
        const maxAmount = tier.maxAmount === null ? null : round2(tier.maxAmount);
        const interestRate = Math.round(tier.interestRate * 10_000) / 10_000;
        if (maxAmount !== null && maxAmount <= minAmount) {
            throw new Error("Upper amount must be greater than lower amount");
        }
        if (tier.id) {
            const updated = await prisma.interestTier.updateMany({
                where: { id: tier.id, shopId },
                data: {
                    minAmount,
                    maxAmount,
                    interestRate,
                },
            });
            if (updated.count !== 1) throw new Error("Interest tier not found");
        } else {
            await prisma.interestTier.create({
                data: {
                    shopId,
                    minAmount,
                    maxAmount,
                    interestRate,
                },
            });
        }
        revalidatePath("/dashboard/qarz");
        return { ok: true as const };
    } catch (error) {
        console.error("Error saving interest tier:", error);
        return {
            ok: false as const,
            error: error instanceof z.ZodError
                ? error.issues[0]?.message ?? "Invalid interest tier"
                : "Failed to save interest tier",
        };
    }
}

export async function deleteInterestTier(id: string) {
    try {
        const { shopId } = await requirePermission("qarz.manage");
        const deleted = await prisma.interestTier.deleteMany({ where: { id, shopId } });
        if (deleted.count !== 1) throw new Error("Interest tier not found");
        revalidatePath("/dashboard/qarz");
        return { ok: true as const };
    } catch (error) {
        console.error("Error deleting interest tier:", error);
        return { ok: false as const, error: "Failed to delete interest tier" };
    }
}
