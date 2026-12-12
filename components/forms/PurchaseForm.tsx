"use client";

import { useState, useEffect } from "react";
import { useForm, useFieldArray, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { toast } from "@/components/ui/use-toast";
import { Plus, Trash2 } from "lucide-react";
import { createPurchase, updatePurchase } from "@/actions/purchases";
import { getSuppliers } from "@/actions/suppliers";
import { getProducts } from "@/actions/products";

const purchaseItemSchema = z.object({
    productId: z.string().min(1, "Product is required"),
    quantity: z.number().min(1, "Quantity must be at least 1"),
    unitPrice: z.number().min(0, "Unit price must be positive"),
    sellingPrice: z.number().min(0, "Selling price must be positive"),
});

const purchaseSchema = z.object({
    supplierId: z.string().optional(),
    items: z.array(purchaseItemSchema).min(1, "At least one item is required"),
});

type PurchaseFormData = z.infer<typeof purchaseSchema>;

interface PurchaseFormProps {
    onSuccess?: () => void;
    purchase?: {
        id: string;
        supplierId: string | null;
        items: Array<{
            productId: string;
            quantity: number;
            unitPrice: number;
            sellingPrice: number;
            product: { sellingPrice: number } | null;
        }>;
    } | null;
}

type SupplierOption = Pick<Awaited<ReturnType<typeof getSuppliers>>[number], "id" | "name">;
type ProductOption = Pick<
    Awaited<ReturnType<typeof getProducts>>[number],
    "id" | "name" | "purchasePrice" | "sellingPrice"
>;

export function PurchaseForm({ onSuccess, purchase }: PurchaseFormProps) {
    const [loading, setLoading] = useState(false);
    const [suppliers, setSuppliers] = useState<SupplierOption[]>([]);
    const [products, setProducts] = useState<ProductOption[]>([]);

    const {
        register,
        handleSubmit,
        control,
        setValue,
        formState: { errors },
    } = useForm<PurchaseFormData>({
        resolver: zodResolver(purchaseSchema),
        defaultValues: {
            supplierId: purchase?.supplierId || "",
            items: purchase?.items?.map((item) => ({
                productId: item.productId,
                quantity: item.quantity,
                unitPrice: Number(item.unitPrice),
                sellingPrice: Number(item.sellingPrice ?? item.product?.sellingPrice ?? 0),
            })) || [{ productId: "", quantity: 1, unitPrice: 0, sellingPrice: 0 }],
        },
    });

    const { fields, append, remove } = useFieldArray({
        control,
        name: "items",
    });
    const selectedSupplierId = useWatch({ control, name: "supplierId" });
    const watchedItems = useWatch({ control, name: "items" });

    useEffect(() => {
        const fetchData = async () => {
            try {
                const [suppliersData, productsData] = await Promise.all([
                    getSuppliers(),
                    getProducts(),
                ]);
                setSuppliers(suppliersData);
                setProducts(productsData);
            } catch (error) {
                console.error("Failed to fetch form data:", error);
            }
        };
        fetchData();
    }, []);

    const calculateTotal = () => {
        return (watchedItems ?? []).reduce(
            (sum, item) => sum + (item.quantity || 0) * (item.unitPrice || 0),
            0
        );
    };

    const onSubmit = async (data: PurchaseFormData) => {
        try {
            setLoading(true);
            const normalizedData = {
                ...data,
                supplierId: data.supplierId?.trim() || undefined,
            };
            if (purchase?.id) {
                await updatePurchase(purchase.id, normalizedData);
            } else {
                await createPurchase(normalizedData);
            }
            toast({
                title: "Success",
                description: purchase?.id
                    ? "Purchase order updated successfully"
                    : "Purchase order created successfully",
            });
            onSuccess?.();
        } catch (error) {
            toast({
                title: "Error",
                description: error instanceof Error
                    ? error.message
                    : "Failed to save purchase order",
                variant: "destructive",
            });
        } finally {
            setLoading(false);
        }
    };

    return (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
            <div className="space-y-2">
                <Label htmlFor="supplierId">Supplier</Label>
                <Select
                    value={selectedSupplierId || ""}
                    onValueChange={(value) => setValue("supplierId", value)}
                >
                    <SelectTrigger>
                        <SelectValue placeholder="Select supplier" />
                    </SelectTrigger>
                    <SelectContent>
                        {suppliers.map((supplier) => (
                            <SelectItem key={supplier.id} value={supplier.id}>
                                {supplier.name}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>

            <div>
                <div className="flex items-center justify-between mb-4">
                    <h4 className="font-medium">Items</h4>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => append({ productId: "", quantity: 1, unitPrice: 0, sellingPrice: 0 })}
                    >
                        <Plus className="h-4 w-4 mr-2" />
                        Add Item
                    </Button>
                </div>

                {fields.map((field, index) => (
                    <div key={field.id} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start rounded-lg border p-3 sm:border-0 sm:p-0 mb-4">
                        <div className="sm:col-span-4 space-y-1.5">
                            <Label>Product</Label>
                            <Select
                                value={watchedItems?.[index]?.productId || ""}
                                onValueChange={(value) => {
                                    const product = products.find((entry) => entry.id === value);
                                    setValue(`items.${index}.productId`, value);
                                    if (product) {
                                        setValue(`items.${index}.unitPrice`, product.purchasePrice);
                                        setValue(`items.${index}.sellingPrice`, product.sellingPrice);
                                    }
                                }}
                            >
                                <SelectTrigger>
                                    <SelectValue placeholder="Select product" />
                                </SelectTrigger>
                                <SelectContent>
                                    {products.map((product) => (
                                        <SelectItem key={product.id} value={product.id}>
                                            {product.name} (Buy Rs {product.purchasePrice.toFixed(2)} / Sell Rs {product.sellingPrice.toFixed(2)})
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            {errors.items?.[index]?.productId && (
                                <p className="text-sm text-red-500 mt-1">
                                    {errors.items[index]?.productId?.message}
                                </p>
                            )}
                        </div>

                        <div className="sm:col-span-2 space-y-1.5">
                            <Label>Quantity</Label>
                            <Input
                                type="number"
                                {...register(`items.${index}.quantity`, { valueAsNumber: true })}
                            />
                            {errors.items?.[index]?.quantity && (
                                <p className="text-sm text-red-500 mt-1">
                                    {errors.items[index]?.quantity?.message}
                                </p>
                            )}
                        </div>

                        <div className="sm:col-span-2 space-y-1.5">
                            <Label>Buy / Purchase Price</Label>
                            <Input
                                type="number"
                                step="0.01"
                                {...register(`items.${index}.unitPrice`, { valueAsNumber: true })}
                            />
                            {errors.items?.[index]?.unitPrice && (
                                <p className="text-sm text-red-500 mt-1">
                                    {errors.items[index]?.unitPrice?.message}
                                </p>
                            )}
                        </div>

                        <div className="sm:col-span-2 space-y-1.5">
                            <Label>Selling Price</Label>
                            <Input
                                type="number"
                                step="0.01"
                                {...register(`items.${index}.sellingPrice`, { valueAsNumber: true })}
                            />
                            {errors.items?.[index]?.sellingPrice && (
                                <p className="text-sm text-red-500 mt-1">
                                    {errors.items[index]?.sellingPrice?.message}
                                </p>
                            )}
                        </div>

                        <div className="sm:col-span-2 flex justify-end sm:justify-center sm:pt-6">
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => remove(index)}
                                className="text-red-500"
                            >
                                <Trash2 className="h-4 w-4" />
                            </Button>
                        </div>
                    </div>
                ))}

                {errors.items?.message && (
                    <p className="text-sm text-red-500">{errors.items.message}</p>
                )}
            </div>

            <div className="flex justify-between items-center border-t pt-4">
                <div className="text-lg font-semibold">
                    Total: Rs {calculateTotal().toFixed(2)}
                </div>
                <Button type="submit" disabled={loading}>
                    {loading
                        ? (purchase?.id ? "Saving..." : "Creating...")
                        : (purchase?.id ? "Save Purchase" : "Create Purchase Order")}
                </Button>
            </div>
        </form>
    );
}