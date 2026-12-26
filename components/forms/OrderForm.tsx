"use client";

import { useState, useEffect, useRef } from "react";
import { useForm, useFieldArray, useWatch } from "react-hook-form";
import { useSession } from "next-auth/react";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { toast } from "@/components/ui/use-toast";
import { Barcode, Check, ChevronsUpDown, Plus, Search, Trash2 } from "lucide-react";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover";
import { createOrder } from "@/actions/orders";
import { createOrderCustomer, getOrderCustomers } from "@/actions/customers";
import { getProducts } from "@/actions/products";

const orderItemSchema = z.object({
    productId: z.string().min(1, "Product is required"),
    quantity: z.string()
        .trim()
        .regex(/^(?:\d+(?:\.\d{0,3})?|\.\d{1,3})$/, "Enter a valid quantity with up to 3 decimal places")
        .transform(Number)
        .pipe(z.number().positive("Quantity must be greater than 0")),
});

const orderSchema = z.object({
    customerId: z.string().optional(),
    items: z.array(orderItemSchema).min(1, "At least one item is required"),
    taxAmount: z.number().min(0).default(0),
    discountAmount: z.number().min(0).default(0),
    amountPaid: z.number().min(0),
    commissionType: z.enum(["percentage", "fixed"]),
    commissionValue: z.number().min(0).max(99_999_999.99),
});

type OrderFormData = z.infer<typeof orderSchema>;
const round2 = (value: number) => Math.round(value * 100) / 100;

interface OrderFormProps {
    onSuccess?: (order?: {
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
        status: string | null;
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
    }) => void;
}

type OrderCustomer = {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    isWalkIn: boolean;
};
type OrderProduct = {
    id: string;
    name: string;
    sku: string;
    barcode: string | null;
    sellingPrice: number;
    stockQuantity: number | null;
};

