"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Banknote } from "lucide-react";
import { receiveCustomerPayment } from "@/actions/customers";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/use-toast";
import { getSavedReceiptWidth, printPaymentReceipt } from "@/lib/receipt";

const paymentMethods = ["Cash", "Bank", "JazzCash", "EasyPaisa", "Other"] as const;

export type PaymentCustomer = {
    id: string;
    name: string;
    totalOutstanding: number;
};

export function ReceivePaymentDialog({
    customers,
    triggerLabel = "Receive Payment",
    initialCustomerId,
    emphasized = false,
}: {
    customers: PaymentCustomer[];
    triggerLabel?: string;
    initialCustomerId?: string;
    emphasized?: boolean;
}) {
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const [customerId, setCustomerId] = useState(initialCustomerId ?? customers[0]?.id ?? "");
    const [amount, setAmount] = useState("");
    const [paymentMethod, setPaymentMethod] = useState<(typeof paymentMethods)[number]>("Cash");
    const [notes, setNotes] = useState("");
    const [printAfterSaving, setPrintAfterSaving] = useState(false);
    const [saving, setSaving] = useState(false);
    const selectedCustomer = customers.find((customer) => customer.id === customerId);

    const submitPayment = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!selectedCustomer) {
            toast({ title: "Select a customer", variant: "destructive" });
            return;
        }
        const parsedAmount = Number(amount);
        if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
            toast({ title: "Enter a valid payment amount", variant: "destructive" });
            return;
        }

        setSaving(true);
        try {
            const result = await receiveCustomerPayment({
                customerId: selectedCustomer.id,
                amount: parsedAmount,
                paymentMethod,
                notes,
            });
            if (!result.ok) {
                toast({ title: "Payment not recorded", description: result.error, variant: "destructive" });
                return;
            }

            if (printAfterSaving) {
                printPaymentReceipt({
                    customerName: selectedCustomer.name,
                    amount: parsedAmount,
                    paymentMethod,
                    note: notes.trim(),
                    receivedAt: new Date(),
                }, getSavedReceiptWidth());
            }
            toast({ title: "Payment received", description: "Customer balance and ledger have been updated." });
            setAmount("");
            setNotes("");
            setOpen(false);
            router.refresh();
        } catch (error) {
            console.error("Failed to submit customer payment:", error);
            toast({
                title: "Payment not recorded",
                description: error instanceof Error ? error.message : "Please try again.",
                variant: "destructive",
            });
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button
                    type="button"
                    variant={emphasized ? "default" : "outline"}
                    className={emphasized ? "h-11 bg-emerald-600 px-5 text-white hover:bg-emerald-700" : undefined}
                >
                    <Banknote className="mr-2 h-4 w-4" />
                    {triggerLabel}
                </Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Receive Payment</DialogTitle>
                    <DialogDescription>
                        Record a payment and automatically apply it to the customer’s oldest outstanding orders.
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={submitPayment} className="space-y-4">
                    <div className="space-y-2">
                        <Label htmlFor={`payment-customer-${customers[0]?.id ?? "select"}`}>Customer</Label>
                        {customers.length === 1 ? (
                            <Input
                                id={`payment-customer-${customers[0].id}`}
                                value={customers[0].name}
                                readOnly
                            />
                        ) : (
                            <select
                                id="payment-customer"
                                value={customerId}
                                onChange={(event) => {
                                    setCustomerId(event.target.value);
                                    setAmount("");
                                }}
                                className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                                required
                            >
                                <option value="" disabled>Select customer</option>
                                {customers.map((customer) => (
                                    <option key={customer.id} value={customer.id}>
                                        {customer.name} · Rs {customer.totalOutstanding.toFixed(2)} due
                                    </option>
                                ))}
                            </select>
                        )}
                        {selectedCustomer && (
                            <p className="text-xs text-muted-foreground">
                                Outstanding: Rs {selectedCustomer.totalOutstanding.toFixed(2)}
                            </p>
                        )}
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="quick-payment-amount">Amount (Rs)</Label>
                        <Input
                            id="quick-payment-amount"
                            type="number"
                            min="0.01"
                            max={selectedCustomer?.totalOutstanding}
                            step="0.01"
                            placeholder="0.00"
                            value={amount}
                            onChange={(event) => setAmount(event.target.value)}
                            disabled={!selectedCustomer || selectedCustomer.totalOutstanding <= 0 || saving}
                            required
                        />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="quick-payment-method">Payment method</Label>
                        <select
                            id="quick-payment-method"
                            value={paymentMethod}
                            onChange={(event) => setPaymentMethod(event.target.value as (typeof paymentMethods)[number])}
                            disabled={saving}
                            className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                        >
                            {paymentMethods.map((method) => <option key={method} value={method}>{method}</option>)}
                        </select>
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="quick-payment-notes">Note (optional)</Label>
                        <Textarea
                            id="quick-payment-notes"
                            rows={2}
                            maxLength={500}
                            placeholder="Reference or short note"
                            value={notes}
                            onChange={(event) => setNotes(event.target.value)}
                            disabled={saving}
                        />
                    </div>
                    <label className="flex items-center gap-2 text-sm">
                        <input
                            type="checkbox"
                            checked={printAfterSaving}
                            onChange={(event) => setPrintAfterSaving(event.target.checked)}
                            disabled={saving}
                        />
                        Print payment receipt after saving
                    </label>
                    <Button
                        type="submit"
                        className="w-full"
                        disabled={saving || !selectedCustomer || selectedCustomer.totalOutstanding <= 0}
                    >
                        {saving ? "Saving..." : "Save Payment"}
                    </Button>
                    {selectedCustomer && selectedCustomer.totalOutstanding <= 0 && (
                        <p className="text-sm text-muted-foreground">This customer has no outstanding balance to collect.</p>
                    )}
                </form>
            </DialogContent>
        </Dialog>
    );
}
