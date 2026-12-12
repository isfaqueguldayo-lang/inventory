"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import { ProductForm } from "@/components/forms/ProductForm";

export default function NewProductPage() {
    const router = useRouter();

    return (
        <div className="space-y-6">
            <div className="flex items-center gap-4">
                <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => router.push("/dashboard/products")}
                >
                    <ArrowLeft className="h-4 w-4" />
                </Button>
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">Add Product</h1>
                    <p className="text-gray-500 dark:text-gray-400">
                        Create a new product in your inventory
                    </p>
                </div>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>Product Details</CardTitle>
                    <CardDescription>
                        Fill in the information below to add a new product
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <ProductForm
                        onSuccess={() => router.push("/dashboard/products")}
                    />
                </CardContent>
            </Card>
        </div>
    );
}
