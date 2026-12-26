"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Plus, Eye, Printer } from "lucide-react";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/use-toast";
import { OrderForm } from "@/components/forms/OrderForm";
import { updateOrderStatus } from "@/actions/orders";
import { ReceiptButtons } from "@/components/receipt/ReceiptButtons";
import { getSavedReceiptWidth, printReceipt, type ReceiptShop } from "@/lib/receipt";
import { ListQueryControls } from "@/components/lists/ListQueryControls";

interface OrdersPageClientProps {
    orders: OrderRecord[];
    page: number;
    pageCount: number;
    totalCount: number;
    search: string;
    shopSettings: ReceiptShop;
    canCreateOrders: boolean;
    canProgressOrders: boolean;
    canCancelOrders: boolean;
}

interface OrderRecord {
    id: string;
    orderNumber: string;
    totalAmount: number;
    paidAmount: number;
    remainingBalance: number;
    taxAmount: number;
    discountAmount: number;
    priceAdjustment: number;
    commissionRate: number | null;
    commissionAmount: number;
    status: string;
    orderDate: Date | string | null;
    customer: { id: string; name: string } | null;
    items: {
        id: string;
        quantity: number;
        unitPrice: number;
        baseUnitPrice: number | null;
        priceAdjustment: number;
        totalPrice: number;
        product: {
            id: string;
            name: string;
            sku: string;
            purchasePrice: number;
            sellingPrice: number;
        } | null;
    }[];
}

