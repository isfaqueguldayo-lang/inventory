"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRightLeft } from "lucide-react";
import { getWarehouseTransferOptions, transferStock } from "@/actions/inventory";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { toast } from "@/components/ui/use-toast";

type TransferOptions = Awaited<ReturnType<typeof getWarehouseTransferOptions>>;

export function StockTransferDialog() {
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const [options, setOptions] = useState<TransferOptions | null>(null);
    const [loadingOptions, setLoadingOptions] = useState(false);
    const [productId, setProductId] = useState("");
    const [fromWarehouseId, setFromWarehouseId] = useState("");
    const [toWarehouseId, setToWarehouseId] = useState("");
    const [quantity, setQuantity] = useState("");
    const [notes, setNotes] = useState("");
    const [saving, setSaving] = useState(false);
    const selectedProduct = options?.products.find((product) => product.id === productId);
    const sourceStock = selectedProduct?.stocks.find((stock) => stock.warehouseId === fromWarehouseId);

    const handleOpenChange = (nextOpen: boolean) => {
        setOpen(nextOpen);
        if (!nextOpen || options || loadingOptions) return;
        setLoadingOptions(true);
        getWarehouseTransferOptions()
            .then(setOptions)
            .catch((error: unknown) => {
                console.error("Failed to load transfer options:", error);
                toast({
                    title: "Unable to load warehouse transfer options",
                    description: error instanceof Error ? error.message : "Please try again.",
                    variant: "destructive",
                });
            })
            .finally(() => setLoadingOptions(false));
    };

    const reset = () => {
        setProductId("");
        setFromWarehouseId("");
        setToWarehouseId("");
        setQuantity("");
        setNotes("");
    };

    const submit = async () => {
        const parsedQuantity = Number(quantity);
        if (!productId || !fromWarehouseId || !toWarehouseId || !Number.isInteger(parsedQuantity) || parsedQuantity <= 0) {
            toast({ title: "Complete the transfer details", variant: "destructive" });
            return;
        }
        setSaving(true);
        try {
            await transferStock(productId, fromWarehouseId, toWarehouseId, parsedQuantity, notes);
            toast({ title: "Stock transferred", description: `${parsedQuantity} unit(s) transferred successfully.` });
            setOpen(false);
            reset();
            router.refresh();
        } catch (error) {
            toast({
                title: "Transfer not completed",
                description: error instanceof Error ? error.message : "Could not transfer stock",
                variant: "destructive",
            });
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={handleOpenChange}>
            <DialogTrigger asChild>
                <Button variant="outline" className="w-full sm:w-auto">
                    <ArrowRightLeft className="mr-2 h-4 w-4" />Transfer Stock
                </Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Warehouse Transfer</DialogTitle>
                    <DialogDescription>Move a quantity of stock and keep a paired transfer history.</DialogDescription>
                </DialogHeader>
                {loadingOptions && <p className="text-sm text-muted-foreground">Loading warehouses and stock...</p>}
                {!options && !loadingOptions && (
                    <Button type="button" variant="outline" onClick={() => handleOpenChange(true)}>
                        Retry loading transfer options
                    </Button>
                )}
                {options && <div className="space-y-4">
                    <div className="space-y-2">
                        <Label>Product</Label>
                        <Select
                            value={productId}
                            onValueChange={(value) => {
                                setProductId(value);
                                setFromWarehouseId("");
                                setToWarehouseId("");
                            }}
                        >
                            <SelectTrigger><SelectValue placeholder="Select product" /></SelectTrigger>
                            <SelectContent>
                                {options.products.map((product) => (
                                    <SelectItem key={product.id} value={product.id}>{product.name} · {product.sku}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-2">
                        <Label>From warehouse</Label>
                        <Select value={fromWarehouseId} onValueChange={setFromWarehouseId} disabled={!selectedProduct}>
                            <SelectTrigger><SelectValue placeholder="Select source" /></SelectTrigger>
                            <SelectContent>
                                {selectedProduct?.stocks.filter((stock) => stock.quantity > 0).map((stock) => (
                                    <SelectItem key={stock.warehouseId} value={stock.warehouseId}>
                                        {stock.warehouseName} · {stock.quantity} available
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-2">
                        <Label>To warehouse</Label>
                        <Select value={toWarehouseId} onValueChange={setToWarehouseId} disabled={!fromWarehouseId}>
                            <SelectTrigger><SelectValue placeholder="Select destination" /></SelectTrigger>
                            <SelectContent>
                                {options.warehouses.filter((warehouse) => warehouse.isActive && warehouse.id !== fromWarehouseId).map((warehouse) => (
                                    <SelectItem key={warehouse.id} value={warehouse.id}>{warehouse.name}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="transfer-quantity">Quantity</Label>
                        <Input
                            id="transfer-quantity"
                            type="number"
                            min="1"
                            max={sourceStock?.quantity}
                            step="1"
                            value={quantity}
                            onChange={(event) => setQuantity(event.target.value)}
                        />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="transfer-notes">Transfer note (optional)</Label>
                        <Textarea
                            id="transfer-notes"
                            value={notes}
                            onChange={(event) => setNotes(event.target.value)}
                            maxLength={500}
                            rows={2}
                            placeholder="Reference or handling details"
                            disabled={saving}
                        />
                    </div>
                </div>}
                <DialogFooter>
                    <Button variant="outline" onClick={() => setOpen(false)} disabled={saving || loadingOptions}>Cancel</Button>
                    {options && <Button onClick={submit} disabled={saving || !options.products.length}>{saving ? "Transferring..." : "Transfer"}</Button>}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
