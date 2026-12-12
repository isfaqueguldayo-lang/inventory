"use client";

import { useState, useEffect, useRef } from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { toast } from "@/components/ui/use-toast";
import { Barcode, Check, ChevronsUpDown, Plus, Search, Trash2 } from "lucide-react";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover";
import { createOrder } from "@/actions/orders";
import { getCustomers } from "@/actions/customers";
import { getProducts } from "@/actions/products";

const orderItemSchema = z.object({
    productId: z.string().min(1, "Product is required"),
    quantity: z.number().min(1, "Quantity must be at least 1"),
});

const orderSchema = z.object({
    customerId: z.string().optional(),
    items: z.array(orderItemSchema).min(1, "At least one item is required"),
    taxAmount: z.number().min(0).default(0),
    discountAmount: z.number().min(0).default(0),
    amountPaid: z.number().min(0),
});

type OrderFormData = z.infer<typeof orderSchema>;

interface OrderFormProps {
    onSuccess?: (order?: {
        id: string;
        orderNumber: string;
        totalAmount: number;
        paidAmount: number;
        remainingBalance: number;
        taxAmount: number;
        discountAmount: number;
        status: string | null;
        orderDate: Date | string | null;
        customer: { id: string; name: string } | null;
        items: {
            id: string;
            quantity: number;
            unitPrice: number;
            totalPrice: number;
            product: {
                id: string;
                name: string;
                sku: string;
                purchasePrice: number;
                sellingPrice: number;
            } | null;
        }[];
    }) => void;
}

type OrderCustomer = { id: string; name: string; email: string };
type OrderProduct = {
    id: string;
    name: string;
    sku: string;
    barcode: string | null;
    sellingPrice: number;
    stockQuantity: number | null;
};

