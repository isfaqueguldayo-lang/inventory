"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/use-toast";
import { createcategory, updatecategory } from "@/actions/categories";

const FolderTreeSchema = z.object({
    name: z.string().min(2, "Name must be at least 2 characters"),
    description: z.string().optional(),
});

type FolderTreeFormData = z.infer<typeof FolderTreeSchema>;

interface FolderTreeFormProps {
    FolderTree?: any;
    onSuccess?: () => void;
}

export function FolderTreeForm({
    FolderTree,
    onSuccess,
}: FolderTreeFormProps) {
    const [loading, setLoading] = useState(false);

    const { toast } = useToast();

    const {
        register,
        handleSubmit,
        formState: { errors },
    } = useForm<FolderTreeFormData>({
        resolver: zodResolver(FolderTreeSchema),
        defaultValues: FolderTree || {
            name: "",
            description: "",
        },
    });

    const onSubmit = async (data: FolderTreeFormData) => {
        try {
            setLoading(true);

            if (FolderTree) {
                await updatecategory(FolderTree.id, data);

                toast({
                    title: "Success",
                    description: "Category updated successfully",
                });
            } else {
                await createcategory(data);

                toast({
                    title: "Success",
                    description: "Category created successfully",
                });
            }

            onSuccess?.();
        } catch (error) {
            toast({
                title: "Error",
                description: "Failed to save category",
                variant: "destructive",
            });
        } finally {
            setLoading(false);
        }
    };

    return (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-2">
                <Label htmlFor="name">Name *</Label>
                <Input id="name" {...register("name")} />
                {errors.name && (
                    <p className="text-sm text-red-500">
                        {errors.name.message}
                    </p>
                )}
            </div>

            <div className="space-y-2">
                <Label htmlFor="description">Description</Label>
                <Textarea
                    id="description"
                    rows={3}
                    {...register("description")}
                />
            </div>

            <div className="flex justify-end">
                <Button type="submit" disabled={loading}>
                    {loading
                        ? "Saving..."
                        : FolderTree
                            ? "Update"
                            : "Create"}
                </Button>
            </div>
        </form>
    );
}