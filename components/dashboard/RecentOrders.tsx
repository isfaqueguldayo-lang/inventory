import Link from "next/link";
import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";

type Order = {
    id: string;
    orderNumber: string;
    totalAmount: number | string;
    status: string;
    customer?: {
        id: string;
        name: string;
    } | null;
};

interface RecentOrdersProps {
    orders?: Order[];
}

export function RecentOrders({ orders = [] }: RecentOrdersProps) {
    return (
        <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-lg sm:text-xl">Recent Orders</CardTitle>
                <Link
                    href="/dashboard/orders"
                    className="text-sm text-blue-600 hover:underline"
                >
                    View all
                </Link>
            </CardHeader>

            <CardContent>
                {orders.length === 0 ? (
                    <p className="text-sm text-gray-500">
                        No recent orders found.
                    </p>
                ) : (
                    <div className="space-y-3">
                        {orders.map((order) => (
                            <div
                                key={order.id}
                                className="flex items-center justify-between border-b pb-3 rounded-md px-2 py-1 -mx-2"
                            >
                                <div className="min-w-0 pr-2">
                                    <Link href="/dashboard/orders" className="font-medium truncate hover:text-primary hover:underline">
                                        <h4>{order.orderNumber}</h4>
                                    </Link>

                                    <p className="text-sm text-gray-500 truncate">
                                        {order.customer ? (
                                            <Link href={`/dashboard/customers/${order.customer.id}`} className="hover:text-primary hover:underline">
                                                {order.customer.name}
                                            </Link>
                                        ) : "Walk-in Customer"}
                                    </p>
                                </div>

                                <div className="text-right shrink-0">
                                    <p className="font-semibold">
                                        Rs {Number(order.totalAmount).toFixed(2)}
                                    </p>

                                    <p className="text-xs capitalize text-gray-500">
                                        {order.status}
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}