"use client";

import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/components/ui/use-toast";
import { createProduct, updateProduct } from "@/actions/products";
import { getcategories } from "@/actions/categories";
import { getSuppliers } from "@/actions/suppliers";
import { getWarehouses } from "@/actions/warehouses";
import { Product } from "@/types/product";

const productSchema = z.object({
    name: z.string().min(2, "Name must be at least 2 characters"),
    sku: z.string().min(1, "SKU is required"),
    barcode: z.string().optional(),
    categoryId: z.string().optional(),
    supplierId: z.string().optional(),
    purchasePrice: z.number().min(0, "Purchase price must be positive"),
    sellingPrice: z.number().min(0, "Selling price must be positive"),
    stockQuantity: z.number().min(0, "Stock quantity must be positive"),
    minimumStock: z.number().min(0, "Minimum stock must be positive"),
    description: z.string().optional(),
    imageUrl: z.string().optional(),
    warehouseId: z.string().optional(),
    isActive: z.boolean().default(true),
});

type ProductFormData = z.infer<typeof productSchema>;

interface ProductFormProps {
    product?: Product;
    onSuccess?: () => void;
}

export function ProductForm({ product, onSuccess }: ProductFormProps) {
    const { toast } = useToast();
    const [loading, setLoading] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [categories, setCategories] = useState<any[]>([]);
    const [suppliers, setSuppliers] = useState<any[]>([]);
    const [warehouses, setWarehouses] = useState<any[]>([]);

    const {
        register,
        handleSubmit,
        setValue,
        watch,
        formState: { errors },
    } = useForm<z.input<typeof productSchema>, unknown, ProductFormData>({
        resolver: zodResolver(productSchema),
        defaultValues: product
            ? {
                name: product.name,
                sku: product.sku,
                barcode: product.barcode || "",
                categoryId: product.categoryId || "",
                supplierId: product.supplierId || "",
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
                    <Input id="sku" {...register("sku")} />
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
                    <Select
                        onValueChange={(value) => setValue("categoryId", value)}
                        value={watch("categoryId") || ""}
                    >
                        <SelectTrigger className="w-full">
                            <SelectValue placeholder="Select category" />
                        </SelectTrigger>
                        <SelectContent>
                            {categories.map((category) => (
                                <SelectItem key={category.id} value={category.id}>
                                    {category.name}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>

                <div className="space-y-2">
                    <Label htmlFor="supplierId">Supplier</Label>
                    <Select
                        onValueChange={(value) => setValue("supplierId", value)}
                        value={watch("supplierId") || ""}
                    >
                        <SelectTrigger className="w-full">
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

                <div className="space-y-2">
                    <Label htmlFor="warehouseId">Warehouse</Label>
                    <Select
                        disabled={Boolean(product)}
                        onValueChange={(value) => setValue("warehouseId", value)}
                        value={watch("warehouseId") || ""}
                    >
                        <SelectTrigger className="w-full">
                            <SelectValue placeholder="Select warehouse" />
                        </SelectTrigger>
                        <SelectContent>
                            {warehouses.map((warehouse) => (
                                <SelectItem key={warehouse.id} value={warehouse.id}>
                                    {warehouse.name}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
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
                        {watch("imageUrl") && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                                src={watch("imageUrl") as string}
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