export function OrderForm({ onSuccess }: OrderFormProps) {
    const { data: session } = useSession();
    const [loading, setLoading] = useState(false);
    const [customerPickerOpen, setCustomerPickerOpen] = useState(false);
    const [customerSearch, setCustomerSearch] = useState("");
    const [quickCustomerOpen, setQuickCustomerOpen] = useState(false);
    const [quickCustomerName, setQuickCustomerName] = useState("");
    const [quickCustomerPhone, setQuickCustomerPhone] = useState("");
    const [quickCustomerLoading, setQuickCustomerLoading] = useState(false);
    const [customers, setCustomers] = useState<OrderCustomer[]>([]);
    const [products, setProducts] = useState<OrderProduct[]>([]);
    const [scanCode, setScanCode] = useState("");
    const scanInputRef = useRef<HTMLInputElement>(null);

    const {
        register,
        handleSubmit,
        control,
        setValue,
        setError,
        formState: { errors, dirtyFields, isSubmitting },
    } = useForm<z.input<typeof orderSchema>, unknown, OrderFormData>({
        resolver: zodResolver(orderSchema),
        defaultValues: {
            customerId: "",
            items: [{ productId: "", quantity: "1" }],
            taxAmount: 0,
            discountAmount: 0,
            amountPaid: 0,
            commissionType: "fixed",
            commissionValue: 0,
        },
    });

    const { fields, append, remove } = useFieldArray({
        control,
        name: "items",
    });

    const watchItems = useWatch({ control, name: "items" });
    const watchTax = useWatch({ control, name: "taxAmount" });
    const watchDiscount = useWatch({ control, name: "discountAmount" });
    const watchAmountPaid = useWatch({ control, name: "amountPaid" });
    const watchCustomerId = useWatch({ control, name: "customerId" });
    const watchCommissionType = useWatch({ control, name: "commissionType" });
    const watchCommissionValue = useWatch({ control, name: "commissionValue" });
    const isStaff = session?.user?.role === "Staff";
    const selectedCustomer = customers.find((customer) => customer.id === watchCustomerId);
    const filteredCustomers = customers.filter((customer) => {
        const query = customerSearch.trim().toLocaleLowerCase();
        return !query || `${customer.name} ${customer.email ?? ""} ${customer.phone ?? ""}`.toLocaleLowerCase().includes(query);
    });
    const subtotal = round2((watchItems ?? []).reduce(
        (sum, item) => {
            const product = products.find((candidate) => candidate.id === item.productId);
            return sum + (product?.sellingPrice ?? 0) * (Number.parseFloat(item.quantity) || 0);
        },
        0
    ));
    const staffDiscountLimit = round2(subtotal * 0.05);
    const total = round2(subtotal + (watchTax || 0) - (watchDiscount || 0));
    const baseRemainingBalance = round2(Math.max(0, total - (watchAmountPaid || 0)));
    const commissionAmount = baseRemainingBalance > 0
        ? round2(watchCommissionType === "percentage"
            ? baseRemainingBalance * (watchCommissionValue || 0) / 100
            : watchCommissionValue || 0)
        : 0;
    const finalRemainingBalance = round2(baseRemainingBalance + commissionAmount);

    useEffect(() => {
        const fetchData = async () => {
            try {
                const [customersData, productsData] = await Promise.all([
                    getOrderCustomers(),
                    getProducts(),
                ]);
                setCustomers(customersData);
                setProducts(productsData);
                setValue("customerId", customersData.find((customer) => customer.isWalkIn)?.id ?? "", {
                    shouldDirty: false,
                });
            } catch (error) {
                console.error("Failed to fetch form data:", error);
                toast({
                    title: "Unable to load order form",
                    description: "Refresh the page and try again.",
                    variant: "destructive",
                });
            }
        };
        fetchData();
    }, [setValue]);

    useEffect(() => {
        if (!dirtyFields.amountPaid) {
            setValue("amountPaid", Math.max(0, total), { shouldValidate: true });
        }
    }, [dirtyFields.amountPaid, setValue, total]);

    const onSubmit = async (data: OrderFormData) => {
        if (isSubmitting) return;
        const quantitiesByProduct = new Map<string, number>();
        for (const item of data.items) {
            quantitiesByProduct.set(
                item.productId,
                (quantitiesByProduct.get(item.productId) ?? 0) + item.quantity
            );
        }
        let exceedsStock = false;
        data.items.forEach((item, index) => {
            const product = products.find((candidate) => candidate.id === item.productId);
            const requestedQuantity = quantitiesByProduct.get(item.productId) ?? item.quantity;
            if (product && requestedQuantity > (product.stockQuantity ?? 0)) {
                setError(`items.${index}.quantity`, {
                    type: "validate",
                    message: `Only ${product.stockQuantity ?? 0} units of ${product.name} are in stock.`,
                });
                exceedsStock = true;
            }
        });
        if (exceedsStock) return;
        if (isStaff && round2(data.discountAmount) > staffDiscountLimit) {
            toast({
                title: "Discount exceeds Staff limit",
                description: `Staff can discount up to 5% of the subtotal (Rs. ${staffDiscountLimit.toFixed(2)}).`,
                variant: "destructive",
            });
            return;
        }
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
        } catch {
            toast({
                title: "Error",
                description: "Failed to create order",
                variant: "destructive",
            });
        } finally {
            setLoading(false);
        }
    };

    const createQuickCustomer = async () => {
        if (quickCustomerLoading) return;
        try {
            setQuickCustomerLoading(true);
            const customer = await createOrderCustomer({
                name: quickCustomerName,
                phone: quickCustomerPhone,
            });
            setCustomers((current) => [customer, ...current]);
            setValue("customerId", customer.id, { shouldDirty: true, shouldValidate: true });
            setQuickCustomerName("");
            setQuickCustomerPhone("");
            setQuickCustomerOpen(false);
            toast({ title: "Customer added", description: customer.name });
        } catch (error) {
            toast({
                title: "Unable to add customer",
                description: error instanceof Error ? error.message : "Please try again.",
                variant: "destructive",
            });
        } finally {
            setQuickCustomerLoading(false);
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
            const currentQuantity = Number.parseFloat(watchItems?.[existingIndex]?.quantity ?? "") || 0;
            if (currentQuantity >= (product.stockQuantity ?? 0)) {
                toast({
                    title: "Insufficient stock",
                    description: `Only ${product.stockQuantity ?? 0} units of ${product.name} are in stock.`,
                    variant: "destructive",
                });
            } else {
                setValue(`items.${existingIndex}.quantity`, String(currentQuantity + 1), { shouldDirty: true, shouldValidate: true });
                toast({ title: "Product quantity updated", description: product.name });
            }
        } else {
            const emptyIndex = watchItems?.findIndex((item) => !item.productId) ?? -1;
            if (emptyIndex >= 0) {
                setValue(`items.${emptyIndex}.productId`, product.id, { shouldDirty: true, shouldValidate: true });
            } else {
                append({ productId: product.id, quantity: "1" });
            }
        }

        setScanCode("");
        scanInputRef.current?.focus();
    };

    return (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
            <div className="space-y-2">
                <Label htmlFor="customerId">Customer</Label>
                <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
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
                                            ? `${selectedCustomer.name}${selectedCustomer.isWalkIn ? " (Walk-in)" : ""}`
                                            : "Select customer"}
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
                                        aria-label="Search customers by name, phone, or email"
                                        placeholder="Search name or phone..."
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
                                    {filteredCustomers.map((customer) => {
                                        const isSelected = customer.id === watchCustomerId;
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
                                                    <span className="block truncate">
                                                        {customer.name}{customer.isWalkIn ? " (Walk-in)" : ""}
                                                    </span>
                                                    <span className="block truncate text-xs text-muted-foreground">
                                                        {customer.isWalkIn ? "Default cash customer" : customer.phone || customer.email || "No contact details"}
                                                    </span>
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
                    <Button
                        type="button"
                        variant="outline"
                        className="h-10 shrink-0"
                        aria-expanded={quickCustomerOpen}
                        aria-controls="quick-customer-form"
                        onClick={() => setQuickCustomerOpen((open) => !open)}
                    >
                        <Plus className="mr-1 h-4 w-4" />
                        <span className="hidden sm:inline">New customer</span>
                        <span className="sm:hidden">New</span>
                    </Button>
                </div>
                {quickCustomerOpen && (
                    <div id="quick-customer-form" className="grid gap-3 rounded-md border p-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                        <div className="space-y-1.5">
                            <Label htmlFor="quick-customer-name">Name *</Label>
                            <Input
                                id="quick-customer-name"
                                value={quickCustomerName}
                                onChange={(event) => setQuickCustomerName(event.target.value)}
                                maxLength={255}
                                autoFocus
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="quick-customer-phone">Phone (optional)</Label>
                            <Input
                                id="quick-customer-phone"
                                value={quickCustomerPhone}
                                onChange={(event) => setQuickCustomerPhone(event.target.value)}
                                maxLength={50}
                            />
                        </div>
                        <div className="flex gap-2">
                            <Button
                                type="button"
                                disabled={quickCustomerLoading || quickCustomerName.trim().length < 2}
                                onClick={createQuickCustomer}
                            >
                                {quickCustomerLoading ? "Adding..." : "Add"}
                            </Button>
                            <Button
                                type="button"
                                variant="ghost"
                                disabled={quickCustomerLoading}
                                onClick={() => setQuickCustomerOpen(false)}
                            >
                                Cancel
                            </Button>
                        </div>
                    </div>
                )}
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
                        onClick={() => append({ productId: "", quantity: "1" })}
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
                                <SearchableSelect
                                    id={`product-${index}`}
                                    value={watchItems?.[index]?.productId || ""}
                                    placeholder="Select product"
                                    searchPlaceholder="Search products by name, SKU, or barcode..."
                                    options={products.map((product) => ({
                                        value: product.id,
                                        label: `${product.name} (Rs ${product.sellingPrice.toFixed(2)}) - ${
                                            (product.stockQuantity ?? 0) > 0
                                                ? `${product.stockQuantity} in stock`
                                                : "out of stock"
                                        }`,
                                        searchValue: `${product.name} ${product.sku} ${product.barcode ?? ""}`,
                                        disabled: (product.stockQuantity ?? 0) <= 0,
                                    }))}
                                    onValueChange={(value) => {
                                        setValue(`items.${index}.productId`, value, { shouldValidate: true });
                                    }}
                                />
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
                                        type="text"
                                        inputMode="decimal"
                                        {...register(`items.${index}.quantity`)}
                                    />
                                    <div className="flex flex-wrap gap-1">
                                        {[
                                            { label: "250g", quantity: "0.25" },
                                            { label: "500g", quantity: "0.5" },
                                            { label: "1kg", quantity: "1" },
                                            { label: "2kg", quantity: "2" },
                                        ].map((weight) => (
                                            <Button
                                                key={weight.label}
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                className="h-7 px-2 text-xs"
                                                onClick={() => setValue(`items.${index}.quantity`, weight.quantity, {
                                                    shouldDirty: true,
                                                    shouldValidate: true,
                                                })}
                                            >
                                                {weight.label}
                                            </Button>
                                        ))}
                                    </div>
                                    {errors.items?.[index]?.quantity && (
                                        <p className="text-xs text-red-500">
                                            {errors.items[index]?.quantity?.message}
                                        </p>
                                    )}
                                </div>

                                <div className="sm:col-span-2 space-y-1.5">
                                    <Label>Unit price</Label>
                                    <Input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        readOnly
                                        disabled
                                        tabIndex={-1}
                                        value={products.find((product) => product.id === watchItems?.[index]?.productId)?.sellingPrice ?? ""}
                                        aria-label="Catalog unit price"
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
                        max={isStaff ? staffDiscountLimit : undefined}
                        {...register("discountAmount", {
                            setValueAs: (v) => (v === "" || Number.isNaN(Number(v)) ? 0 : Number(v)),
                        })}
                    />
                    {isStaff && (
                        <p className="text-xs text-muted-foreground">
                            Staff limit: 5% of subtotal (Rs. {staffDiscountLimit.toFixed(2)}).
                        </p>
                    )}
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
            </div>

            {baseRemainingBalance > 0 && (
                <div className="space-y-3 rounded-md border p-3">
                    <p className="text-sm font-medium">Add Commission on Remaining Balance (optional)</p>
                    <div className="grid gap-3 sm:grid-cols-[1fr_1fr]">
                        <div className="space-y-1.5">
                            <Label htmlFor="commissionType">Commission type</Label>
                            <select
                                id="commissionType"
                                value={watchCommissionType}
                                onChange={(event) => setValue("commissionType", event.target.value as "percentage" | "fixed")}
                                className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                            >
                                <option value="fixed">Fixed Rs.</option>
                                <option value="percentage">Percentage (%)</option>
                            </select>
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="commissionValue">
                                Commission {watchCommissionType === "percentage" ? "(%)" : "(Rs.)"}
                            </Label>
                            <Input
                                id="commissionValue"
                                type="number"
                                min="0"
                                max={watchCommissionType === "percentage" ? 100 : 99_999_999.99}
                                step="0.01"
                                {...register("commissionValue", {
                                    setValueAs: (value) => value === "" || Number.isNaN(Number(value)) ? 0 : Number(value),
                                })}
                            />
                        </div>
                    </div>
                    {commissionAmount > 0 && (
                        <p className="text-sm text-muted-foreground">
                            Commission: Rs. {commissionAmount.toFixed(2)}
                        </p>
                    )}
                </div>
            )}

            <div className="flex items-center justify-between rounded-md border px-3 py-2 text-sm">
                <div>
                    <p className="font-medium">Remaining Balance</p>
                    {commissionAmount > 0 && (
                        <p className="text-xs text-muted-foreground">
                            Base Rs. {baseRemainingBalance.toFixed(2)} + Commission Rs. {commissionAmount.toFixed(2)}
                        </p>
                    )}
                </div>
                <span className="font-semibold text-red-600">
                    Rs. {finalRemainingBalance.toFixed(2)}
                </span>
            </div>

            <div className="flex justify-end">
                <Button type="submit" disabled={loading || isSubmitting} className="w-full sm:w-auto">
                    {loading ? "Creating..." : "Create Order"}
                </Button>
            </div>
        </form>
    );
}