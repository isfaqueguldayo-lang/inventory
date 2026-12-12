import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";

type Product = {
    id: string;
    name: string;
    stockQuantity: number;
    minimumStock: number;
};

interface LowStockAlertProps {
    products?: Product[];
}

export function LowStockAlert({
    products = [],
}: LowStockAlertProps) {
    return (
        <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-lg sm:text-xl">
                    <Link href="/dashboard/products?filter=low-stock" className="inline-flex items-center gap-1 hover:text-primary">
                        Low Stock Alert
                        <ArrowUpRight className="h-4 w-4" />
                    </Link>
                </CardTitle>
                <Link
                    href="/dashboard/products?filter=low-stock"
                    className="text-sm text-blue-600 hover:underline"
                >
                    View all
                </Link>
            </CardHeader>

            <CardContent>
                {products.length === 0 ? (
                    <p className="text-sm text-green-600">
                        🎉 All products are sufficiently stocked.
                    </p>
                ) : (
                    <div className="space-y-3">
                        {products.map((product) => (
                            <Link
                                key={product.id}
                                href={`/dashboard/products/${product.id}`}
                                className="flex items-center justify-between border-b pb-3 rounded-md px-2 py-1 -mx-2 hover:bg-muted/50 transition-colors"
                            >
                                <div>
                                    <h4 className="font-medium">
                                        {product.name}
                                    </h4>

                                    <p className="text-sm text-gray-500">
                                        Minimum: {product.minimumStock}
                                    </p>
                                </div>

                                <div className="text-right">
                                    <span className="font-bold text-red-600">
                                        {product.stockQuantity}
                                    </span>
                                </div>
                            </Link>
                        ))}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}