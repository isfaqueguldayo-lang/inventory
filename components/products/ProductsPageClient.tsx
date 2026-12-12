"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Search, Edit, Trash2 } from "lucide-react";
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
import { useToast } from "@/components/ui/use-toast";
import { ProductForm } from "@/components/forms/ProductForm";
import { deleteProduct } from "@/actions/products";
import { Product } from "@/types/product";

interface ProductsPageClientProps {
    products: Product[];
    page: number;
    pageCount: number;
    totalCount: number;
    search: string;
    lowStockOnly: boolean;
    canManageProducts: boolean;
    canDeleteProducts: boolean;
}

export function ProductsPageClient({
    products,
    page,
    pageCount,
    totalCount,
    search,
    lowStockOnly,
    canManageProducts,
    canDeleteProducts,
}: ProductsPageClientProps) {
    const { toast } = useToast();
    const router = useRouter();
    const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

    const pageHref = (nextPage: number) => {
        const params = new URLSearchParams();
        params.set("page", String(nextPage));
        if (search) params.set("q", search);
        if (lowStockOnly) params.set("filter", "low-stock");
        return `/dashboard/products?${params.toString()}`;
    };

    const filterHref = () => {
        const params = new URLSearchParams();
        if (search) params.set("q", search);
        if (!lowStockOnly) params.set("filter", "low-stock");
        const query = params.toString();
        return query ? `/dashboard/products?${query}` : "/dashboard/products";
    };

    const handleDelete = async () => {
        if (!selectedProduct) return;
        try {
            await deleteProduct(selectedProduct.id);
            toast({
                title: "Success",
                description: "Product deleted successfully",
            });
            setIsDeleteDialogOpen(false);
            setSelectedProduct(null);
            router.refresh();
        } catch (error) {
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to delete product",
                variant: "destructive",
            });
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                        {lowStockOnly ? "Low Stock Products" : "Products"}
                    </h1>
                    <p className="text-sm sm:text-base text-gray-500 dark:text-gray-400">
                        {lowStockOnly ? "Active products at or below their minimum stock level" : "Manage your product inventory"}
                    </p>
                </div>
                {canManageProducts && (
                    <Button asChild className="w-full sm:w-auto">
                        <Link href="/dashboard/products/new">
                            <Plus className="h-4 w-4 mr-2" />
                            Add Product
                        </Link>
                    </Button>
                )}
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <form action="/dashboard/products" method="GET" className="flex min-w-0 flex-1 gap-2">
                    {lowStockOnly && <input type="hidden" name="filter" value="low-stock" />}
                    <div className="relative min-w-0 flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-500" />
                        <Input
                            name="q"
                            placeholder="Search products..."
                            defaultValue={search}
                            className="pl-10"
                        />
                    </div>
                    <Button type="submit" variant="outline">Search</Button>
                </form>
                <Button asChild variant={lowStockOnly ? "default" : "outline"}>
                    <Link href={filterHref()}>
                        {lowStockOnly ? "Low stock" : "Low stock only"}
                    </Link>
                </Button>
            </div>

            <div className="space-y-3 xl:hidden">
                {products.map((product) => (
                    <article key={product.id} className="space-y-3 rounded-xl border bg-card p-4">
                        <div className="flex min-w-0 items-start justify-between gap-3">
                            <div className="min-w-0">
                                <Link
                                    href={`/dashboard/products/${product.id}`}
                                    className="break-words font-semibold hover:text-primary hover:underline"
                                >
                                    {product.name}
                                </Link>
                                <p className="break-all text-xs text-muted-foreground">{product.sku}</p>
                                <p className="mt-1 break-words text-sm text-muted-foreground">{product.category?.name || "Uncategorized"}</p>
                            </div>
                            <Badge variant={product.isActive ? "default" : "secondary"} className="shrink-0">
                                {product.isActive ? "Active" : "Inactive"}
                            </Badge>
                        </div>
                        <div className="grid grid-cols-2 gap-3 border-t pt-3 text-sm">
                            <div>
                                <p className="text-xs text-muted-foreground">Selling price</p>
                                <p className="font-semibold">Rs {product.sellingPrice.toFixed(2)}</p>
                            </div>
                            <div>
                                <p className="text-xs text-muted-foreground">Stock</p>
                                <p className={product.stockQuantity <= product.minimumStock ? "font-semibold text-red-500" : "font-medium"}>
                                    {product.stockQuantity}
                                </p>
                            </div>
                            {lowStockOnly && (
                                <div>
                                    <p className="text-xs text-muted-foreground">Minimum stock</p>
                                    <p className="font-medium">{product.minimumStock}</p>
                                </div>
                            )}
                        </div>
                        {(canManageProducts || canDeleteProducts) && (
                            <div className="grid grid-cols-2 gap-2">
                                {canManageProducts && (
                                    <Button
                                        variant="outline"
                                        className="w-full"
                                        onClick={() => {
                                            setSelectedProduct(product);
                                            setIsDialogOpen(true);
                                        }}
                                    >
                                        <Edit className="mr-2 h-4 w-4" />Edit
                                    </Button>
                                )}
                                {canDeleteProducts && (
                                    <Button
                                        variant="outline"
                                        className="w-full text-red-600"
                                        onClick={() => {
                                            setSelectedProduct(product);
                                            setIsDeleteDialogOpen(true);
                                        }}
                                    >
                                        <Trash2 className="mr-2 h-4 w-4" />Delete
                                    </Button>
                                )}
                            </div>
                        )}
                    </article>
                ))}
                {products.length === 0 && (
                    <div className="rounded-lg border p-6 text-center text-sm text-muted-foreground">
                        No products match these filters.
                    </div>
                )}
            </div>

            <div className="hidden rounded-lg border xl:block">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Name</TableHead>
                            <TableHead>SKU</TableHead>
                            <TableHead>Category</TableHead>
                            <TableHead>Price</TableHead>
                            <TableHead>Stock</TableHead>
                            {lowStockOnly && <TableHead>Minimum</TableHead>}
                            <TableHead>Status</TableHead>
                            {(canManageProducts || canDeleteProducts) && <TableHead className="text-right">Actions</TableHead>}
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {products.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={(lowStockOnly ? 1 : 0) + (canManageProducts || canDeleteProducts ? 7 : 6)} className="h-24 text-center text-muted-foreground">
                                    No products match these filters.
                                </TableCell>
                            </TableRow>
                        ) : products.map((product) => (
                            <TableRow key={product.id}>
                                <TableCell className="font-medium">
                                    <Link
                                        href={`/dashboard/products/${product.id}`}
                                        className="hover:underline hover:text-blue-600"
                                    >
                                        {product.name}
                                    </Link>
                                </TableCell>
                                <TableCell>{product.sku}</TableCell>
                                <TableCell>{product.category?.name || "-"}</TableCell>
                                <TableCell>Rs {product.sellingPrice.toFixed(2)}</TableCell>
                                <TableCell>
                                    <span className={
                                        product.stockQuantity <= product.minimumStock
                                            ? "text-red-500 font-medium"
                                            : ""
                                    }>
                                        {product.stockQuantity}
                                    </span>
                                </TableCell>
                                {lowStockOnly && <TableCell>{product.minimumStock}</TableCell>}
                                <TableCell>
                                    <Badge variant={product.isActive ? "default" : "secondary"}>
                                        {product.isActive ? "Active" : "Inactive"}
                                    </Badge>
                                </TableCell>
                                {(canManageProducts || canDeleteProducts) && <TableCell className="text-right whitespace-nowrap">
                                    {canManageProducts && <Button
                                        variant="ghost"
                                        size="sm"
                                        aria-label={`Edit ${product.name}`}
                                        onClick={() => {
                                            setSelectedProduct(product);
                                            setIsDialogOpen(true);
                                        }}
                                    >
                                        <Edit className="h-4 w-4" />
                                    </Button>}
                                    {canDeleteProducts && <Button
                                        variant="ghost"
                                        size="sm"
                                        aria-label={`Delete ${product.name}`}
                                        onClick={() => {
                                            setSelectedProduct(product);
                                            setIsDeleteDialogOpen(true);
                                        }}
                                    >
                                        <Trash2 className="h-4 w-4 text-red-500" />
                                    </Button>}
                                </TableCell>}
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-muted-foreground">
                    {totalCount === 0
                        ? "No products"
                        : `Showing ${(page - 1) * 20 + 1}-${Math.min(page * 20, totalCount)} of ${totalCount} products`}
                </p>
                <div className="flex items-center gap-2">
                    {page <= 1 ? (
                        <Button variant="outline" size="sm" disabled>
                            Previous
                        </Button>
                    ) : (
                        <Button asChild variant="outline" size="sm">
                            <Link href={pageHref(page - 1)}>Previous</Link>
                        </Button>
                    )}
                    <span className="text-sm text-muted-foreground">
                        Page {page} of {pageCount}
                    </span>
                    {page >= pageCount ? (
                        <Button variant="outline" size="sm" disabled>
                            Next
                        </Button>
                    ) : (
                        <Button asChild variant="outline" size="sm">
                            <Link href={pageHref(page + 1)}>Next</Link>
                        </Button>
                    )}
                </div>
            </div>

            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>Edit Product</DialogTitle>
                        <DialogDescription>Update product information</DialogDescription>
                    </DialogHeader>
                    {selectedProduct && (
                        <ProductForm
                            product={selectedProduct}
                            onSuccess={() => {
                                setIsDialogOpen(false);
                                router.refresh();
                            }}
                        />
                    )}
                </DialogContent>
            </Dialog>

            <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Delete Product</DialogTitle>
                        <DialogDescription>
                            Are you sure you want to delete this product? This action cannot be undone.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsDeleteDialogOpen(false)}>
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
