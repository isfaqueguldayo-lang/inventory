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
import { useToast } from "@/components/ui/use-toast";
import { FolderTreeForm } from "@/components/forms/CategoryForm";
import { deletecategory } from "@/actions/categories";
import { ListQueryControls } from "@/components/lists/ListQueryControls";

interface CategoriesPageClientProps {
    categories: CategoryRow[];
    page: number;
    pageCount: number;
    totalCount: number;
    search: string;
}

interface CategoryRow {
    id: string;
    name: string;
    description: string | null;
    _count: { products: number };
}

export function CategoriesPageClient({ categories, page, pageCount, totalCount, search }: CategoriesPageClientProps) {
    const { toast } = useToast();
    const router = useRouter();
    const [selectedFolderTree, setSelectedFolderTree] = useState<CategoryRow | null>(null);
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

    const handleDelete = async (id: string) => {
        try {
            await deletecategory(id);

            toast({
                title: "Success",
                description: "category deleted successfully",
            });

            router.refresh();
            setIsDeleteDialogOpen(false);
        } catch {
            toast({
                title: "Error",
                description: "Failed to delete category",
            });
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                        Categories
                    </h1>
                    <p className="text-sm sm:text-base text-gray-500 dark:text-gray-400">
                        Manage product Categories
                    </p>
                </div>

                <Button
                    className="w-full sm:w-auto"
                    onClick={() => {
                        setSelectedFolderTree(null);
                        setIsDialogOpen(true);
                    }}
                >
                    <Plus className="h-4 w-4 mr-2" />
                    Add Category
                </Button>
            </div>

            <ListQueryControls basePath="/dashboard/categories" page={page} pageCount={pageCount} totalCount={totalCount} search={search} noun="categories" />

            <div className="space-y-3 xl:hidden">
                {categories.map((category) => (
                    <article key={category.id} className="space-y-3 rounded-xl border bg-card p-4">
                        <div className="min-w-0">
                            <p className="break-words font-semibold">{category.name}</p>
                            <p className="mt-1 break-words text-sm text-muted-foreground">
                                {category.description || "No description"}
                            </p>
                        </div>
                        <div className="flex items-center justify-between gap-3 border-t pt-3 text-sm">
                            <span className="text-muted-foreground">Products</span>
                            <span className="font-medium">{category._count?.products || 0}</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <Button
                                variant="outline"
                                className="w-full"
                                onClick={() => {
                                    setSelectedFolderTree(category);
                                    setIsDialogOpen(true);
                                }}
                            >
                                <Edit className="mr-2 h-4 w-4" />Edit
                            </Button>
                            <Button
                                variant="outline"
                                className="w-full text-red-600"
                                onClick={() => {
                                    setSelectedFolderTree(category);
                                    setIsDeleteDialogOpen(true);
                                }}
                            >
                                <Trash2 className="mr-2 h-4 w-4" />Delete
                            </Button>
                        </div>
                    </article>
                ))}
                {categories.length === 0 && (
                    <div className="rounded-lg border p-6 text-center text-sm text-muted-foreground">
                        No categories match your search.
                    </div>
                )}
            </div>

            <div className="hidden rounded-lg border bg-card xl:block">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Name</TableHead>
                            <TableHead>Description</TableHead>
                            <TableHead>Products</TableHead>
                            <TableHead className="text-right">
                                Actions
                            </TableHead>
                        </TableRow>
                    </TableHeader>

                    <TableBody>
                        {categories.map((FolderTree) => (
                            <TableRow key={FolderTree.id}>
                                <TableCell className="font-medium whitespace-nowrap">
                                    {FolderTree.name}
                                </TableCell>

                                <TableCell>
                                    {FolderTree.description || "-"}
                                </TableCell>

                                <TableCell>
                                    {FolderTree._count?.products || 0}
                                </TableCell>

                                <TableCell className="text-right whitespace-nowrap">
                                    <div className="inline-flex items-center justify-end gap-1">
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            className="h-8 px-2"
                                            onClick={() => {
                                                setSelectedFolderTree(FolderTree);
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
                                                setSelectedFolderTree(FolderTree);
                                                setIsDeleteDialogOpen(true);
                                            }}
                                        >
                                            <Trash2 className="h-4 w-4 text-red-500" />
                                        </Button>
                                    </div>
                                </TableCell>
                            </TableRow>
                        ))}
                        {categories.length === 0 && (
                            <TableRow><TableCell colSpan={4} className="h-24 text-center text-muted-foreground">No categories match your search.</TableCell></TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>

            <Dialog
                open={isDialogOpen}
                onOpenChange={setIsDialogOpen}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            {selectedFolderTree
                                ? "Edit catagory"
                                : "Add catagory"}
                        </DialogTitle>

                        <DialogDescription>
                            {selectedFolderTree
                                ? "Update catagory information"
                                : "Create a new category"}
                        </DialogDescription>
                    </DialogHeader>

                    <FolderTreeForm
                        FolderTree={selectedFolderTree}
                        onSuccess={() => {
                            setIsDialogOpen(false);
                            router.refresh();
                        }}
                    />
                </DialogContent>
            </Dialog>

            <Dialog
                open={isDeleteDialogOpen}
                onOpenChange={setIsDeleteDialogOpen}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Delete Category</DialogTitle>

                        <DialogDescription>
                            Are you sure you want to delete this Category?
                            This action cannot be undone.
                        </DialogDescription>
                    </DialogHeader>

                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() =>
                                setIsDeleteDialogOpen(false)
                            }
                        >
                            Cancel
                        </Button>

                        <Button
                            variant="destructive"
                            onClick={() =>
                                selectedFolderTree &&
                                handleDelete(selectedFolderTree.id)
                            }
                        >
                            Delete
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}