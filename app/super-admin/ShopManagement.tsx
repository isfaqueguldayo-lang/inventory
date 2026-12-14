"use client";

import { FormEvent, useCallback, useState } from "react";

type ShopRecord = {
    id: string;
    name: string;
    slug: string;
    phone: string | null;
    address: string | null;
    isActive: boolean;
    expiresAt: string | null;
    createdAt: string;
    _count: { users: number; orders: number };
};

function expiryValue(value: string) {
    return value ? new Date(`${value}T23:59:59.999Z`).toISOString() : null;
}

export default function ShopManagement({ initialShops }: { initialShops: ShopRecord[] }) {
    const [shops, setShops] = useState(initialShops);
    const [error, setError] = useState("");

    const loadShops = useCallback(async () => {
        try {
            const response = await fetch("/api/super-admin/shops");
            const result = await response.json();
            if (!response.ok) {
                setError(result.error ?? "Could not load shops");
                return;
            }
            setShops(result.shops);
            setError("");
        } catch {
            setError("Could not load shops. Check the connection and try again.");
        }
    }, []);

    async function createShop(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = event.currentTarget;
        const values = new FormData(form);
        try {
            const response = await fetch("/api/super-admin/shops", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    shopName: values.get("shopName"),
                    adminName: values.get("adminName"),
                    adminEmail: values.get("adminEmail"),
                    adminPassword: values.get("adminPassword"),
                    expiresAt: expiryValue(String(values.get("expiresAt") ?? "")) ?? "",
                    phone: values.get("phone"),
                    address: values.get("address"),
                }),
            });
            const result = await response.json();
            if (!response.ok) {
                setError(result.error ?? "Could not create shop");
                return;
            }
            form.reset();
            await loadShops();
        } catch {
            setError("Could not create shop. Check the connection and try again.");
        }
    }

    async function updateShop(shop: ShopRecord, patch: Record<string, unknown>) {
        try {
            const response = await fetch("/api/super-admin/shops", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ shopId: shop.id, ...patch }),
            });
            const result = await response.json();
            if (!response.ok) {
                setError(result.error ?? "Could not update shop");
                return;
            }
            await loadShops();
        } catch {
            setError("Could not update shop. Check the connection and try again.");
        }
    }

    return (
        <main className="mx-auto max-w-6xl space-y-8 p-6">
            <header>
                <h1 className="text-3xl font-semibold">Super Admin</h1>
                <p className="mt-2 text-muted-foreground">Manage shop accounts and subscriptions.</p>
            </header>

            {error && <p role="alert" className="rounded border border-red-300 p-3 text-red-700">{error}</p>}

            <section className="rounded-lg border p-5">
                <h2 className="mb-4 text-xl font-medium">Create shop</h2>
                <form onSubmit={createShop} className="grid gap-4 sm:grid-cols-2">
                    <label className="grid gap-1">Shop name<input className="rounded border p-2" name="shopName" required /></label>
                    <label className="grid gap-1">Shop phone<input className="rounded border p-2" name="phone" /></label>
                    <label className="grid gap-1">Initial Admin name<input className="rounded border p-2" name="adminName" required /></label>
                    <label className="grid gap-1">Initial Admin email<input className="rounded border p-2" name="adminEmail" type="email" required /></label>
                    <label className="grid gap-1">Initial Admin password<input className="rounded border p-2" name="adminPassword" type="password" minLength={8} required /></label>
                    <label className="grid gap-1">Subscription expiry<input className="rounded border p-2" name="expiresAt" type="date" /></label>
                    <label className="grid gap-1 sm:col-span-2">Address<textarea className="rounded border p-2" name="address" rows={2} /></label>
                    <button className="rounded bg-primary px-4 py-2 text-primary-foreground sm:col-span-2" type="submit">Create shop and Admin</button>
                </form>
            </section>

            <section className="rounded-lg border p-5">
                <h2 className="mb-4 text-xl font-medium">Registered shops</h2>
                {shops.length === 0 ? <p>No shops have been created.</p> : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[760px] text-left text-sm">
                            <thead><tr className="border-b">
                                <th className="p-2">Shop</th><th className="p-2">Status</th>
                                <th className="p-2">Expires</th><th className="p-2">Users</th>
                                <th className="p-2">Orders</th><th className="p-2">Actions</th>
                            </tr></thead>
                            <tbody>
                                {shops.map((shop) => (
                                    <tr key={shop.id} className="border-b align-top">
                                        <td className="p-2"><strong>{shop.name}</strong><div className="text-muted-foreground">{shop.slug}</div></td>
                                        <td className="p-2">{shop.isActive ? "Active" : "Suspended"}</td>
                                        <td className="p-2">{shop.expiresAt ? new Date(shop.expiresAt).toLocaleDateString() : "No expiry"}</td>
                                        <td className="p-2">{shop._count.users}</td>
                                        <td className="p-2">{shop._count.orders}</td>
                                        <td className="space-y-2 p-2">
                                            <button className="mr-3 underline" onClick={() => void updateShop(shop, { isActive: !shop.isActive })}>
                                                {shop.isActive ? "Suspend" : "Activate"}
                                            </button>
                                            <label className="block">Expiry date
                                                <input
                                                    className="ml-2 rounded border p-1"
                                                    type="date"
                                                    value={shop.expiresAt ? new Date(shop.expiresAt).toISOString().slice(0, 10) : ""}
                                                    onChange={(event) => void updateShop(shop, { expiresAt: expiryValue(event.target.value) })}
                                                />
                                            </label>
                                            <button
                                                className="underline"
                                                onClick={() => {
                                                    const password = window.prompt("Enter a new password for this shop's Admin (minimum 8 characters):");
                                                    if (password) void updateShop(shop, { adminPassword: password });
                                                }}
                                            >Reset Admin password</button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </main>
    );
}
