"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/components/ui/use-toast";
import { adjustStock, getInventoryProductOptions, getInventoryWarehouses } from "@/actions/inventory";
import { ListQueryControls } from "@/components/lists/ListQueryControls";

interface InventoryPageClientProps {
    transactions: InventoryTransactionRow[];
    canAdjustStock: boolean;
    page: number;
    pageCount: number;
    totalCount: number;
    search: string;
}

interface InventoryTransactionRow {
    id: string;
    quantity: number;
    transactionType: string;
    referenceId: string | null;
    referenceType: string | null;
    notes: string | null;
    reason: string | null;
    createdAt: Date | null;
    product: { id: string; name: string; sku: string } | null;
    warehouse: { id: string; name: string } | null;
}

interface InventoryProductOption {
    id: string;
    name: string;
    stockQuantity: number;
    warehouseId: string | null;
}

export function InventoryPageClient({ transactions, canAdjustStock, page, pageCount, totalCount, search }: InventoryPageClientProps) {
    const { toast } = useToast();
    const router = useRouter();
    const [isAdjustDialogOpen, setIsAdjustDialogOpen] = useState(false);
    const [selectedProduct, setSelectedProduct] = useState("");
    const [adjustmentWarehouse, setAdjustmentWarehouse] = useState("");
    const [adjustmentQuantity, setAdjustmentQuantity] = useState(0);
    const [adjustmentType, setAdjustmentType] = useState<"add" | "remove">("add");
    const [adjustmentReason, setAdjustmentReason] = useState("Correction");
    const [notes, setNotes] = useState("");
    const [products, setProducts] = useState<InventoryProductOption[]>([]);
    const [warehouses, setWarehouses] = useState<{ id: string; name: string }[]>([]);
    const [optionsLoaded, setOptionsLoaded] = useState(false);
    const [optionsLoading, setOptionsLoading] = useState(false);
    const [optionsError, setOptionsError] = useState(false);

    const openAdjustment = async () => {
        setIsAdjustDialogOpen(true);
        if (optionsLoaded || optionsLoading) return;
        setOptionsLoading(true);
        setOptionsError(false);
        try {
            const [productOptions, warehouseOptions] = await Promise.all([
                getInventoryProductOptions(),
                getInventoryWarehouses(),
            ]);
            setProducts(productOptions.map((product) => ({
                ...product,
                stockQuantity: product.stockQuantity ?? 0,
            })));
            setWarehouses(warehouseOptions);
            setOptionsLoaded(true);
        } catch (error) {
            console.error("Failed to load stock adjustment options:", error);
            setOptionsError(true);
            toast({
                title: "Unable to load stock adjustment options",
                description: error instanceof Error ? error.message : "Please try again.",
                variant: "destructive",
            });
        } finally {
            setOptionsLoading(false);
        }
    };

    const handleAdjustStock = async () => {
        if (!selectedProduct || adjustmentQuantity <= 0) {
            toast({
                title: "Error",
                description: "Please select a product and enter a valid quantity",
                variant: "destructive",
            });
            return;
        }

        try {
            const quantity = adjustmentType === "add" ? adjustmentQuantity : -adjustmentQuantity;
            await adjustStock(
                selectedProduct,
                quantity,
                adjustmentReason,
                adjustmentWarehouse && adjustmentWarehouse !== "default" ? adjustmentWarehouse : undefined,
                notes
            );
            toast({
                title: "Success",
                description: "Stock adjusted successfully",
            });
            setIsAdjustDialogOpen(false);
            setSelectedProduct("");
            setAdjustmentWarehouse("");
            setAdjustmentQuantity(0);
            setNotes("");
            router.refresh();
        } catch (error) {
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to adjust stock",
                variant: "destructive",
            });
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Inventory</h1>
                    <p className="text-sm text-gray-500 dark:text-gray-400 sm:text-base">
                        Track inventory movements and adjustments
                    </p>
                </div>
                {canAdjustStock && <Button className="w-full sm:w-auto" onClick={openAdjustment}>Adjust Stock</Button>}
            </div>

            <ListQueryControls basePath="/dashboard/inventory" page={page} pageCount={pageCount} totalCount={totalCount} search={search} noun="transactions" />

            <div className="space-y-3 xl:hidden">
                {transactions.map((transaction) => (
                    <article key={transaction.id} className="space-y-3 rounded-xl border bg-card p-4">
                        <div className="flex min-w-0 items-start justify-between gap-3">
                            <div className="min-w-0">
                                <p className="break-words font-semibold">{transaction.product?.name || "Unknown product"}</p>
                                {transaction.product?.sku && <p className="break-all text-xs text-muted-foreground">{transaction.product.sku}</p>}
                            </div>
                            <span
                                className={`shrink-0 rounded-full px-2 py-1 text-xs font-medium ${
                                    transaction.transactionType === "stock_in" || transaction.transactionType === "transfer_in"
                                        ? "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200"
                                        : "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200"
                                }`}
                            >
                                {transaction.transactionType.replace("_", " ")}
                            </span>
                        </div>
                        <div className="grid grid-cols-2 gap-3 border-t pt-3 text-sm">
                            <div>
                                <p className="text-xs text-muted-foreground">Quantity</p>
                                <p className={transaction.quantity > 0 ? "font-semibold text-green-600 dark:text-green-400" : "font-semibold text-red-600 dark:text-red-400"}>
                                    {transaction.quantity > 0 ? "+" : ""}{transaction.quantity}
                                </p>
                            </div>
                            <div>
                                <p className="text-xs text-muted-foreground">Reason</p>
                                <p className="break-words">{transaction.reason || "-"}</p>
                            </div>
                            <div>
                                <p className="text-xs text-muted-foreground">Warehouse</p>
                                <p className="break-words">{transaction.warehouse?.name || "-"}</p>
                            </div>
                            <div>
                                <p className="text-xs text-muted-foreground">Date</p>
                                <p className="break-words">{transaction.createdAt ? new Date(transaction.createdAt).toLocaleString() : "-"}</p>
                            </div>
                            {(transaction.referenceType || transaction.referenceId) && (
                                <div className="col-span-2 min-w-0">
                                    <p className="text-xs text-muted-foreground">Reference</p>
                                    <p className="break-all">
                                        {transaction.referenceType || "-"}
                                        {transaction.referenceId ? ` #${transaction.referenceId.slice(0, 8)}` : ""}
                                    </p>
                                </div>
                            )}
                            {transaction.notes && (
                                <div className="col-span-2 min-w-0">
                                    <p className="text-xs text-muted-foreground">Note</p>
                                    <p className="break-words">{transaction.notes}</p>
                                </div>
                            )}
                        </div>
                    </article>
                ))}
                {transactions.length === 0 && (
                    <div className="rounded-lg border p-6 text-center text-sm text-muted-foreground">
                        No transactions match your search.
                    </div>
                )}
            </div>

            <div className="hidden rounded-lg border xl:block">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Product</TableHead>
                            <TableHead>Type</TableHead>
                            <TableHead>Reason</TableHead>
                            <TableHead>Quantity</TableHead>
                            <TableHead>Reference</TableHead>
                            <TableHead>Notes</TableHead>
                            <TableHead>Date</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {transactions.map((transaction) => (
                            <TableRow key={transaction.id}>
                                <TableCell className="font-medium">
                                    {transaction.product?.name || "Unknown product"}
                                </TableCell>
                                <TableCell>
                                    <span
                                        className={`px-2 py-1 rounded-full text-xs font-medium ${transaction.transactionType === "stock_in" ||
                                            transaction.transactionType === "transfer_in"
                                            ? "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200"
                                            : "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200"
                                            }`}
                                    >
                                        {transaction.transactionType.replace("_", " ")}
                                    </span>
                                </TableCell>
                                <TableCell>{transaction.reason || "-"}</TableCell>
                                <TableCell>
                                    <span
                                        className={
                                            transaction.quantity > 0
                                                ? "text-green-600 dark:text-green-400"
                                                : "text-red-600 dark:text-red-400"
                                        }
                                    >
                                        {transaction.quantity > 0 ? "+" : ""}
                                        {transaction.quantity}
                                    </span>
                                </TableCell>
                                <TableCell>
                                    {transaction.referenceType
                                        ? `${transaction.referenceType}${transaction.referenceId ? ` #${transaction.referenceId.slice(0, 8)}` : ""}`
                                        : "-"}
                                </TableCell>
                                <TableCell>{transaction.notes || "-"}</TableCell>
                                <TableCell>
                                    {transaction.createdAt ? new Date(transaction.createdAt).toLocaleString() : "-"}
                                </TableCell>
                            </TableRow>
                        ))}
                        {transactions.length === 0 && (
                            <TableRow><TableCell colSpan={7} className="h-24 text-center text-muted-foreground">No transactions match your search.</TableCell></TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>

            <Dialog open={isAdjustDialogOpen} onOpenChange={setIsAdjustDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Adjust Stock</DialogTitle>
                        <DialogDescription>
                            Manually adjust inventory levels
                        </DialogDescription>
                    </DialogHeader>
                    {optionsLoading && <p className="text-sm text-muted-foreground">Loading stock options...</p>}
                    {optionsError && (
                        <Button type="button" variant="outline" onClick={openAdjustment}>
                            Retry loading options
                        </Button>
                    )}
                    {optionsLoaded && <div className="space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="product">Product</Label>
                            <Select
                                value={selectedProduct}
                                onValueChange={(id) => {
                                    setSelectedProduct(id);
                                    setAdjustmentWarehouse(products.find((product) => product.id === id)?.warehouseId ?? "");
                                }}
                            >
                                <SelectTrigger>
                                    <SelectValue placeholder="Select product" />
                                </SelectTrigger>
                                <SelectContent>
                                    {products.map((product) => (
                                        <SelectItem key={product.id} value={product.id}>
                                            {product.name} (Current: {product.stockQuantity})
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="adjustmentWarehouse">Warehouse</Label>
                            <Select value={adjustmentWarehouse} onValueChange={setAdjustmentWarehouse}>
                                <SelectTrigger>
                                    <SelectValue placeholder="Use product default location" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="default">Use product default location</SelectItem>
                                    {warehouses.map((warehouse) => (
                                        <SelectItem key={warehouse.id} value={warehouse.id}>{warehouse.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="adjustmentType">Type</Label>
                            <Select
                                value={adjustmentType}
                                onValueChange={(value) => setAdjustmentType(value === "remove" ? "remove" : "add")}
                            >
                                <SelectTrigger>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="add">Add Stock</SelectItem>
                                    <SelectItem value="remove">Remove Stock</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="adjustmentReason">Reason</Label>
                            <Select value={adjustmentReason} onValueChange={setAdjustmentReason}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    {["Damage", "Theft", "Return", "Correction", "Other"].map((reason) => (
                                        <SelectItem key={reason} value={reason}>{reason}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="quantity">Quantity</Label>
                            <Input
                                id="quantity"
                                type="number"
                                min="0.001"
                                step="any"
                                value={adjustmentQuantity}
                                onChange={(e) => setAdjustmentQuantity(Number.parseFloat(e.target.value) || 0)}
                            />
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="notes">Notes</Label>
                            <Input
                                id="notes"
                                value={notes}
                                onChange={(e) => setNotes(e.target.value)}
                                placeholder="Reason for adjustment"
                            />
                        </div>
                    </div>}
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsAdjustDialogOpen(false)} disabled={optionsLoading}>
                            Cancel
                        </Button>
                        {optionsLoaded && <Button onClick={handleAdjustStock}>Confirm Adjustment</Button>}
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}