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
import { createSupplier, updateSupplier } from "@/actions/suppliers";

const supplierSchema = z.object({
    name: z.string().min(2, "Name must be at least 2 characters"),
    email: z.string().email("Invalid email").optional().or(z.literal("")),
    phone: z.string().optional(),
    address: z.string().optional(),
    company: z.string().optional(),
});

type SupplierFormData = z.infer<typeof supplierSchema>;

interface SupplierFormProps {
    supplier?: any;
    onSuccess?: () => void;
}

export function SupplierForm({ supplier, onSuccess }: SupplierFormProps) {
    const [loading, setLoading] = useState(false);

    const {
        register,
        handleSubmit,
        formState: { errors },
    } = useForm<SupplierFormData>({
        resolver: zodResolver(supplierSchema),
        defaultValues: supplier || {
            name: "",
            email: "",
            phone: "",
            address: "",
            company: "",
        },
    });

    const onSubmit = async (data: SupplierFormData) => {
        try {
            setLoading(true);
            if (supplier) {
                await updateSupplier(supplier.id, data);
                toast({
                    title: "Success",
                    description: "Supplier updated successfully",
                });
            } else {
                await createSupplier(data);
                toast({
                    title: "Success",
                    description: "Supplier created successfully",
                });
            }
            onSuccess?.();
        } catch (error) {
            toast({
                title: "Error",
                description: "Failed to save supplier",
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
                <Label htmlFor="company">Company</Label>
                <Input id="company" {...register("company")} />
            </div>

            <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" {...register("email")} />
                {errors.email && (
                    <p className="text-sm text-red-500">{errors.email.message}</p>
                )}
            </div>

            <div className="space-y-2">
                <Label htmlFor="phone">Phone</Label>
                <Input id="phone" {...register("phone")} />
            </div>

            <div className="space-y-2">
                <Label htmlFor="address">Address</Label>
                <Textarea id="address" rows={3} {...register("address")} />
            </div>

            <div className="flex justify-end space-x-4">
                <Button type="submit" disabled={loading}>
                    {loading ? "Saving..." : supplier ? "Update" : "Create"}
                </Button>
            </div>
        </form>
    );
}