"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Plus, Edit, Trash2 } from "lucide-react";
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
import { toast } from "@/components/ui/use-toast";
import { SupplierForm } from "@/components/forms/SupplierForm";
import { deleteSupplier } from "@/actions/suppliers";
import { ListQueryControls } from "@/components/lists/ListQueryControls";

interface SuppliersPageClientProps {
    suppliers: SupplierRow[];
    page: number;
    pageCount: number;
    totalCount: number;
    search: string;
}

interface SupplierRow {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    address: string | null;
    company: string | null;
    _count: { products: number; purchases: number };
}

export function SuppliersPageClient({ suppliers, page, pageCount, totalCount, search }: SuppliersPageClientProps) {
    const router = useRouter();
    const [selectedSupplier, setSelectedSupplier] = useState<SupplierRow | null>(null);
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

    const handleDelete = async (id: string) => {
        try {
            await deleteSupplier(id);
            toast({
                title: "Success",
                description: "Supplier deleted successfully",
            });
            router.refresh();
            setIsDeleteDialogOpen(false);
        } catch {
            toast({
                title: "Error",
                description: "Failed to delete supplier",
                variant: "destructive",
            });
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Suppliers</h1>
                    <p className="text-sm sm:text-base text-gray-500 dark:text-gray-400">
                        Manage your suppliers and vendors
                    </p>
                </div>
                <Button
                    className="w-full sm:w-auto"
                    onClick={() => {
                        setSelectedSupplier(null);
                        setIsDialogOpen(true);
                    }}
                >
                    <Plus className="h-4 w-4 mr-2" />
                    Add Supplier
                </Button>
            </div>

            <ListQueryControls basePath="/dashboard/suppliers" page={page} pageCount={pageCount} totalCount={totalCount} search={search} noun="suppliers" />

            <div className="space-y-3 xl:hidden">
                {suppliers.map((supplier) => (
                    <article key={supplier.id} className="space-y-3 rounded-xl border bg-card p-4">
                        <div className="min-w-0">
                            <p className="break-words font-semibold">{supplier.name}</p>
                            {supplier.company && <p className="break-words text-sm text-muted-foreground">{supplier.company}</p>}
                        </div>
                        <div className="space-y-2 border-t pt-3 text-sm">
                            <p className="break-all">{supplier.email || "No email"}</p>
                            <p className="break-words text-muted-foreground">
                                {[supplier.phone, supplier.address].filter(Boolean).join(" · ") || "No contact details"}
                            </p>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <Button
                                variant="outline"
                                className="w-full"
                                onClick={() => {
                                    setSelectedSupplier(supplier);
                                    setIsDialogOpen(true);
                                }}
                            >
                                <Edit className="mr-2 h-4 w-4" />Edit
                            </Button>
                            <Button
                                variant="outline"
                                className="w-full text-red-600"
                                onClick={() => {
                                    setSelectedSupplier(supplier);
                                    setIsDeleteDialogOpen(true);
                                }}
                            >
                                <Trash2 className="mr-2 h-4 w-4" />Delete
                            </Button>
                        </div>
                    </article>
                ))}
                {suppliers.length === 0 && (
                    <div className="rounded-lg border p-6 text-center text-sm text-muted-foreground">
                        No suppliers match your search.
                    </div>
                )}
            </div>

            <div className="hidden rounded-lg border bg-card xl:block">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Name</TableHead>
                            <TableHead>Company</TableHead>
                            <TableHead>Email</TableHead>
                            <TableHead>Phone</TableHead>
                            <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {suppliers.map((supplier) => (
                            <TableRow key={supplier.id}>
                                <TableCell className="font-medium whitespace-nowrap">{supplier.name}</TableCell>
                                <TableCell>{supplier.company || "-"}</TableCell>
                                <TableCell>{supplier.email || "-"}</TableCell>
                                <TableCell className="whitespace-nowrap">{supplier.phone || "-"}</TableCell>
                                <TableCell className="text-right whitespace-nowrap">
                                    <div className="inline-flex items-center justify-end gap-1">
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            className="h-8 px-2"
                                            onClick={() => {
                                                setSelectedSupplier(supplier);
                                                setIsDialogOpen(true);
                                            }}
                                        >
                                            <Edit className="h-4 w-4" />
                                        </Button>
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            className="h-8 px-2"
                                            onClick={() => {
                                                setSelectedSupplier(supplier);
                                                setIsDeleteDialogOpen(true);
                                            }}
                                        >
                                            <Trash2 className="h-4 w-4 text-red-500" />
                                        </Button>
                                    </div>
                                </TableCell>
                            </TableRow>
                        ))}
                        {suppliers.length === 0 && (
                            <TableRow><TableCell colSpan={5} className="h-24 text-center text-muted-foreground">No suppliers match your search.</TableCell></TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>

            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            {selectedSupplier ? "Edit Supplier" : "Add Supplier"}
                        </DialogTitle>
                        <DialogDescription>
                            {selectedSupplier
                                ? "Update supplier information"
                                : "Create a new supplier"}
                        </DialogDescription>
                    </DialogHeader>
                    <SupplierForm
                        supplier={selectedSupplier}
                        onSuccess={() => {
                            setIsDialogOpen(false);
                            router.refresh();
                        }}
                    />
                </DialogContent>
            </Dialog>

            <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Delete Supplier</DialogTitle>
                        <DialogDescription>
                            Are you sure you want to delete this supplier? This action cannot be undone.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setIsDeleteDialogOpen(false)}
                        >
                            Cancel
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={() => selectedSupplier && handleDelete(selectedSupplier.id)}
                        >
                            Delete
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}