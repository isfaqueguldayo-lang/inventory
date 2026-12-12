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
import { Badge } from "@/components/ui/badge";
import { toast } from "@/components/ui/use-toast";
import { WarehouseForm } from "@/components/forms/WarehouseForm";
import { deleteWarehouse } from "@/actions/warehouses";
import { ListQueryControls } from "@/components/lists/ListQueryControls";
import { StockTransferDialog } from "@/components/warehouses/StockTransferDialog";

interface WarehousesPageClientProps {
    warehouses: WarehouseRow[];
    page: number;
    pageCount: number;
    totalCount: number;
    search: string;
    canManageWarehouses: boolean;
}

interface WarehouseRow {
    id: string;
    name: string;
    location: string | null;
    isActive: boolean | null;
    _count: { products: number };
}

export function WarehousesPageClient({
    warehouses,
    page,
    pageCount,
    totalCount,
    search,
    canManageWarehouses,
}: WarehousesPageClientProps) {
    const router = useRouter();
    const [selectedWarehouse, setSelectedWarehouse] = useState<WarehouseRow | null>(null);
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

    const handleDelete = async (id: string) => {
        try {
            await deleteWarehouse(id);
            toast({
                title: "Success",
                description: "Warehouse deleted successfully",
            });
            router.refresh();
            setIsDeleteDialogOpen(false);
        } catch {
            toast({
                title: "Error",
                description: "Failed to delete warehouse",
                variant: "destructive",
            });
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Warehouses</h1>
                    <p className="text-sm sm:text-base text-gray-500 dark:text-gray-400">
                        Manage warehouse locations
                    </p>
                </div>
                {canManageWarehouses && <div className="flex flex-col gap-2 sm:flex-row">
                    <StockTransferDialog />
                    <Button
                        className="w-full sm:w-auto"
                        onClick={() => {
                            setSelectedWarehouse(null);
                            setIsDialogOpen(true);
                        }}
                    >
                        <Plus className="h-4 w-4 mr-2" />
                        Add Warehouse
                    </Button>
                </div>}
            </div>

            <ListQueryControls basePath="/dashboard/warehouses" page={page} pageCount={pageCount} totalCount={totalCount} search={search} noun="warehouses" />

            <div className="space-y-3 xl:hidden">
                {warehouses.map((warehouse) => (
                    <article key={warehouse.id} className="space-y-3 rounded-xl border bg-card p-4">
                        <div className="flex min-w-0 items-start justify-between gap-3">
                            <div className="min-w-0">
                                <p className="break-words font-semibold">{warehouse.name}</p>
                                <p className="mt-1 break-words text-sm text-muted-foreground">{warehouse.location || "No location"}</p>
                            </div>
                            <Badge variant={warehouse.isActive ? "success" : "secondary"} className="shrink-0">
                                {warehouse.isActive ? "Active" : "Inactive"}
                            </Badge>
                        </div>
                        <div className="flex items-center justify-between gap-3 border-t pt-3 text-sm">
                            <span className="text-muted-foreground">Products</span>
                            <span className="font-medium">{warehouse._count?.products || 0}</span>
                        </div>
                        {canManageWarehouses && (
                            <div className="grid grid-cols-2 gap-2">
                                <Button
                                    variant="outline"
                                    className="w-full"
                                    onClick={() => {
                                        setSelectedWarehouse(warehouse);
                                        setIsDialogOpen(true);
                                    }}
                                >
                                    <Edit className="mr-2 h-4 w-4" />Edit
                                </Button>
                                <Button
                                    variant="outline"
                                    className="w-full text-red-600"
                                    onClick={() => {
                                        setSelectedWarehouse(warehouse);
                                        setIsDeleteDialogOpen(true);
                                    }}
                                >
                                    <Trash2 className="mr-2 h-4 w-4" />Delete
                                </Button>
                            </div>
                        )}
                    </article>
                ))}
                {warehouses.length === 0 && (
                    <div className="rounded-lg border p-6 text-center text-sm text-muted-foreground">
                        No warehouses match your search.
                    </div>
                )}
            </div>

            <div className="hidden rounded-lg border bg-card xl:block">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Name</TableHead>
                            <TableHead>Location</TableHead>
                            <TableHead>Products</TableHead>
                            <TableHead>Status</TableHead>
                            {canManageWarehouses && <TableHead className="text-right">Actions</TableHead>}
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {warehouses.map((warehouse) => (
                            <TableRow key={warehouse.id}>
                                <TableCell className="font-medium whitespace-nowrap">{warehouse.name}</TableCell>
                                <TableCell>{warehouse.location || "-"}</TableCell>
                                <TableCell>{warehouse._count?.products || 0}</TableCell>
                                <TableCell>
                                    <Badge variant={warehouse.isActive ? "success" : "secondary"}>
                                        {warehouse.isActive ? "Active" : "Inactive"}
                                    </Badge>
                                </TableCell>
                                {canManageWarehouses && <TableCell className="text-right whitespace-nowrap">
                                    <div className="inline-flex items-center justify-end gap-1">
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            className="h-8 px-2"
                                            onClick={() => {
                                                setSelectedWarehouse(warehouse);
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
                                                setSelectedWarehouse(warehouse);
                                                setIsDeleteDialogOpen(true);
                                            }}
                                        >
                                            <Trash2 className="h-4 w-4 text-red-500" />
                                        </Button>
                                    </div>
                                </TableCell>}
                            </TableRow>
                        ))}
                        {warehouses.length === 0 && (
                            <TableRow><TableCell colSpan={canManageWarehouses ? 5 : 4} className="h-24 text-center text-muted-foreground">No warehouses match your search.</TableCell></TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>

            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            {selectedWarehouse ? "Edit Warehouse" : "Add Warehouse"}
                        </DialogTitle>
                        <DialogDescription>
                            {selectedWarehouse
                                ? "Update warehouse information"
                                : "Create a new warehouse"}
                        </DialogDescription>
                    </DialogHeader>
                    <WarehouseForm
                        warehouse={selectedWarehouse}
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
                        <DialogTitle>Delete Warehouse</DialogTitle>
                        <DialogDescription>
                            Are you sure you want to delete this warehouse? This action cannot be undone.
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
                            onClick={() => selectedWarehouse && handleDelete(selectedWarehouse.id)}
                        >
                            Delete
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}