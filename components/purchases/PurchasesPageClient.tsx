"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Plus, Eye, Pencil, Printer, Trash2 } from "lucide-react";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/use-toast";
import { PurchaseForm } from "@/components/forms/PurchaseForm";
import { receivePurchase, deletePurchase } from "@/actions/purchases";
import { ListQueryControls } from "@/components/lists/ListQueryControls";

interface PurchasesPageClientProps {
    purchases: PurchaseRecord[];
    page: number;
    pageCount: number;
    totalCount: number;
    search: string;
}

interface PurchaseRecord {
    id: string;
    purchaseNumber: string;
    supplierId: string | null;
    supplierName: string | null;
    totalAmount: number;
    status: string | null;
    purchaseDate: Date | null;
    supplier: { id: string; name: string } | null;
    items: PurchaseItemRecord[];
}

interface PurchaseItemRecord {
    id: string;
    productId: string;
    quantity: number;
    unitPrice: number;
    sellingPrice: number;
    totalPrice: number;
    product: {
        id: string;
        name: string;
        purchasePrice: number;
        sellingPrice: number;
    } | null;
}

export function PurchasesPageClient({ purchases, page, pageCount, totalCount, search }: PurchasesPageClientProps) {
    const router = useRouter();
    const [selectedPurchase, setSelectedPurchase] = useState<PurchaseRecord | null>(null);
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [isViewDialogOpen, setIsViewDialogOpen] = useState(false);
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

    const handleReceive = async (id: string) => {
        try {
            await receivePurchase(id);
            toast({
                title: "Success",
                description: "Purchase received and stock updated",
            });
            router.refresh();
        } catch {
            toast({
                title: "Error",
                description: "Failed to receive purchase",
                variant: "destructive",
            });
        }
    };

    const handleDelete = async () => {
        if (!selectedPurchase) return;
        try {
            await deletePurchase(selectedPurchase.id);
            toast({
                title: "Success",
                description: "Purchase deleted successfully",
            });
            setIsDeleteDialogOpen(false);
            setSelectedPurchase(null);
            router.refresh();
        } catch (error) {
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to delete purchase",
                variant: "destructive",
            });
        }
    };

    const handlePrint = (purchase: PurchaseRecord) => {
        const rows = purchase.items.map((item) => `
            <tr>
                <td>${item.product?.name || "-"}</td>
                <td>${item.quantity}</td>
                <td>Rs ${Number(item.unitPrice).toFixed(2)}</td>
                <td>Rs ${Number(item.sellingPrice).toFixed(2)}</td>
                <td>Rs ${Number(item.totalPrice).toFixed(2)}</td>
            </tr>
        `).join("");
        const printWindow = window.open("", "_blank", "width=900,height=700");
        if (!printWindow) return;
        printWindow.document.write(`
            <html><head><title>${purchase.purchaseNumber}</title>
            <style>body{font-family:Arial;padding:32px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #ddd;padding:8px;text-align:left}</style>
            </head><body>
            <h1>Purchase Order</h1>
            <p><b>Purchase #:</b> ${purchase.purchaseNumber}</p>
            <p><b>Supplier:</b> ${purchase.supplier?.name || purchase.supplierName || "-"}</p>
            <p><b>Date:</b> ${purchase.purchaseDate ? new Date(purchase.purchaseDate).toLocaleDateString() : "-"}</p>
            <table><thead><tr><th>Product</th><th>Quantity</th><th>Buy Price</th><th>Selling Price</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table>
            <h3>Total: Rs ${Number(purchase.totalAmount).toFixed(2)}</h3>
            </body></html>
        `);
        printWindow.document.close();
        printWindow.focus();
        printWindow.print();
    };

    const getStatusColor = (status: string) => {
        switch (status) {
            case "pending":
                return "warning";
            case "received":
                return "success";
            case "cancelled":
                return "destructive";
            default:
                return "secondary";
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Purchases</h1>
                    <p className="text-sm sm:text-base text-gray-500 dark:text-gray-400">
                        Manage purchase orders
                    </p>
                </div>
                <Button className="w-full sm:w-auto" onClick={() => {
                    setSelectedPurchase(null);
                    setIsDialogOpen(true);
                }}>
                    <Plus className="h-4 w-4 mr-2" />
                    Create Purchase
                </Button>
            </div>

            <ListQueryControls basePath="/dashboard/purchases" page={page} pageCount={pageCount} totalCount={totalCount} search={search} noun="purchases" />

            <div className="space-y-3 xl:hidden">
                {purchases.map((purchase) => (
                    <div key={purchase.id} className="border rounded-lg bg-card p-4 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                                <p className="font-semibold text-sm truncate">{purchase.purchaseNumber}</p>
                                <p className="text-xs text-gray-500">
                                    {purchase.supplier?.name || purchase.supplierName || "-"} • {purchase.purchaseDate ? new Date(purchase.purchaseDate).toLocaleDateString() : "-"}
                                </p>
                            </div>
                            <Badge variant={getStatusColor(purchase.status ?? "pending")} className="shrink-0">
                                {purchase.status ?? "pending"}
                            </Badge>
                        </div>
                        <div className="flex items-center justify-between border-t pt-2.5">
                            <span className="font-bold">Rs {purchase.totalAmount.toFixed(2)}</span>
                            <div className="flex gap-1">
                                <Button variant="outline" size="sm" className="h-8 px-2" onClick={() => { setSelectedPurchase(purchase); setIsViewDialogOpen(true); }}>
                                    <Eye className="h-4 w-4" />
                                </Button>
                                <Button variant="outline" size="sm" className="h-8 px-2" onClick={() => handlePrint(purchase)}>
                                    <Printer className="h-4 w-4" />
                                </Button>
                                {purchase.status === "pending" && (
                                    <>
                                        <Button variant="outline" size="sm" className="h-8 px-2" onClick={() => { setSelectedPurchase(purchase); setIsDialogOpen(true); }}>
                                            <Pencil className="h-4 w-4" />
                                        </Button>
                                        <Button variant="outline" size="sm" className="h-8 px-2 text-red-500" onClick={() => { setSelectedPurchase(purchase); setIsDeleteDialogOpen(true); }}>
                                            <Trash2 className="h-4 w-4" />
                                        </Button>
                                        <Button variant="outline" size="sm" className="h-8 px-2" onClick={() => handleReceive(purchase.id)}>
                                            Receive
                                        </Button>
                                    </>
                                )}
                            </div>
                        </div>
                    </div>
                ))}
            </div>

            <div className="hidden rounded-lg border xl:block">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Purchase #</TableHead>
                            <TableHead>Supplier</TableHead>
                            <TableHead>Date</TableHead>
                            <TableHead>Total Amount</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {purchases.map((purchase) => (
                            <TableRow key={purchase.id}>
                                <TableCell className="font-medium">{purchase.purchaseNumber}</TableCell>
                                <TableCell>{purchase.supplier?.name || purchase.supplierName || "-"}</TableCell>
                                <TableCell>
                                    {purchase.purchaseDate ? new Date(purchase.purchaseDate).toLocaleDateString() : "-"}
                                </TableCell>
                                <TableCell>Rs {purchase.totalAmount.toFixed(2)}</TableCell>
                                <TableCell>
                                    <Badge variant={getStatusColor(purchase.status ?? "pending")}>
                                        {purchase.status ?? "pending"}
                                    </Badge>
                                </TableCell>
                                <TableCell className="text-right">
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => {
                                            setSelectedPurchase(purchase);
                                            setIsViewDialogOpen(true);
                                        }}
                                    >
                                        <Eye className="h-4 w-4" />
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        title="Print purchase"
                                        onClick={() => handlePrint(purchase)}
                                    >
                                        <Printer className="h-4 w-4" />
                                    </Button>
                                    {purchase.status === "pending" && (
                                        <>
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                title="Edit purchase"
                                                onClick={() => {
                                                    setSelectedPurchase(purchase);
                                                    setIsDialogOpen(true);
                                                }}
                                            >
                                                <Pencil className="h-4 w-4" />
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                title="Delete purchase"
                                                onClick={() => {
                                                    setSelectedPurchase(purchase);
                                                    setIsDeleteDialogOpen(true);
                                                }}
                                            >
                                                <Trash2 className="h-4 w-4 text-red-500" />
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => handleReceive(purchase.id)}
                                            >
                                                Receive
                                            </Button>
                                        </>
                                    )}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </div>

            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>{selectedPurchase ? "Edit Purchase Order" : "Create Purchase Order"}</DialogTitle>
                    </DialogHeader>
                    <PurchaseForm
                        purchase={selectedPurchase}
                        onSuccess={() => {
                            setIsDialogOpen(false);
                            setSelectedPurchase(null);
                            router.refresh();
                        }}
                    />
                </DialogContent>
            </Dialog>

            <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Delete Purchase</DialogTitle>
                    </DialogHeader>
                    <p className="text-sm text-gray-500">
                        Are you sure you want to delete purchase {selectedPurchase?.purchaseNumber}? This cannot be undone.
                    </p>
                    <div className="flex justify-end gap-2 pt-2">
                        <Button variant="outline" onClick={() => setIsDeleteDialogOpen(false)}>Cancel</Button>
                        <Button variant="destructive" onClick={handleDelete}>Delete</Button>
                    </div>
                </DialogContent>
            </Dialog>

            <Dialog open={isViewDialogOpen} onOpenChange={setIsViewDialogOpen}>
                <DialogContent className="max-w-3xl">
                    <DialogHeader>
                        <DialogTitle>Purchase Details</DialogTitle>
                    </DialogHeader>
                    {selectedPurchase && (
                        <div className="space-y-4">
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <p className="text-sm text-gray-500">Purchase Number</p>
                                    <p className="font-medium">{selectedPurchase.purchaseNumber}</p>
                                </div>
                                <div>
                                    <p className="text-sm text-gray-500">Supplier</p>
                                    <p className="font-medium">{selectedPurchase.supplier?.name || selectedPurchase.supplierName || "-"}</p>
                                </div>
                                <div>
                                    <p className="text-sm text-gray-500">Date</p>
                                    <p className="font-medium">
                                        {selectedPurchase.purchaseDate ? new Date(selectedPurchase.purchaseDate).toLocaleDateString() : "-"}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-sm text-gray-500">Status</p>
                                    <Badge variant={getStatusColor(selectedPurchase.status ?? "pending")}>
                                        {selectedPurchase.status ?? "pending"}
                                    </Badge>
                                </div>
                                <div>
                                    <p className="text-sm text-gray-500">Total Amount</p>
                                    <p className="font-medium text-lg">
                                        Rs {selectedPurchase.totalAmount.toFixed(2)}
                                    </p>
                                </div>
                            </div>

                            <div>
                                <h4 className="font-medium mb-2">Items</h4>
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Product</TableHead>
                                            <TableHead>Quantity</TableHead>
                                            <TableHead>Buy Price</TableHead>
                                            <TableHead>Selling Price</TableHead>
                                            <TableHead>Total</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {selectedPurchase.items.map((item) => (
                                            <TableRow key={item.id}>
                                                <TableCell>{item.product?.name || "Unknown product"}</TableCell>
                                                <TableCell>{item.quantity}</TableCell>
                                                <TableCell>Rs {item.unitPrice.toFixed(2)}</TableCell>
                                                <TableCell>Rs {item.sellingPrice.toFixed(2)}</TableCell>
                                                <TableCell>Rs {item.totalPrice.toFixed(2)}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </div>
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
}