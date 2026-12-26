"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { BookOpen, Plus, Edit, Trash2 } from "lucide-react";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/components/ui/use-toast";
import { CustomerForm } from "@/components/forms/CustomerForm";
import { deleteCustomer } from "@/actions/customers";
import { ListQueryControls } from "@/components/lists/ListQueryControls";
import { ReceivePaymentDialog } from "@/components/customers/ReceivePaymentDialog";

interface CustomersPageClientProps {
    customers: CustomerRow[];
    page: number;
    pageCount: number;
    totalCount: number;
    search: string;
    canManageCustomers: boolean;
    canDeleteCustomers: boolean;
    canReceivePayments: boolean;
}

interface CustomerRow {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    city: string | null;
    address: string | null;
    totalOutstanding: number;
    _count: { orders: number };
}

export function CustomersPageClient({
    customers,
    page,
    pageCount,
    totalCount,
    search,
    canManageCustomers,
    canDeleteCustomers,
    canReceivePayments,
}: CustomersPageClientProps) {
    const { toast } = useToast();
    const router = useRouter();
    const [selectedCustomer, setSelectedCustomer] = useState<CustomerRow | null>(null);
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

    const handleDelete = async (id: string) => {
        try {
            await deleteCustomer(id);
            toast({
                title: "Success",
                description: "Customer deleted successfully",
            });
            router.refresh();
            setIsDeleteDialogOpen(false);
        } catch {
            toast({
                title: "Error",
                description: "Failed to delete customer",
            });
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                        Customers
                    </h1>
                    <p className="text-sm sm:text-base text-gray-500 dark:text-gray-400">
                        Manage your customers
                    </p>
                </div>

                {canManageCustomers && (
                    <Button
                        className="w-full sm:w-auto"
                        onClick={() => {
                            setSelectedCustomer(null);
                            setIsDialogOpen(true);
                        }}
                    >
                        <Plus className="h-4 w-4 mr-2" />
                        Add Customer
                    </Button>
                )}
            </div>

            <ListQueryControls basePath="/dashboard/customers" page={page} pageCount={pageCount} totalCount={totalCount} search={search} noun="customers" />

            <div className="space-y-3 xl:hidden">
                {customers.map((customer) => (
                    <article key={customer.id} className="space-y-3 rounded-xl border bg-card p-4">
                        <div className="min-w-0">
                            <Link
                                href={`/dashboard/customers/${customer.id}`}
                                className="break-words text-base font-semibold hover:text-primary hover:underline"
                            >
                                {customer.name}
                            </Link>
                            <p className="break-all text-sm text-muted-foreground">{customer.email || "No email"}</p>
                            {(customer.phone || customer.city) && (
                                <p className="mt-1 break-words text-sm text-muted-foreground">
                                    {[customer.phone, customer.city].filter(Boolean).join(" · ")}
                                </p>
                            )}
                        </div>
                        <div className="grid grid-cols-2 gap-3 border-t pt-3 text-sm">
                            <div>
                                <p className="text-xs text-muted-foreground">Orders</p>
                                <p className="font-medium">{customer._count?.orders || 0}</p>
                            </div>
                            <div>
                                <p className="text-xs text-muted-foreground">Outstanding</p>
                                <p className={`font-semibold ${customer.totalOutstanding > 0 ? "text-red-600" : "text-muted-foreground"}`}>
                                    Rs {customer.totalOutstanding.toFixed(2)}
                                </p>
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            {canReceivePayments && customer.totalOutstanding > 0 && (
                                <ReceivePaymentDialog
                                    customers={[{
                                        id: customer.id,
                                        name: customer.name,
                                        totalOutstanding: customer.totalOutstanding,
                                    }]}
                                    triggerLabel="Receive"
                                />
                            )}
                            <Button variant="outline" className="w-full" asChild>
                                <Link href={`/dashboard/customers/${customer.id}`}>
                                    <BookOpen className="mr-2 h-4 w-4" />Ledger
                                </Link>
                            </Button>
                            {canManageCustomers && (
                                <Button
                                    variant="outline"
                                    className="w-full"
                                    onClick={() => {
                                        setSelectedCustomer(customer);
                                        setIsDialogOpen(true);
                                    }}
                                >
                                    <Edit className="mr-2 h-4 w-4" />Edit
                                </Button>
                            )}
                            {canDeleteCustomers && (
                                <Button
                                    variant="outline"
                                    className="w-full text-red-600"
                                    onClick={() => {
                                        setSelectedCustomer(customer);
                                        setIsDeleteDialogOpen(true);
                                    }}
                                >
                                    <Trash2 className="mr-2 h-4 w-4" />Delete
                                </Button>
                            )}
                        </div>
                    </article>
                ))}
                {customers.length === 0 && (
                    <div className="rounded-lg border p-6 text-center text-sm text-muted-foreground">
                        No customers match your search.
                    </div>
                )}
            </div>

            <div className="hidden rounded-lg border bg-card xl:block">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Name</TableHead>
                            <TableHead>Email</TableHead>
                            <TableHead>Phone</TableHead>
                            <TableHead>City</TableHead>
                            <TableHead>Orders</TableHead>
                            <TableHead>Outstanding</TableHead>
                            <TableHead className="text-right">
                                Actions
                            </TableHead>
                        </TableRow>
                    </TableHeader>

                    <TableBody>
                        {customers.map((customer) => (
                            <TableRow key={customer.id}>
                                <TableCell className="font-medium whitespace-nowrap">
                                    <Link
                                        href={`/dashboard/customers/${customer.id}`}
                                        className="hover:text-primary hover:underline"
                                    >
                                        {customer.name}
                                    </Link>
                                </TableCell>

                                <TableCell>{customer.email || "-"}</TableCell>

                                <TableCell className="whitespace-nowrap">
                                    {customer.phone || "-"}
                                </TableCell>

                                <TableCell>
                                    {customer.city || "-"}
                                </TableCell>

                                <TableCell>
                                    {customer._count?.orders || 0}
                                </TableCell>

                                <TableCell className="whitespace-nowrap font-medium">
                                    <span className={customer.totalOutstanding > 0 ? "text-red-600" : "text-muted-foreground"}>
                                        Rs {customer.totalOutstanding.toFixed(2)}
                                    </span>
                                </TableCell>

                                <TableCell className="text-right whitespace-nowrap">
                                    <div className="inline-flex items-center justify-end gap-1">
                                        {canReceivePayments && customer.totalOutstanding > 0 && <ReceivePaymentDialog
                                            customers={[{
                                                id: customer.id,
                                                name: customer.name,
                                                totalOutstanding: customer.totalOutstanding,
                                            }]}
                                            triggerLabel="Receive"
                                        />}
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            className="h-8 px-2"
                                            asChild
                                            title="Open customer ledger"
                                        >
                                            <Link href={`/dashboard/customers/${customer.id}`}>
                                                <BookOpen className="h-4 w-4 sm:mr-1" />
                                                <span className="hidden sm:inline">Ledger</span>
                                            </Link>
                                        </Button>
                                        {canManageCustomers && <Button
                                            variant="ghost"
                                            size="sm"
                                            className="h-8 px-2"
                                            onClick={() => {
                                                setSelectedCustomer(customer);
                                                setIsDialogOpen(true);
                                            }}
                                        >
                                            <Edit className="h-4 w-4" />
                                        </Button>}

                                        {canDeleteCustomers && <Button
                                            variant="ghost"
                                            size="sm"
                                            className="h-8 px-2"
                                            onClick={() => {
                                                setSelectedCustomer(customer);
                                                setIsDeleteDialogOpen(true);
                                            }}
                                        >
                                            <Trash2 className="h-4 w-4 text-red-500" />
                                        </Button>}
                                    </div>
                                </TableCell>
                            </TableRow>
                        ))}
                        {customers.length === 0 && (
                            <TableRow><TableCell colSpan={7} className="h-24 text-center text-muted-foreground">No customers match your search.</TableCell></TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>

            <Dialog
                open={isDialogOpen}
                onOpenChange={setIsDialogOpen}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            {selectedCustomer
                                ? "Edit Customer"
                                : "Add Customer"}
                        </DialogTitle>

                        <DialogDescription>
                            {selectedCustomer
                                ? "Update customer information"
                                : "Create a new customer"}
                        </DialogDescription>
                    </DialogHeader>

                    <CustomerForm
                        customer={selectedCustomer}
                        onSuccess={() => {
                            setIsDialogOpen(false);
                            router.refresh();
                        }}
                    />
                </DialogContent>
            </Dialog>

            <Dialog
                open={isDeleteDialogOpen}
                onOpenChange={setIsDeleteDialogOpen}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            Delete Customer
                        </DialogTitle>

                        <DialogDescription>
                            Are you sure you want to delete this customer?
                            This action cannot be undone.
                        </DialogDescription>
                    </DialogHeader>

                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() =>
                                setIsDeleteDialogOpen(false)
                            }
                        >
                            Cancel
                        </Button>

                        <Button
                            variant="destructive"
                            onClick={() =>
                                selectedCustomer &&
                                handleDelete(selectedCustomer.id)
                            }
                        >
                            Delete
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}