export function OrdersPageClient({
    orders,
    page,
    pageCount,
    totalCount,
    search,
    shopSettings,
    canCreateOrders,
    canProgressOrders,
    canCancelOrders,
}: OrdersPageClientProps) {
    const router = useRouter();
    const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [isViewDialogOpen, setIsViewDialogOpen] = useState(false);

    const handleUpdateStatus = async (id: string, status: string) => {
        try {
            await updateOrderStatus(id, status);
            toast({
                title: "Success",
                description: "Order status updated",
            });
            router.refresh();
        } catch (error) {
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to update order status",
                variant: "destructive",
            });
        }
    };

    const getStatusColor = (status: string) => {
        switch (status) {
            case "pending":
                return "warning";
            case "processing":
                return "info";
            case "completed":
                return "success";
            case "cancelled":
                return "destructive";
            default:
                return "secondary";
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Orders</h1>
                    <p className="text-sm sm:text-base text-gray-500 dark:text-gray-400">
                        Manage customer orders
                    </p>
                </div>
                {canCreateOrders && <Button
                    className="w-full sm:w-auto"
                    onClick={() => {
                        setSelectedOrder(null);
                        setIsDialogOpen(true);
                    }}
                >
                    <Plus className="h-4 w-4 mr-2" />
                    Create Order
                </Button>}
            </div>

            <ListQueryControls
                basePath="/dashboard/orders"
                page={page}
                pageCount={pageCount}
                totalCount={totalCount}
                search={search}
                noun="orders"
            />

            {/* Mobile Card View */}
            <div className="space-y-3 xl:hidden">
                {orders.length === 0 ? (
                    <div className="border rounded-lg p-6 text-center text-sm text-gray-500">
                        No orders found.
                    </div>
                ) : (
                    orders.map((order) => (
                        <div key={order.id} className="border rounded-lg bg-card p-4 space-y-3">
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <p className="font-semibold text-sm truncate">{order.orderNumber}</p>
                                    <p className="text-xs text-gray-500">
                                        {order.customer ? (
                                            <Link href={`/dashboard/customers/${order.customer.id}`} className="hover:text-primary hover:underline">
                                                {order.customer.name}
                                            </Link>
                                        ) : "Guest"} • {order.orderDate ? new Date(order.orderDate).toLocaleDateString() : "-"}
                                    </p>
                                </div>
                                <Badge variant={getStatusColor(order.status)} className="shrink-0">
                                    {order.status}
                                </Badge>
                            </div>
                            <div className="flex items-center justify-between border-t pt-2.5">
                                <div>
                                    <p className="font-bold text-base">Rs {order.totalAmount.toFixed(2)}</p>
                                    <p className={`text-xs ${order.remainingBalance > 0 ? "text-red-600" : "text-emerald-600"}`}>
                                        Remaining Balance: Rs {order.remainingBalance.toFixed(2)}
                                    </p>
                                </div>
                                <div className="flex flex-wrap items-center justify-end gap-1">
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        className="h-8 px-2"
                                        onClick={() => {
                                            setSelectedOrder(order);
                                            setIsViewDialogOpen(true);
                                        }}
                                        aria-label="View order"
                                    >
                                        <Eye className="h-4 w-4" />
                                    </Button>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        className="h-8 px-2"
                                        title="Print receipt"
                                        onClick={() => printReceipt(order, getSavedReceiptWidth(), shopSettings)}
                                        aria-label="Print receipt"
                                    >
                                        <Printer className="h-4 w-4" />
                                    </Button>
                                    {canProgressOrders && order.status !== "completed" && order.status !== "cancelled" && (
                                        <>
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                className="h-8 px-2 text-xs"
                                                onClick={() => handleUpdateStatus(order.id, "processing")}
                                            >
                                                Process
                                            </Button>
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                className="h-8 px-2 text-xs"
                                                onClick={() => handleUpdateStatus(order.id, "completed")}
                                            >
                                                Complete
                                            </Button>
                                        </>
                                    )}
                                    {canCancelOrders && order.status === "pending" && (
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            className="h-8 px-2 text-xs text-red-500"
                                            onClick={() => handleUpdateStatus(order.id, "cancelled")}
                                        >
                                            Cancel
                                        </Button>
                                    )}
                                </div>
                            </div>
                        </div>
                    ))
                )}
            </div>

            {/* Desktop Table View */}
            <div className="hidden rounded-lg border bg-card xl:block">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Order #</TableHead>
                            <TableHead>Customer</TableHead>
                            <TableHead>Date</TableHead>
                            <TableHead>Total</TableHead>
                            <TableHead>Remaining Balance</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {orders.map((order) => (
                            <TableRow key={order.id}>
                                <TableCell className="font-medium whitespace-nowrap">{order.orderNumber}</TableCell>
                                <TableCell>
                                    {order.customer ? (
                                        <Link href={`/dashboard/customers/${order.customer.id}`} className="hover:text-primary hover:underline">
                                            {order.customer.name}
                                        </Link>
                                    ) : "Guest"}
                                </TableCell>
                                <TableCell className="whitespace-nowrap">
                                    {order.orderDate ? new Date(order.orderDate).toLocaleDateString() : "-"}
                                </TableCell>
                                <TableCell className="whitespace-nowrap">Rs {order.totalAmount.toFixed(2)}</TableCell>
                                <TableCell className={`whitespace-nowrap font-medium ${order.remainingBalance > 0 ? "text-red-600" : "text-emerald-600"}`}>
                                    Rs {order.remainingBalance.toFixed(2)}
                                </TableCell>
                                <TableCell>
                                    <Badge variant={getStatusColor(order.status)}>
                                        {order.status}
                                    </Badge>
                                </TableCell>
                                <TableCell className="text-right whitespace-nowrap">
                                    <div className="inline-flex items-center justify-end gap-1">
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            className="h-8 px-2"
                                            title="View order"
                                            onClick={() => {
                                                setSelectedOrder(order);
                                                setIsViewDialogOpen(true);
                                            }}
                                        >
                                            <Eye className="h-4 w-4" />
                                        </Button>
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            className="h-8 px-2"
                                            title="Print receipt"
                                            onClick={() => printReceipt(order, getSavedReceiptWidth(), shopSettings)}
                                        >
                                            <Printer className="h-4 w-4" />
                                        </Button>
                                        {canProgressOrders && order.status !== "completed" && order.status !== "cancelled" && (
                                            <>
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    className="h-8 px-2 text-xs"
                                                    onClick={() => handleUpdateStatus(order.id, "processing")}
                                                >
                                                    Process
                                                </Button>
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    className="h-8 px-2 text-xs"
                                                    onClick={() => handleUpdateStatus(order.id, "completed")}
                                                >
                                                    Complete
                                                </Button>
                                            </>
                                        )}
                                        {canCancelOrders && order.status === "pending" && (
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                className="h-8 px-2 text-xs text-red-500 hover:text-red-600"
                                                onClick={() => handleUpdateStatus(order.id, "cancelled")}
                                            >
                                                Cancel
                                            </Button>
                                        )}
                                    </div>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </div>

            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>Create Order</DialogTitle>
                    </DialogHeader>
                    <OrderForm
                        onSuccess={(order) => {
                            setIsDialogOpen(false);
                            router.refresh();
                            // show the new bill right away so it can be printed / saved
                            if (order) {
                                setSelectedOrder({ ...order, status: order.status ?? "pending" });
                                setIsViewDialogOpen(true);
                            }
                        }}
                    />
                </DialogContent>
            </Dialog>

            <Dialog open={isViewDialogOpen} onOpenChange={setIsViewDialogOpen}>
                <DialogContent className="max-w-3xl">
                    <DialogHeader>
                        <DialogTitle>Order Details</DialogTitle>
                    </DialogHeader>
                    {selectedOrder && (
                        <div className="space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <p className="text-sm text-gray-500">Order Number</p>
                                    <p className="font-medium">{selectedOrder.orderNumber}</p>
                                </div>
                                <div>
                                    <p className="text-sm text-gray-500">Customer</p>
                                    <p className="font-medium">
                                        {selectedOrder.customer ? (
                                            <Link
                                                href={`/dashboard/customers/${selectedOrder.customer.id}`}
                                                onClick={() => setIsViewDialogOpen(false)}
                                                className="text-primary hover:underline"
                                            >
                                                {selectedOrder.customer.name} · Open ledger
                                            </Link>
                                        ) : "Guest"}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-sm text-gray-500">Date</p>
                                    <p className="font-medium">
                                        {selectedOrder.orderDate ? new Date(selectedOrder.orderDate).toLocaleString() : "-"}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-sm text-gray-500">Status</p>
                                    <Badge variant={getStatusColor(selectedOrder.status)}>
                                        {selectedOrder.status}
                                    </Badge>
                                </div>
                                <div>
                                    <p className="text-sm text-gray-500">Subtotal</p>
                                    <p className="font-medium">
                                        Rs {(selectedOrder.totalAmount - selectedOrder.taxAmount + selectedOrder.discountAmount).toFixed(2)}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-sm text-gray-500">Tax</p>
                                    <p className="font-medium">Rs {selectedOrder.taxAmount.toFixed(2)}</p>
                                </div>
                                <div>
                                    <p className="text-sm text-gray-500">Discount</p>
                                    <p className="font-medium">Rs {selectedOrder.discountAmount.toFixed(2)}</p>
                                </div>
                                {selectedOrder.priceAdjustment !== 0 && (
                                    <div>
                                        <p className="text-sm text-gray-500">Catalog price adjustment</p>
                                        <Badge variant={selectedOrder.priceAdjustment > 0 ? "warning" : "secondary"}>
                                            {selectedOrder.priceAdjustment > 0 ? "+" : "-"}Rs. {Math.abs(selectedOrder.priceAdjustment).toFixed(2)}
                                        </Badge>
                                    </div>
                                )}
                                <div>
                                    <p className="text-sm text-gray-500">Total</p>
                                    <p className="font-medium text-lg">Rs {selectedOrder.totalAmount.toFixed(2)}</p>
                                </div>
                                {selectedOrder.commissionAmount > 0 && (
                                    <div>
                                        <p className="text-sm text-gray-500">Remaining Balance Commission / Markup</p>
                                        <p className="font-medium">Rs. {selectedOrder.commissionAmount.toFixed(2)}</p>
                                    </div>
                                )}
                                <div>
                                    <p className="text-sm text-gray-500">Paid</p>
                                    <p className="font-medium">Rs {selectedOrder.paidAmount.toFixed(2)}</p>
                                </div>
                                <div>
                                    <p className="text-sm text-gray-500">Remaining Balance</p>
                                    <p className="font-medium text-red-600">Rs {selectedOrder.remainingBalance.toFixed(2)}</p>
                                </div>
                            </div>

                            <div>
                                <h4 className="font-medium mb-2">Items</h4>
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Product</TableHead>
                                            <TableHead>Quantity</TableHead>
                                            <TableHead>Unit Price / Adjustment</TableHead>
                                            <TableHead>Total</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {selectedOrder.items.map((item) => (
                                            <TableRow key={item.id}>
                                                <TableCell>{item.product?.name || "Unknown product"}</TableCell>
                                                <TableCell>{item.quantity}</TableCell>
                                                <TableCell>
                                                    <div className="space-y-1">
                                                        <p>Rs. {item.unitPrice.toFixed(2)}</p>
                                                        {item.baseUnitPrice !== null && (
                                                            <p className="text-xs text-muted-foreground">
                                                                Catalog Rs. {item.baseUnitPrice.toFixed(2)}
                                                            </p>
                                                        )}
                                                        {item.priceAdjustment !== 0 && (
                                                            <Badge variant={item.priceAdjustment > 0 ? "warning" : "secondary"}>
                                                                {item.priceAdjustment > 0 ? "+" : "-"}Rs. {Math.abs(item.priceAdjustment).toFixed(2)}
                                                            </Badge>
                                                        )}
                                                    </div>
                                                </TableCell>
                                                <TableCell>Rs {item.totalPrice.toFixed(2)}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </div>

                            <ReceiptButtons order={selectedOrder} shop={shopSettings} />
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
}