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

import { createCustomer, updateCustomer } from "@/actions/customers";

const customerSchema = z.object({
    name: z.string().min(2, "Name must be at least 2 characters"),
    email: z.string().email("Invalid email").or(z.literal("")),
    phone: z.string().optional(),
    city: z.string().optional(),
    address: z.string().optional(),
});

type CustomerFormData = z.infer<typeof customerSchema>;

interface CustomerFormProps {
    customer?: {
        id: string;
        name: string;
        email: string | null;
        phone: string | null;
        city: string | null;
        address: string | null;
    } | null;
    onSuccess?: () => void;
}

export function CustomerForm({
    customer,
    onSuccess,
}: CustomerFormProps) {

    const { toast } = useToast();

    const [loading, setLoading] = useState(false);

    const {
        register,
        handleSubmit,
        formState: { errors },
    } = useForm<CustomerFormData>({
        resolver: zodResolver(customerSchema),
        defaultValues: customer
            ? {
                name: customer.name,
                email: customer.email ?? "",
                phone: customer.phone ?? "",
                city: customer.city ?? "",
                address: customer.address ?? "",
            }
            : {
                name: "",
                email: "",
                phone: "",
                city: "",
                address: "",
            },
    });

    const onSubmit = async (data: CustomerFormData) => {
        try {
            setLoading(true);

            if (customer) {
                await updateCustomer(customer.id, data);

                toast({
                    title: "Success",
                    description: "Customer updated successfully",
                });
            } else {
                await createCustomer(data);

                toast({
                    title: "Success",
                    description: "Customer created successfully",
                });
            }

            onSuccess?.();
        } catch {
            toast({
                title: "Error",
                description: "Failed to save customer",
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
                <Label htmlFor="email">Email (optional)</Label>
                <Input
                    id="email"
                    type="email"
                    {...register("email")}
                />
                {errors.email && (
                    <p className="text-sm text-red-500">
                        {errors.email.message}
                    </p>
                )}
            </div>

            <div className="space-y-2">
                <Label htmlFor="phone">Phone</Label>
                <Input id="phone" {...register("phone")} />
            </div>

            <div className="space-y-2">
                <Label htmlFor="city">City</Label>
                <Input id="city" {...register("city")} />
            </div>

            <div className="space-y-2">
                <Label htmlFor="address">Address</Label>
                <Textarea
                    id="address"
                    rows={3}
                    {...register("address")}
                />
            </div>

            <div className="flex justify-end">
                <Button type="submit" disabled={loading}>
                    {loading
                        ? "Saving..."
                        : customer
                            ? "Update"
                            : "Create"}
                </Button>
            </div>
        </form>
    );
}