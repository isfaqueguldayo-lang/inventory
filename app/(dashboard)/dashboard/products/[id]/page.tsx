"use client";

import { useState, useEffect, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Edit, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/components/ui/use-toast";
import { ProductForm } from "@/components/forms/ProductForm";
import { ProductCodes } from "@/components/products/ProductCodes";
import { getProduct, deleteProduct } from "@/actions/products";
import { Product } from "@/types/product";

export default function ProductDetailPage() {
    const { toast } = useToast();
    const router = useRouter();
    const params = useParams<{ id: string }>();
    const productId = params.id;

    const [product, setProduct] = useState<Product | null>(null);
    const [loading, setLoading] = useState(true);
    const [isEditOpen, setIsEditOpen] = useState(false);
    const [isDeleteOpen, setIsDeleteOpen] = useState(false);

    const loadProduct = useCallback(() => getProduct(productId), [productId]);

    const fetchProduct = useCallback(async () => {
        try {
            const data = await loadProduct();
            setProduct(data);
        } catch (error) {
            console.error("Failed to load product:", error);
            toast({
                title: "Error",
                description: "Failed to load product",
                variant: "destructive",
            });
            router.push("/dashboard/products");
        } finally {
            setLoading(false);
        }
    }, [loadProduct, router, toast]);

    useEffect(() => {
        let cancelled = false;
        loadProduct()
            .then((data) => {
                if (!cancelled) setProduct(data);
            })
            .catch((error: unknown) => {
                if (cancelled) return;
                console.error("Failed to load product:", error);
                toast({
                    title: "Error",
                    description: "Failed to load product",
                    variant: "destructive",
                });
                router.push("/dashboard/products");
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [loadProduct, router, toast]);

    const handleDelete = async () => {
        try {
            await deleteProduct(productId);
            toast({
                title: "Success",
                description: "Product deleted successfully",
            });
            router.push("/dashboard/products");
        } catch (error) {
            console.error("Failed to delete product:", error);
            toast({
                title: "Error",
                description: "Failed to delete product",
                variant: "destructive",
            });
        } finally {
            setIsDeleteOpen(false);
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
            </div>
        );
    }

    if (!product) {
        return null;
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3 sm:gap-4">
                    <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => router.push("/dashboard/products")}
                    >
                        <ArrowLeft className="h-4 w-4" />
                    </Button>
                    <div>
                        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                            {product.name}
                        </h1>
                        <p className="text-sm sm:text-base text-gray-500 dark:text-gray-400">
                            SKU: {product.sku}
                        </p>
                    </div>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:flex">
                    <Button variant="outline" className="flex-1 sm:flex-initial" onClick={() => setIsEditOpen(true)}>
                        <Edit className="h-4 w-4 mr-2" />
                        Edit
                    </Button>
                    <Button variant="destructive" className="flex-1 sm:flex-initial" onClick={() => setIsDeleteOpen(true)}>
                        <Trash2 className="h-4 w-4 mr-2" />
                        Delete
                    </Button>
                </div>
            </div>

            <div className="grid gap-6 xl:grid-cols-3">
                <Card className="xl:col-span-2">
                    <CardHeader>
                        <CardTitle>Product Information</CardTitle>
                    </CardHeader>
                    <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <p className="text-sm text-gray-500">Barcode</p>
                            <p className="font-medium">{product.barcode || "-"}</p>
                        </div>
                        <div>
                            <p className="text-sm text-gray-500">Category</p>
                            <p className="font-medium">{product.category?.name || "-"}</p>
                        </div>
                        <div>
                            <p className="text-sm text-gray-500">Supplier</p>
                            <p className="font-medium">{product.supplier?.name || product.supplierName || "-"}</p>
                        </div>
                        <div>
                            <p className="text-sm text-gray-500">Warehouse</p>
                            <p className="font-medium">{product.warehouse?.name || "-"}</p>
                        </div>
                        <div className="sm:col-span-2">
                            <p className="text-sm text-gray-500">Stock by Warehouse</p>
                            {product.warehouseStocks?.length ? (
                                <ul className="mt-1 space-y-1">
                                    {product.warehouseStocks.map((stock) => (
                                        <li key={stock.warehouseId} className="flex justify-between gap-4 text-sm">
                                            <span>{stock.warehouse.name}</span>
                                            <span className="font-medium">{stock.quantity}</span>
                                        </li>
                                    ))}
                                </ul>
                            ) : <p className="font-medium">No warehouse stock breakdown recorded</p>}
                        </div>
                        <div>
                            <p className="text-sm text-gray-500">Purchase Price</p>
                            <p className="font-medium">
                                Rs {Number(product.purchasePrice).toFixed(2)}
                            </p>
                        </div>
                        <div>
                            <p className="text-sm text-gray-500">Selling Price</p>
                            <p className="font-medium">
                                Rs {Number(product.sellingPrice).toFixed(2)}
                            </p>
                        </div>
                        <div className="sm:col-span-2">
                            <p className="text-sm text-gray-500">Description</p>
                            <p className="font-medium">{product.description || "-"}</p>
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>Stock</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div>
                            <p className="text-sm text-gray-500">Current Stock</p>
                            <p
                                className={`text-2xl font-bold ${
                                    product.stockQuantity <= product.minimumStock
                                        ? "text-red-500"
                                        : ""
                                }`}
                            >
                                {product.stockQuantity}
                            </p>
                        </div>
                        <div>
                            <p className="text-sm text-gray-500">Minimum Stock</p>
                            <p className="font-medium">{product.minimumStock}</p>
                        </div>
                        <div>
                            <p className="text-sm text-gray-500">Status</p>
                            <Badge variant={product.isActive ? "default" : "secondary"}>
                                {product.isActive ? "Active" : "Inactive"}
                            </Badge>
                        </div>
                    </CardContent>
                </Card>
            </div>

            <ProductCodes code={product.barcode || product.sku} />

            <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
                <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>Edit Product</DialogTitle>
                        <DialogDescription>Update product information</DialogDescription>
                    </DialogHeader>
                    <ProductForm
                        product={product}
                        onSuccess={() => {
                            setIsEditOpen(false);
                            setLoading(true);
                            fetchProduct();
                        }}
                    />
                </DialogContent>
            </Dialog>

            <Dialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Delete Product</DialogTitle>
                        <DialogDescription>
                            Are you sure you want to delete this product? This action
                            cannot be undone.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsDeleteOpen(false)}>
                            Cancel
                        </Button>
                        <Button variant="destructive" onClick={handleDelete}>
                            Delete
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
