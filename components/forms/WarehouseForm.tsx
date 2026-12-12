"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/use-toast";
import { createWarehouse, updateWarehouse } from "@/actions/warehouses";

const warehouseSchema = z.object({
    name: z.string().min(2, "Name must be at least 2 characters"),
    location: z.string().optional(),
    isActive: z.boolean().default(true),
});

type WarehouseFormData = z.infer<typeof warehouseSchema>;

interface WarehouseFormProps {
    warehouse?: any;
    onSuccess?: () => void;
}

export function WarehouseForm({ warehouse, onSuccess }: WarehouseFormProps) {
    const [loading, setLoading] = useState(false);

    const {
        register,
        handleSubmit,
        formState: { errors },
    } = useForm<z.input<typeof warehouseSchema>, unknown, WarehouseFormData>({
        resolver: zodResolver(warehouseSchema),
        defaultValues: warehouse || {
            name: "",
            location: "",
            isActive: true,
        },
    });

    const onSubmit = async (data: WarehouseFormData) => {
        try {
            setLoading(true);
            if (warehouse) {
                await updateWarehouse(warehouse.id, data);
                toast({
                    title: "Success",
                    description: "Warehouse updated successfully",
                });
            } else {
                await createWarehouse(data);
                toast({
                    title: "Success",
                    description: "Warehouse created successfully",
                });
            }
            onSuccess?.();
        } catch (error) {
            toast({
                title: "Error",
                description: "Failed to save warehouse",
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
                    <p className="text-sm text-red-500">{errors.name.message}</p>
                )}
            </div>

            <div className="space-y-2">
                <Label htmlFor="location">Location</Label>
                <Textarea id="location" rows={3} {...register("location")} />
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

            <div className="flex justify-end space-x-4">
                <Button type="submit" disabled={loading}>
                    {loading ? "Saving..." : warehouse ? "Update" : "Create"}
                </Button>
            </div>
        </form>
    );
}