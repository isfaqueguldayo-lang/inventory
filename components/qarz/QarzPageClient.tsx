"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
    createQarzLoan,
    deleteInterestTier,
    recordQarzPayment,
    saveInterestTier,
} from "@/actions/qarz";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { toast } from "@/components/ui/use-toast";

type Customer = { id: string; name: string };
type Loan = {
    id: string;
    personName: string;
    customer: { name: string } | null;
    principalAmount: number;
    interestRate: number;
    interestAmount: number;
    totalAmount: number;
    paidAmount: number;
    remainingAmount: number;
    loanDate: Date;
    notes: string | null;
    payments: { id: string; amount: number; paidAt: Date }[];
};
type Tier = {
    id: string;
    minAmount: number;
    maxAmount: number | null;
    interestRate: number;
};

const today = () => {
    const date = new Date();
    return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
};

export function QarzPageClient({
    loans,
    tiers,
    customers,
}: {
    loans: Loan[];
    tiers: Tier[];
    customers: Customer[];
}) {
    const router = useRouter();
    const [personName, setPersonName] = useState("");
    const [customerId, setCustomerId] = useState("");
    const [principalAmount, setPrincipalAmount] = useState("");
    const [loanDate, setLoanDate] = useState(today);
    const [notes, setNotes] = useState("");
    const [paymentAmounts, setPaymentAmounts] = useState<Record<string, string>>({});
    const [newTier, setNewTier] = useState({ minAmount: "0", maxAmount: "", interestRate: "0" });
    const [tierEdits, setTierEdits] = useState<Record<string, { minAmount: string; maxAmount: string; interestRate: string }>>({});
    const [saving, setSaving] = useState(false);

    const totalOutstanding = loans.reduce((sum, loan) => sum + loan.remainingAmount, 0);

    const addLoan = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const amount = Number(principalAmount);
        if (!personName.trim() || !Number.isFinite(amount) || amount <= 0) {
            toast({ title: "Enter a person name and a valid amount", variant: "destructive" });
            return;
        }
        setSaving(true);
        const result = await createQarzLoan({
            personName,
            customerId: customerId || undefined,
            principalAmount: amount,
            loanDate,
            notes,
        });
        setSaving(false);
        if (!result.ok) {
            toast({ title: "Qarz not saved", description: result.error, variant: "destructive" });
            return;
        }
        toast({ title: "Qarz recorded" });
        setPersonName("");
        setCustomerId("");
        setPrincipalAmount("");
        setNotes("");
        router.refresh();
    };

    const collectPayment = async (loan: Loan) => {
        const amount = Number(paymentAmounts[loan.id]);
        if (!Number.isFinite(amount) || amount <= 0) {
            toast({ title: "Enter a valid payment amount", variant: "destructive" });
            return;
        }
        const result = await recordQarzPayment(loan.id, amount);
        if (!result.ok) {
            toast({ title: "Payment not recorded", description: result.error, variant: "destructive" });
            return;
        }
        toast({ title: "Qarz payment recorded" });
        setPaymentAmounts((current) => ({ ...current, [loan.id]: "" }));
        router.refresh();
    };

    const saveTier = async (
        event: FormEvent<HTMLFormElement>,
        tier?: Tier,
    ) => {
        event.preventDefault();
        const values = tier
            ? tierEdits[tier.id] ?? {
                minAmount: String(tier.minAmount),
                maxAmount: tier.maxAmount === null ? "" : String(tier.maxAmount),
                interestRate: String(tier.interestRate),
            }
            : newTier;
        const result = await saveInterestTier({
            id: tier?.id,
            minAmount: Number(values.minAmount),
            maxAmount: values.maxAmount === "" ? null : Number(values.maxAmount),
            interestRate: Number(values.interestRate),
        });
        if (!result.ok) {
            toast({ title: "Tier not saved", description: result.error, variant: "destructive" });
            return;
        }
        toast({ title: "Interest tier saved" });
        if (!tier) setNewTier({ minAmount: "0", maxAmount: "", interestRate: "0" });
        router.refresh();
    };

    const removeTier = async (id: string) => {
        const result = await deleteInterestTier(id);
        if (!result.ok) {
            toast({ title: "Tier not deleted", description: result.error, variant: "destructive" });
            return;
        }
        toast({ title: "Interest tier deleted" });
        router.refresh();
    };

    return (
        <div className="space-y-6">
            <header>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Qarz / Credit</h1>
                <p className="text-sm text-muted-foreground">Record loans, set interest tiers, and track repayments.</p>
            </header>

            <Card>
                <CardHeader>
                    <CardTitle className="text-base">Qarz Outstanding</CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-3xl font-bold">Rs {totalOutstanding.toFixed(2)}</p>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Give Qarz</CardTitle>
                    <CardDescription>
                        Matching interest is added once to the principal when the loan is created.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <form onSubmit={addLoan} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        <div className="space-y-2">
                            <Label htmlFor="qarz-customer">Link customer (optional)</Label>
                            <select
                                id="qarz-customer"
                                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                                value={customerId}
                                onChange={(event) => {
                                    const nextId = event.target.value;
                                    setCustomerId(nextId);
                                    if (nextId) setPersonName(customers.find((customer) => customer.id === nextId)?.name ?? "");
                                }}
                            >
                                <option value="">Not linked to a customer</option>
                                {customers.map((customer) => (
                                    <option key={customer.id} value={customer.id}>{customer.name}</option>
                                ))}
                            </select>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="qarz-name">Person name</Label>
                            <Input id="qarz-name" required value={personName} onChange={(event) => setPersonName(event.target.value)} />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="qarz-amount">Amount given</Label>
                            <Input id="qarz-amount" type="number" min="0.01" step="0.01" required value={principalAmount} onChange={(event) => setPrincipalAmount(event.target.value)} />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="qarz-date">Date</Label>
                            <Input id="qarz-date" type="date" required value={loanDate} onChange={(event) => setLoanDate(event.target.value)} />
                        </div>
                        <div className="space-y-2 sm:col-span-2">
                            <Label htmlFor="qarz-notes">Notes</Label>
                            <Input id="qarz-notes" value={notes} onChange={(event) => setNotes(event.target.value)} />
                        </div>
                        <div className="sm:col-span-2 lg:col-span-3">
                            <Button disabled={saving}>{saving ? "Saving..." : "Record Qarz"}</Button>
                        </div>
                    </form>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Interest / Commission Tiers</CardTitle>
                    <CardDescription>
                        Percent applies when the principal falls within the amount range. The most specific matching tier is used.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    {tiers.map((tier) => {
                        const values = tierEdits[tier.id] ?? {
                            minAmount: String(tier.minAmount),
                            maxAmount: tier.maxAmount === null ? "" : String(tier.maxAmount),
                            interestRate: String(tier.interestRate),
                        };
                        return (
                            <form key={tier.id} onSubmit={(event) => saveTier(event, tier)} className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto_auto]">
                                <div className="space-y-1">
                                    <Label>From (Rs)</Label>
                                    <Input type="number" min="0" step="0.01" value={values.minAmount} onChange={(event) => setTierEdits({ ...tierEdits, [tier.id]: { ...values, minAmount: event.target.value } })} />
                                </div>
                                <div className="space-y-1">
                                    <Label>Up to (Rs; blank = no limit)</Label>
                                    <Input type="number" min="0" step="0.01" value={values.maxAmount} onChange={(event) => setTierEdits({ ...tierEdits, [tier.id]: { ...values, maxAmount: event.target.value } })} />
                                </div>
                                <div className="space-y-1">
                                    <Label>Percent</Label>
                                    <Input type="number" min="0" max="1000" step="0.01" value={values.interestRate} onChange={(event) => setTierEdits({ ...tierEdits, [tier.id]: { ...values, interestRate: event.target.value } })} />
                                </div>
                                <Button type="submit" variant="outline" className="self-end">Save tier</Button>
                                <Button type="button" variant="outline" className="self-end text-red-600" onClick={() => removeTier(tier.id)}>Delete</Button>
                            </form>
                        );
                    })}
                    <form onSubmit={(event) => saveTier(event)} className="grid gap-2 border-t pt-4 sm:grid-cols-[1fr_1fr_1fr_auto]">
                        <div className="space-y-1">
                            <Label>From (Rs)</Label>
                            <Input type="number" min="0" step="0.01" value={newTier.minAmount} onChange={(event) => setNewTier({ ...newTier, minAmount: event.target.value })} />
                        </div>
                        <div className="space-y-1">
                            <Label>Up to (Rs; blank = no limit)</Label>
                            <Input type="number" min="0" step="0.01" value={newTier.maxAmount} onChange={(event) => setNewTier({ ...newTier, maxAmount: event.target.value })} />
                        </div>
                        <div className="space-y-1">
                            <Label>Percent</Label>
                            <Input type="number" min="0" max="1000" step="0.01" value={newTier.interestRate} onChange={(event) => setNewTier({ ...newTier, interestRate: event.target.value })} />
                        </div>
                        <Button type="submit" className="self-end">Add tier</Button>
                    </form>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Qarz Records</CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="space-y-3 xl:hidden">
                        {loans.map((loan) => (
                            <article key={loan.id} className="space-y-3 rounded-xl border p-4">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <p className="break-words font-semibold">{loan.personName}</p>
                                        {loan.customer && <p className="break-words text-xs text-muted-foreground">Customer: {loan.customer.name}</p>}
                                        <p className="mt-1 text-xs text-muted-foreground">{new Date(loan.loanDate).toLocaleDateString()}</p>
                                    </div>
                                    <p className="shrink-0 text-right">
                                        <span className="block text-xs text-muted-foreground">Remaining</span>
                                        <span className="font-semibold">Rs {loan.remainingAmount.toFixed(2)}</span>
                                    </p>
                                </div>
                                {loan.notes && <p className="break-words text-sm text-muted-foreground">{loan.notes}</p>}
                                <div className="grid grid-cols-2 gap-3 border-t pt-3 text-sm">
                                    <div><p className="text-xs text-muted-foreground">Given</p><p>Rs {loan.principalAmount.toFixed(2)}</p></div>
                                    <div><p className="text-xs text-muted-foreground">Interest</p><p>{loan.interestRate}% · Rs {loan.interestAmount.toFixed(2)}</p></div>
                                    <div><p className="text-xs text-muted-foreground">Total</p><p>Rs {loan.totalAmount.toFixed(2)}</p></div>
                                    <div><p className="text-xs text-muted-foreground">Paid</p><p>Rs {loan.paidAmount.toFixed(2)}</p></div>
                                </div>
                                <div className="space-y-1">
                                    <p className="text-xs text-muted-foreground">Repayment history</p>
                                    {loan.payments.length === 0 ? (
                                        <p className="text-sm text-muted-foreground">None</p>
                                    ) : loan.payments.map((payment) => (
                                        <p key={payment.id} className="text-sm">
                                            Rs {payment.amount.toFixed(2)} · {new Date(payment.paidAt).toLocaleDateString()}
                                        </p>
                                    ))}
                                </div>
                                {loan.remainingAmount > 0 ? (
                                    <div className="flex gap-2 border-t pt-3">
                                        <Input
                                            aria-label={`Payment for ${loan.personName}`}
                                            type="number"
                                            min="0.01"
                                            max={loan.remainingAmount}
                                            step="0.01"
                                            value={paymentAmounts[loan.id] ?? ""}
                                            onChange={(event) => setPaymentAmounts({ ...paymentAmounts, [loan.id]: event.target.value })}
                                        />
                                        <Button size="sm" onClick={() => collectPayment(loan)}>Receive</Button>
                                    </div>
                                ) : <p className="border-t pt-3 text-sm font-medium text-emerald-600">Paid</p>}
                            </article>
                        ))}
                        {loans.length === 0 && <p className="rounded-lg border p-6 text-center text-sm text-muted-foreground">No Qarz records yet.</p>}
                    </div>
                    <div className="hidden overflow-x-auto xl:block">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Person / Notes</TableHead>
                                    <TableHead>Date</TableHead>
                                    <TableHead>Given</TableHead>
                                    <TableHead>Interest</TableHead>
                                    <TableHead>Total</TableHead>
                                    <TableHead>Paid</TableHead>
                                    <TableHead>Remaining</TableHead>
                                    <TableHead>Repayment history</TableHead>
                                    <TableHead>Collect payment</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {loans.map((loan) => (
                                    <TableRow key={loan.id}>
                                        <TableCell>
                                            <div className="font-medium">{loan.personName}</div>
                                            {loan.customer && <div className="text-xs text-muted-foreground">Customer: {loan.customer.name}</div>}
                                            {loan.notes && <div className="text-xs text-muted-foreground">{loan.notes}</div>}
                                        </TableCell>
                                        <TableCell className="whitespace-nowrap">{new Date(loan.loanDate).toLocaleDateString()}</TableCell>
                                        <TableCell>Rs {loan.principalAmount.toFixed(2)}</TableCell>
                                        <TableCell>{loan.interestRate}% (Rs {loan.interestAmount.toFixed(2)})</TableCell>
                                        <TableCell>Rs {loan.totalAmount.toFixed(2)}</TableCell>
                                        <TableCell>Rs {loan.paidAmount.toFixed(2)}</TableCell>
                                        <TableCell className="font-semibold">Rs {loan.remainingAmount.toFixed(2)}</TableCell>
                                        <TableCell>
                                            {loan.payments.length === 0 ? (
                                                <span className="text-muted-foreground">None</span>
                                            ) : (
                                                <ul className="space-y-1">
                                                    {loan.payments.map((payment) => (
                                                        <li key={payment.id} className="whitespace-nowrap text-xs">
                                                            Rs {payment.amount.toFixed(2)} · {new Date(payment.paidAt).toLocaleDateString()}
                                                        </li>
                                                    ))}
                                                </ul>
                                            )}
                                        </TableCell>
                                        <TableCell>
                                            {loan.remainingAmount > 0 ? (
                                                <div className="flex min-w-48 gap-2">
                                                    <Input
                                                        aria-label={`Payment for ${loan.personName}`}
                                                        type="number"
                                                        min="0.01"
                                                        max={loan.remainingAmount}
                                                        step="0.01"
                                                        value={paymentAmounts[loan.id] ?? ""}
                                                        onChange={(event) => setPaymentAmounts({ ...paymentAmounts, [loan.id]: event.target.value })}
                                                    />
                                                    <Button size="sm" onClick={() => collectPayment(loan)}>Receive</Button>
                                                </div>
                                            ) : "Paid"}
                                        </TableCell>
                                    </TableRow>
                                ))}
                                {loans.length === 0 && (
                                    <TableRow><TableCell colSpan={9} className="py-8 text-center text-muted-foreground">No Qarz records yet.</TableCell></TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
