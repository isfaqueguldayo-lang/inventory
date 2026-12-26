"use client";

import { useState, useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { RefreshCw } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { createProduct, updateProduct } from "@/actions/products";
import { getcategories } from "@/actions/categories";
import { getSuppliers } from "@/actions/suppliers";
import { getWarehouses } from "@/actions/warehouses";
import { Product } from "@/types/product";

const productSchema = z.object({
    name: z.string().min(2, "Name must be at least 2 characters"),
    sku: z.string().trim().max(100).optional().default(""),
    barcode: z.string().optional(),
    categoryId: z.string().optional(),
    supplierId: z.string().optional(),
    supplierName: z.string().trim().max(200).optional(),
    purchasePrice: z.number().min(0, "Purchase price must be positive"),
    sellingPrice: z.number().min(0, "Selling price must be positive"),
    stockQuantity: z.number().min(0, "Stock quantity must be positive")
        .refine((quantity) => Number(quantity.toFixed(3)) === quantity, "Stock quantity supports up to 3 decimal places"),
    minimumStock: z.number().min(0, "Minimum stock must be positive")
        .refine((quantity) => Number(quantity.toFixed(3)) === quantity, "Minimum stock supports up to 3 decimal places"),
    description: z.string().optional(),
    imageUrl: z.string().optional(),
    warehouseId: z.string().optional(),
    isActive: z.boolean().default(true),
}).superRefine((data, context) => {
    if (data.supplierId === "other" && !data.supplierName) {
        context.addIssue({
            code: "custom",
            path: ["supplierName"],
            message: "Enter a supplier name",
        });
    }
});

type ProductFormData = z.infer<typeof productSchema>;
type NameOption = { id: string; name: string };

function generateProductSku() {
    return `PRD-${globalThis.crypto.randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase()}`;
}

interface ProductFormProps {
    product?: Product;
    onSuccess?: () => void;
}

export function ProductForm({ product, onSuccess }: ProductFormProps) {
    const { toast } = useToast();
    const [loading, setLoading] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [categories, setCategories] = useState<NameOption[]>([]);
    const [suppliers, setSuppliers] = useState<NameOption[]>([]);
    const [warehouses, setWarehouses] = useState<NameOption[]>([]);

    const {
        register,
        handleSubmit,
        control,
        getValues,
        setValue,
        formState: { errors },
    } = useForm<z.input<typeof productSchema>, unknown, ProductFormData>({
        resolver: zodResolver(productSchema),
        defaultValues: product
            ? {
                name: product.name,
                sku: product.sku,
                barcode: product.barcode || "",
                categoryId: product.categoryId || "",
                supplierId: product.supplierId || (product.supplierName ? "other" : ""),
                supplierName: product.supplierName || "",
                purchasePrice: product.purchasePrice,
                sellingPrice: product.sellingPrice,
                stockQuantity: product.stockQuantity,
                minimumStock: product.minimumStock,
                description: product.description || "",
                imageUrl: product.imageUrl || "",
                warehouseId: product.warehouseId || "",
                isActive: product.isActive,
            }
            : {
                name: "",
                sku: "",
                barcode: "",
                categoryId: "",
                supplierId: "",
                supplierName: "",
                warehouseId: "",
                description: "",
                imageUrl: "",
                purchasePrice: 0,
                sellingPrice: 0,
                stockQuantity: 0,
                minimumStock: 0,
                isActive: true,
            },
    });
    const selectedCategoryId = useWatch({ control, name: "categoryId" });
    const selectedSupplierId = useWatch({ control, name: "supplierId" });
    const selectedWarehouseId = useWatch({ control, name: "warehouseId" });
    const imageUrl = useWatch({ control, name: "imageUrl" });

    useEffect(() => {
        if (!product && !getValues("sku")) {
            setValue("sku", generateProductSku(), { shouldDirty: false });
        }
    }, [getValues, product, setValue]);

    useEffect(() => {
        const fetchData = async () => {
            try {
                const [CategoriesData, suppliersData, warehousesData] = await Promise.all([
                    getcategories(),
                    getSuppliers(),
                    getWarehouses(),
                ]);
                setCategories(CategoriesData);
                setSuppliers(suppliersData);
                setWarehouses(warehousesData);
            } catch (error) {
                console.error("Failed to fetch form data:", error);
            }
        };
        fetchData();
    }, []);

    const onSubmit = async (data: ProductFormData) => {
        if (product && !data.sku) {
            toast({
                title: "SKU is required",
                description: "Enter an SKU before saving this product.",
                variant: "destructive",
            });
            return;
        }
        try {
            setLoading(true);
            if (product) {
                await updateProduct(product.id, data);
                toast({
                    title: "Success",
                    description: "Product updated successfully",
                });
            } else {
                await createProduct(data);
                toast({
                    title: "Success",
                    description: "Product created successfully",
                });
            }
            onSuccess?.();
        } catch (error) {
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to save product",
                variant: "destructive",
            });
        } finally {
            setLoading(false);
        }
    };

    return (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                <div className="space-y-2">
                    <Label htmlFor="name">Product Name *</Label>
                    <Input id="name" {...register("name")} />
                    {errors.name && (
                        <p className="text-sm text-red-500">{errors.name.message}</p>
                    )}
                </div>

                <div className="space-y-2">
                    <Label htmlFor="sku">SKU *</Label>
                    <div className="flex gap-2">
                        <Input id="sku" maxLength={100} {...register("sku")} />
                        {!product && (
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setValue("sku", generateProductSku(), { shouldDirty: true })}
                            >
                                <RefreshCw className="mr-2 h-4 w-4" />
                                Generate
                            </Button>
                        )}
                    </div>
                    {errors.sku && (
                        <p className="text-sm text-red-500">{errors.sku.message}</p>
                    )}
                </div>

                <div className="space-y-2">
                    <Label htmlFor="barcode">Barcode</Label>
                    <Input id="barcode" {...register("barcode")} />
                </div>

                <div className="space-y-2">
                    <Label htmlFor="categoryId">Category</Label>
                    <SearchableSelect
                        id="categoryId"
                        value={selectedCategoryId || ""}
                        placeholder="Select category"
                        searchPlaceholder="Search categories..."
                        options={[
                            { value: "", label: "No category" },
                            ...categories.map((category) => ({ value: category.id, label: category.name })),
                        ]}
                        onValueChange={(value) => setValue("categoryId", value)}
                    />
                </div>

                <div className="space-y-2">
                    <Label htmlFor="supplierId">Supplier</Label>
                    <SearchableSelect
                        id="supplierId"
                        value={selectedSupplierId || ""}
                        placeholder="Select supplier"
                        searchPlaceholder="Search suppliers..."
                        options={[
                            { value: "", label: "No supplier" },
                            ...suppliers.map((supplier) => ({ value: supplier.id, label: supplier.name })),
                            { value: "other", label: "Other (Local / Manual)" },
                        ]}
                        onValueChange={(value) => {
                            setValue("supplierId", value);
                            if (value !== "other") setValue("supplierName", "");
                        }}
                    />
                    {selectedSupplierId === "other" && (
                        <div className="space-y-2">
                            <Label htmlFor="supplierName">Local supplier name *</Label>
                            <Input id="supplierName" {...register("supplierName")} />
                            {errors.supplierName && (
                                <p className="text-sm text-red-500">{errors.supplierName.message}</p>
                            )}
                        </div>
                    )}
                </div>

                <div className="space-y-2">
                    <Label htmlFor="warehouseId">Warehouse</Label>
                    <SearchableSelect
                        id="warehouseId"
                        disabled={Boolean(product)}
                        value={selectedWarehouseId || ""}
                        placeholder="Select warehouse"
                        searchPlaceholder="Search warehouses..."
                        options={[
                            { value: "", label: "No warehouse" },
                            ...warehouses.map((warehouse) => ({ value: warehouse.id, label: warehouse.name })),
                        ]}
                        onValueChange={(value) => setValue("warehouseId", value)}
                    />
                </div>

                <div className="space-y-2">
                    <Label htmlFor="purchasePrice">Purchase Price *</Label>
                    <Input
                        id="purchasePrice"
                        type="number"
                        step="0.01"
                        {...register("purchasePrice", { valueAsNumber: true })}
                    />
                    {errors.purchasePrice && (
                        <p className="text-sm text-red-500">{errors.purchasePrice.message}</p>
                    )}
                </div>

                <div className="space-y-2">
                    <Label htmlFor="sellingPrice">Selling Price *</Label>
                    <Input
                        id="sellingPrice"
                        type="number"
                        step="0.01"
                        {...register("sellingPrice", { valueAsNumber: true })}
                    />
                    {errors.sellingPrice && (
                        <p className="text-sm text-red-500">{errors.sellingPrice.message}</p>
                    )}
                </div>

                <div className="space-y-2">
                    <Label htmlFor="stockQuantity">Stock Quantity *</Label>
                    <Input
                        id="stockQuantity"
                        type="number"
                        step="any"
                        {...register("stockQuantity", { valueAsNumber: true })}
                        readOnly={Boolean(product)}
                    />
                    {product && <p className="text-xs text-muted-foreground">Use Inventory adjustments or warehouse transfers to change stock.</p>}
                    {errors.stockQuantity && (
                        <p className="text-sm text-red-500">{errors.stockQuantity.message}</p>
                    )}
                </div>

                <div className="space-y-2">
                    <Label htmlFor="minimumStock">Minimum Stock *</Label>
                    <Input
                        id="minimumStock"
                        type="number"
                        step="any"
                        {...register("minimumStock", { valueAsNumber: true })}
                    />
                    {errors.minimumStock && (
                        <p className="text-sm text-red-500">{errors.minimumStock.message}</p>
                    )}
                </div>

                <div className="sm:col-span-2 space-y-2">
                    <Label htmlFor="description">Description</Label>
                    <Textarea
                        id="description"
                        rows={3}
                        {...register("description")}
                    />
                </div>

                <div className="sm:col-span-2 space-y-2">
                    <Label htmlFor="imageUrl">Image</Label>
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                        <Input
                            id="imageFile"
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/gif"
                            disabled={uploading}
                            onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                try {
                                    setUploading(true);
                                    const body = new FormData();
                                    body.append("file", file);
                                    const res = await fetch("/api/upload", { method: "POST", body });
                                    const json = await res.json();
                                    if (!res.ok) throw new Error(json.error || "Upload failed");
                                    setValue("imageUrl", json.url, { shouldDirty: true });
                                } catch (err) {
                                    toast({
                                        title: "Upload failed",
                                        description: err instanceof Error ? err.message : "Could not upload image",
                                        variant: "destructive",
                                    });
                                } finally {
                                    setUploading(false);
                                    e.target.value = "";
                                }
                            }}
                        />
                        {imageUrl && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                                src={imageUrl}
                                alt="Product"
                                className="h-12 w-12 shrink-0 rounded border object-cover"
                            />
                        )}
                    </div>
                    <Input
                        id="imageUrl"
                        placeholder="...or paste an image URL"
                        {...register("imageUrl")}
                    />
                    {uploading && <p className="text-sm text-gray-500">Uploading...</p>}
                </div>
            </div>

            <div className="flex items-center space-x-2">
                <input
                    type="checkbox"
                    id="isActive"
                    {...register("isActive")}
                    className="h-4 w-4 rounded border-gray-300"
                />
                <Label htmlFor="isActive">Active</Label>
            </div>

            <div className="flex justify-end">
                <Button type="submit" disabled={loading} className="w-full sm:w-auto">
                    {loading ? "Saving..." : product ? "Update Product" : "Create Product"}
                </Button>
            </div>
        </form>
    );
}