export function OrderForm({ onSuccess }: OrderFormProps) {
    const [loading, setLoading] = useState(false);
    const [customerPickerOpen, setCustomerPickerOpen] = useState(false);
    const [customerSearch, setCustomerSearch] = useState("");
    const submitLocked = useRef(false);
    const [customers, setCustomers] = useState<OrderCustomer[]>([]);
    const [products, setProducts] = useState<OrderProduct[]>([]);
    const [scanCode, setScanCode] = useState("");
    const scanInputRef = useRef<HTMLInputElement>(null);
    const [subtotal, setSubtotal] = useState(0);
    const [total, setTotal] = useState(0);

    const {
        register,
        handleSubmit,
        control,
        setValue,
        watch,
        formState: { errors, dirtyFields },
    } = useForm<z.input<typeof orderSchema>, unknown, OrderFormData>({
        resolver: zodResolver(orderSchema),
        defaultValues: {
            customerId: "",
            items: [{ productId: "", quantity: 1 }],
            taxAmount: 0,
            discountAmount: 0,
            amountPaid: 0,
        },
    });

    const { fields, append, remove } = useFieldArray({
        control,
        name: "items",
    });

    const watchItems = watch("items");
    const watchTax = watch("taxAmount");
    const watchDiscount = watch("discountAmount");
    const watchAmountPaid = watch("amountPaid");
    const selectedCustomer = customers.find((customer) => customer.id === watch("customerId"));
    const filteredCustomers = customers.filter((customer) => {
        const query = customerSearch.trim().toLocaleLowerCase();
        return !query || `${customer.name} ${customer.email}`.toLocaleLowerCase().includes(query);
    });

    useEffect(() => {
        const fetchData = async () => {
            try {
                const [customersData, productsData] = await Promise.all([
                    getCustomers(),
                    getProducts(),
                ]);
                setCustomers(customersData);
                setProducts(productsData);
            } catch (error) {
                console.error("Failed to fetch form data:", error);
            }
        };
        fetchData();
    }, []);

    useEffect(() => {
        // Calculate subtotal
        let subtotalCalc = 0;
        watchItems?.forEach((item) => {
            const product = products.find((p) => p.id === item.productId);
            if (product) {
                subtotalCalc += product.sellingPrice * (item.quantity || 0);
            }
        });
        setSubtotal(subtotalCalc);

        // Calculate total with tax and discount
        const tax = watchTax || 0;
        const discount = watchDiscount || 0;
        setTotal(subtotalCalc + tax - discount);
    }, [watchItems, watchTax, watchDiscount, products]);

    useEffect(() => {
        if (!dirtyFields.amountPaid) {
            setValue("amountPaid", Math.max(0, total), { shouldValidate: true });
        }
    }, [dirtyFields.amountPaid, setValue, total]);

    const onSubmit = async (data: OrderFormData) => {
        if (submitLocked.current) return;
        if (data.amountPaid > Math.round(total * 100) / 100) {
            toast({
                title: "Amount paid exceeds total",
                description: "Enter an amount no greater than the order total.",
                variant: "destructive",
            });
            return;
        }
        if (Math.round((total - data.amountPaid) * 100) / 100 > 0 && !data.customerId) {
            toast({
                title: "Select a customer",
                description: "A customer is required when the order has an unpaid balance.",
                variant: "destructive",
            });
            return;
        }
        submitLocked.current = true;
        try {
            setLoading(true);
            const result = await createOrder({
                ...data,
                totalAmount: total,
            });
            if (!result.ok) {
                toast({
                    title: "Order not saved",
                    description: result.error,
                    variant: "destructive",
                });
                return;
            }
            toast({
                title: "Success",
                description: "Order created successfully",
            });
            onSuccess?.(result.order);
        } catch (error) {
            toast({
                title: "Error",
                description: "Failed to create order",
                variant: "destructive",
            });
        } finally {
            setLoading(false);
            submitLocked.current = false;
        }
    };

    const addScannedProduct = () => {
        const code = scanCode.trim().toLocaleLowerCase();
        if (!code) return;

        const product = products.find((item) =>
            [item.barcode, item.sku].some(
                (identifier: string | null | undefined) => identifier?.trim().toLocaleLowerCase() === code,
            ),
        );
        if (!product) {
            toast({
                title: "Product not found",
                description: "No product matches that barcode or SKU.",
                variant: "destructive",
            });
            setScanCode("");
            scanInputRef.current?.focus();
            return;
        }

        if ((product.stockQuantity ?? 0) <= 0) {
            toast({
                title: "Out of stock",
                description: `${product.name} has no available stock.`,
                variant: "destructive",
            });
            setScanCode("");
            scanInputRef.current?.focus();
            return;
        }

        const existingIndex = watchItems?.findIndex((item) => item.productId === product.id) ?? -1;
        if (existingIndex >= 0) {
            const currentQuantity = watchItems?.[existingIndex]?.quantity || 0;
            if (currentQuantity >= (product.stockQuantity ?? 0)) {
                toast({
                    title: "Insufficient stock",
                    description: `Only ${product.stockQuantity ?? 0} units of ${product.name} are in stock.`,
                    variant: "destructive",
                });
            } else {
                setValue(`items.${existingIndex}.quantity`, currentQuantity + 1, { shouldDirty: true, shouldValidate: true });
                toast({ title: "Product quantity updated", description: product.name });
            }
        } else {
            const emptyIndex = watchItems?.findIndex((item) => !item.productId) ?? -1;
            if (emptyIndex >= 0) {
                setValue(`items.${emptyIndex}.productId`, product.id, { shouldDirty: true, shouldValidate: true });
            } else {
                append({ productId: product.id, quantity: 1 });
            }
        }

        setScanCode("");
        scanInputRef.current?.focus();
    };

    return (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
            <div className="space-y-2">
                <Label htmlFor="customerId">Customer</Label>
                <Popover
                    open={customerPickerOpen}
                    onOpenChange={(open) => {
                        setCustomerPickerOpen(open);
                        if (open) setCustomerSearch("");
                    }}
                >
                    <PopoverTrigger asChild>
                        <Button
                            type="button"
                            id="customerId"
                            variant="outline"
                            role="combobox"
                            aria-expanded={customerPickerOpen}
                            aria-controls="customer-options"
                            className="h-10 w-full justify-between font-normal"
                        >
                            <span className="truncate text-left">
                                {selectedCustomer
                                    ? `${selectedCustomer.name} (${selectedCustomer.email})`
                                    : "Select customer (optional)"}
                            </span>
                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                        </Button>
                    </PopoverTrigger>
                    <PopoverContent
                        align="start"
                        className="z-[60] w-[320px] max-w-[calc(100vw-2rem)] p-2"
                    >
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                            <Input
                                autoFocus
                                aria-label="Search customers by name or email"
                                placeholder="Search name or email..."
                                value={customerSearch}
                                onChange={(event) => setCustomerSearch(event.target.value)}
                                onKeyDown={(event) => {
                                    if (event.key === "Enter") event.preventDefault();
                                }}
                                className="pl-9"
                            />
                        </div>
                        <div
                            id="customer-options"
                            role="listbox"
                            aria-label="Customers"
                            className="max-h-60 overflow-y-auto"
                        >
                            <button
                                type="button"
                                role="option"
                                aria-selected={!watch("customerId")}
                                onClick={() => {
                                    setValue("customerId", "", { shouldDirty: true, shouldValidate: true });
                                    setCustomerPickerOpen(false);
                                }}
                                className="flex w-full items-center rounded-sm px-2 py-2 text-left text-sm hover:bg-accent"
                            >
                                <Check className={`mr-2 h-4 w-4 ${!watch("customerId") ? "opacity-100" : "opacity-0"}`} />
                                No customer (walk-in)
                            </button>
                            {filteredCustomers.map((customer) => {
                                const isSelected = customer.id === watch("customerId");
                                return (
                                    <button
                                        key={customer.id}
                                        type="button"
                                        role="option"
                                        aria-selected={isSelected}
                                        onClick={() => {
                                            setValue("customerId", customer.id, { shouldDirty: true, shouldValidate: true });
                                            setCustomerPickerOpen(false);
                                        }}
                                        className="flex w-full items-center rounded-sm px-2 py-2 text-left text-sm hover:bg-accent"
                                    >
                                        <Check className={`mr-2 h-4 w-4 shrink-0 ${isSelected ? "opacity-100" : "opacity-0"}`} />
                                        <span className="min-w-0">
                                            <span className="block truncate">{customer.name}</span>
                                            <span className="block truncate text-xs text-muted-foreground">{customer.email}</span>
                                        </span>
                                    </button>
                                );
                            })}
                            {filteredCustomers.length === 0 && (
                                <p className="px-2 py-4 text-center text-sm text-muted-foreground">
                                    No customers found.
                                </p>
                            )}
                        </div>
                    </PopoverContent>
                </Popover>
            </div>

            <div className="space-y-2">
                <Label htmlFor="product-scanner">Scan barcode or enter SKU</Label>
                <div className="flex gap-2">
                    <div className="relative flex-1">
                        <Barcode className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                            ref={scanInputRef}
                            id="product-scanner"
                            value={scanCode}
                            onChange={(event) => setScanCode(event.target.value)}
                            onKeyDown={(event) => {
                                if (event.key === "Enter") {
                                    event.preventDefault();
                                    addScannedProduct();
                                }
                            }}
                            placeholder="Focus here, then scan"
                            className="pl-9"
                            autoComplete="off"
                        />
                    </div>
                    <Button type="button" variant="outline" onClick={addScannedProduct}>Add</Button>
                </div>
                <p className="text-xs text-muted-foreground">USB barcode scanners that type a code and press Enter work automatically.</p>
            </div>

            <div>
                <div className="flex items-center justify-between mb-3">
                    <h4 className="font-medium">Items</h4>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => append({ productId: "", quantity: 1 })}
                    >
                        <Plus className="h-4 w-4 mr-2" />
                        Add Item
                    </Button>
                </div>

                <div className="space-y-3">
                    {fields.map((field, index) => (
                        <div
                            key={field.id}
                            className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start rounded-lg border p-3 sm:border-0 sm:p-0"
                        >
                            <div className="sm:col-span-6 space-y-1.5">
                                <Label>Product</Label>
                                <Select
                                    value={watchItems?.[index]?.productId || ""}
                                    onValueChange={(value) => setValue(`items.${index}.productId`, value, { shouldValidate: true })}
                                >
                                    <SelectTrigger className="w-full">
                                        <SelectValue placeholder="Select product" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {products.map((product) => (
                                            <SelectItem
                                                key={product.id}
                                                value={product.id}
                                                disabled={(product.stockQuantity ?? 0) <= 0}
                                            >
                                                {product.name} (Rs {product.sellingPrice.toFixed(2)}) -{" "}
                                                {(product.stockQuantity ?? 0) > 0
                                                    ? `${product.stockQuantity} in stock`
                                                    : "out of stock"}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                {errors.items?.[index]?.productId && (
                                    <p className="text-xs text-red-500">
                                        {errors.items[index]?.productId?.message}
                                    </p>
                                )}
                            </div>

                            <div className="grid grid-cols-2 sm:contents gap-3">
                                <div className="sm:col-span-3 space-y-1.5">
                                    <Label>Quantity</Label>
                                    <Input
                                        type="number"
                                        min="1"
                                        {...register(`items.${index}.quantity`, {
                                            setValueAs: (v) => (v === "" ? 1 : Number(v)),
                                        })}
                                    />
                                    {errors.items?.[index]?.quantity && (
                                        <p className="text-xs text-red-500">
                                            {errors.items[index]?.quantity?.message}
                                        </p>
                                    )}
                                </div>

                                <div className="sm:col-span-2 space-y-1.5">
                                    <Label>Price</Label>
                                    <Input
                                        type="text"
                                        disabled
                                        value={
                                            products.find((p) => p.id === watchItems?.[index]?.productId)
                                                ?.sellingPrice?.toFixed(2) || "0.00"
                                        }
                                    />
                                </div>
                            </div>

                            <div className="sm:col-span-1 flex justify-end sm:justify-center sm:pt-6">
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => remove(index)}
                                    disabled={fields.length === 1}
                                    className="text-red-500 hover:text-red-600"
                                    aria-label="Remove item"
                                >
                                    <Trash2 className="h-4 w-4" />
                                </Button>
                            </div>
                        </div>
                    ))}
                </div>

                {errors.items?.message && (
                    <p className="text-sm text-red-500 mt-2">{errors.items.message}</p>
                )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                    <Label htmlFor="taxAmount">Tax</Label>
                    <Input
                        id="taxAmount"
                        type="number"
                        step="0.01"
                        min="0"
                        {...register("taxAmount", {
                            setValueAs: (v) => (v === "" || Number.isNaN(Number(v)) ? 0 : Number(v)),
                        })}
                    />
                </div>
                <div className="space-y-1.5">
                    <Label htmlFor="discountAmount">Discount</Label>
                    <Input
                        id="discountAmount"
                        type="number"
                        step="0.01"
                        min="0"
                        {...register("discountAmount", {
                            setValueAs: (v) => (v === "" || Number.isNaN(Number(v)) ? 0 : Number(v)),
                        })}
                    />
                </div>
            </div>

            <div className="border-t pt-4 space-y-2 text-sm sm:text-base">
                <div className="flex justify-between">
                    <span>Subtotal:</span>
                    <span>Rs {subtotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                    <span>Tax:</span>
                    <span>Rs {(watchTax || 0).toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                    <span>Discount:</span>
                    <span>-Rs {(watchDiscount || 0).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-lg font-bold">
                    <span>Total:</span>
                    <span>Rs {total.toFixed(2)}</span>
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                    <Label htmlFor="amountPaid">Amount Paid</Label>
                    <Input
                        id="amountPaid"
                        type="number"
                        step="0.01"
                        min="0"
                        max={total}
                        {...register("amountPaid", {
                            setValueAs: (value) => value === "" || Number.isNaN(Number(value)) ? 0 : Number(value),
                        })}
                    />
                    {errors.amountPaid && (
                        <p className="text-sm text-red-500">{errors.amountPaid.message}</p>
                    )}
                </div>
                <div className="flex items-end justify-between border rounded-md px-3 py-2 text-sm">
                    <span>Remaining Balance (Udhaar)</span>
                    <span className="font-semibold">
                        Rs {Math.max(0, total - (watchAmountPaid || 0)).toFixed(2)}
                    </span>
                </div>
            </div>

            <div className="flex justify-end">
                <Button type="submit" disabled={loading} className="w-full sm:w-auto">
                    {loading ? "Creating..." : "Create Order"}
                </Button>
            </div>
        </form>
    );
}