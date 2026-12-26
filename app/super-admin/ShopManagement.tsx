"use client";

import { type FormEvent, useCallback, useState } from "react";
import { signOut } from "next-auth/react";
import {
    Activity,
    ArrowLeft,
    CalendarDays,
    Check,
    Clock3,
    KeyRound,
    LoaderCircle,
    LogOut,
    Plus,
    ShieldAlert,
    ShoppingCart,
    Store,
    Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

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

type ShopPatch = {
    isActive?: boolean;
    expiresAt?: string | null;
    adminPassword?: string;
};

type ApiResult = {
    error?: string;
    shops?: ShopRecord[];
};

function expiryValue(value: string) {
    return value ? new Date(`${value}T23:59:59.999Z`).toISOString() : null;
}

function dateInputValue(value: string | null) {
    return value ? new Date(value).toISOString().slice(0, 10) : "";
}

function getShopStatus(shop: ShopRecord) {
    if (!shop.isActive) return "Suspended" as const;
    if (shop.expiresAt && new Date(shop.expiresAt).getTime() < Date.now()) return "Expired" as const;
    return "Active" as const;
}

const fieldClassName = "dark-autofill border-slate-700 bg-slate-950/70 text-slate-100 placeholder:text-slate-500 focus-visible:border-cyan-400 focus-visible:ring-cyan-400/30";
const labelClassName = "text-sm font-medium text-slate-300";

export default function ShopManagement({ initialShops }: { initialShops: ShopRecord[] }) {
    const [shops, setShops] = useState(initialShops);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [createOpen, setCreateOpen] = useState(false);
    const [createError, setCreateError] = useState("");
    const [creating, setCreating] = useState(false);
    const [pendingShopId, setPendingShopId] = useState<string | null>(null);
    const [expiryDrafts, setExpiryDrafts] = useState<Record<string, string>>({});
    const [resetShop, setResetShop] = useState<ShopRecord | null>(null);
    const [resetPassword, setResetPassword] = useState("");
    const [resetError, setResetError] = useState("");
    const [resettingPassword, setResettingPassword] = useState(false);

    const loadShops = useCallback(async () => {
        try {
            const response = await fetch("/api/super-admin/shops", { cache: "no-store" });
            const result = await response.json() as ApiResult;
            if (!response.ok) {
                setError(result.error ?? "Could not load shops.");
                return;
            }
            setShops(result.shops ?? []);
            setError("");
        } catch {
            setError("Could not load shops. Check the connection and try again.");
        }
    }, []);

    async function createShop(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = event.currentTarget;
        const values = new FormData(form);
        setCreating(true);
        setCreateError("");
        setError("");
        setNotice("");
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
            const result = await response.json() as ApiResult;
            if (!response.ok) {
                setCreateError(result.error ?? "Could not create shop.");
                return;
            }
            form.reset();
            setCreateOpen(false);
            setNotice("Shop and Admin account created.");
            await loadShops();
        } catch {
            setCreateError("Could not create shop. Check the connection and try again.");
        } finally {
            setCreating(false);
        }
    }

    async function updateShop(shop: ShopRecord, patch: ShopPatch) {
        setPendingShopId(shop.id);
        setError("");
        setNotice("");
        try {
            const response = await fetch("/api/super-admin/shops", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ shopId: shop.id, ...patch }),
            });
            const result = await response.json() as ApiResult;
            if (!response.ok) {
                setError(result.error ?? "Could not update shop.");
                return false;
            }
            await loadShops();
            setNotice("Shop account updated.");
            return true;
        } catch {
            setError("Could not update shop. Check the connection and try again.");
            return false;
        } finally {
            setPendingShopId(null);
        }
    }

    async function saveExpiry(shop: ShopRecord) {
        const value = expiryDrafts[shop.id] ?? dateInputValue(shop.expiresAt);
        const saved = await updateShop(shop, { expiresAt: expiryValue(value) });
        if (saved) {
            setExpiryDrafts((current) => {
                const next = { ...current };
                delete next[shop.id];
                return next;
            });
        }
    }

    async function saveAdminPassword(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!resetShop) return;
        setResettingPassword(true);
        setResetError("");
        const saved = await updateShop(resetShop, { adminPassword: resetPassword });
        setResettingPassword(false);
        if (saved) {
            setResetPassword("");
            setResetShop(null);
            setNotice("Shop Admin password reset.");
        } else {
            setResetError("The password could not be reset. Review the error above and try again.");
        }
    }

    const activeCount = shops.filter((shop) => getShopStatus(shop) === "Active").length;
    const inactiveCount = shops.length - activeCount;
    const totalOrders = shops.reduce((sum, shop) => sum + shop._count.orders, 0);
    const metrics = [
        { label: "Total Shops", value: shops.length, icon: Store, detail: "Registered accounts", color: "text-cyan-300 bg-cyan-400/10" },
        { label: "Active Shops", value: activeCount, icon: Check, detail: "Currently in service", color: "text-emerald-300 bg-emerald-400/10" },
        { label: "Expired / Suspended", value: inactiveCount, icon: ShieldAlert, detail: "Require attention", color: "text-amber-300 bg-amber-400/10" },
        { label: "Total Orders", value: totalOrders, icon: ShoppingCart, detail: "Across all shops", color: "text-violet-300 bg-violet-400/10" },
    ];

    return (
        <main className="min-h-screen bg-slate-950 px-4 py-6 text-slate-100 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-7xl space-y-7">
                <header className="flex flex-col gap-5 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 shadow-xl shadow-black/10 sm:flex-row sm:items-center sm:justify-between sm:p-6">
                    <div className="flex items-start gap-4">
                        <div className="mt-0.5 rounded-xl border border-cyan-400/20 bg-cyan-400/10 p-3 text-cyan-300">
                            <Activity className="h-6 w-6" />
                        </div>
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300">Platform control</p>
                            <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Super Admin</h1>
                            <p className="mt-1 text-sm text-slate-400">Manage shop accounts, licenses, and subscriptions.</p>
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-2 sm:justify-end">
                        <Button
                            type="button"
                            variant="outline"
                            className="border-slate-700 bg-slate-950/50 text-slate-200 hover:bg-slate-800 hover:text-white"
                            onClick={() => window.history.back()}
                        >
                            <ArrowLeft className="mr-2 h-4 w-4" />
                            Back
                        </Button>
                        <Button
                            type="button"
                            className="bg-cyan-500 text-slate-950 hover:bg-cyan-400"
                            onClick={() => void signOut({ callbackUrl: "/login" })}
                        >
                            <LogOut className="mr-2 h-4 w-4" />
                            Logout
                        </Button>
                    </div>
                </header>

                {error && (
                    <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-950/50 px-4 py-3 text-sm text-rose-200">
                        {error}
                    </p>
                )}
                {notice && (
                    <p role="status" className="rounded-xl border border-emerald-400/25 bg-emerald-950/40 px-4 py-3 text-sm text-emerald-200">
                        {notice}
                    </p>
                )}

                <section aria-label="Shop statistics" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {metrics.map(({ label, value, icon: Icon, detail, color }) => (
                        <article key={label} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 shadow-lg shadow-black/10">
                            <div className="flex items-start justify-between gap-3">
                                <div>
                                    <p className="text-sm text-slate-400">{label}</p>
                                    <p className="mt-2 text-3xl font-semibold tracking-tight text-white">{value.toLocaleString()}</p>
                                    <p className="mt-1 text-xs text-slate-500">{detail}</p>
                                </div>
                                <span className={`rounded-xl p-2.5 ${color}`}><Icon className="h-5 w-5" /></span>
                            </div>
                        </article>
                    ))}
                </section>

                <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70 shadow-xl shadow-black/10">
                    <div className="flex flex-col gap-3 border-b border-slate-800 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
                        <div>
                            <h2 className="text-lg font-semibold">Registered Shops</h2>
                            <p className="mt-1 text-sm text-slate-400">Accounts, subscription expiry, and usage at a glance.</p>
                        </div>
                        <Dialog open={createOpen} onOpenChange={(open) => {
                            setCreateOpen(open);
                            if (open) setCreateError("");
                        }}>
                            <DialogTrigger asChild>
                                <Button className="w-full bg-cyan-500 text-slate-950 shadow-lg shadow-cyan-950/30 hover:bg-cyan-400 sm:w-auto">
                                    <Plus className="mr-2 h-4 w-4" />
                                    Create Shop
                                </Button>
                            </DialogTrigger>
                            <DialogContent className="border-slate-800 bg-slate-900 text-slate-100 sm:max-w-2xl">
                                <DialogHeader>
                                    <DialogTitle className="text-xl">Create Shop &amp; Admin</DialogTitle>
                                    <DialogDescription className="text-slate-400">
                                        Create a tenant and its initial Admin account together.
                                    </DialogDescription>
                                </DialogHeader>
                                <form onSubmit={createShop} className="space-y-5">
                                    {createError && (
                                        <p role="alert" className="rounded-lg border border-rose-400/30 bg-rose-950/50 px-3 py-2 text-sm text-rose-200">
                                            {createError}
                                        </p>
                                    )}
                                    <div className="grid gap-4 sm:grid-cols-2">
                                        <div className="space-y-2">
                                            <Label className={labelClassName} htmlFor="shop-name">Shop name</Label>
                                            <Input id="shop-name" className={fieldClassName} name="shopName" autoComplete="organization" required />
                                        </div>
                                        <div className="space-y-2">
                                            <Label className={labelClassName} htmlFor="shop-phone">Shop phone</Label>
                                            <Input id="shop-phone" className={fieldClassName} name="phone" autoComplete="tel" />
                                        </div>
                                        <div className="space-y-2">
                                            <Label className={labelClassName} htmlFor="admin-name">Initial Admin name</Label>
                                            <Input id="admin-name" className={fieldClassName} name="adminName" autoComplete="name" required />
                                        </div>
                                        <div className="space-y-2">
                                            <Label className={labelClassName} htmlFor="admin-email">Initial Admin email</Label>
                                            <Input id="admin-email" className={fieldClassName} name="adminEmail" type="email" autoComplete="email" required />
                                        </div>
                                        <div className="space-y-2">
                                            <Label className={labelClassName} htmlFor="admin-password">Initial Admin password</Label>
                                            <Input id="admin-password" className={fieldClassName} name="adminPassword" type="password" autoComplete="new-password" minLength={8} required />
                                        </div>
                                        <div className="space-y-2">
                                            <Label className={labelClassName} htmlFor="shop-expiry">Subscription expiry</Label>
                                            <Input id="shop-expiry" className={fieldClassName} name="expiresAt" type="date" />
                                        </div>
                                        <div className="space-y-2 sm:col-span-2">
                                            <Label className={labelClassName} htmlFor="shop-address">Address</Label>
                                            <Textarea id="shop-address" className={fieldClassName} name="address" rows={2} />
                                        </div>
                                    </div>
                                    <DialogFooter>
                                        <Button type="button" variant="outline" className="border-slate-700 bg-transparent text-slate-200 hover:bg-slate-800" onClick={() => setCreateOpen(false)} disabled={creating}>
                                            Cancel
                                        </Button>
                                        <Button type="submit" className="bg-cyan-500 text-slate-950 hover:bg-cyan-400" disabled={creating}>
                                            {creating ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
                                            {creating ? "Creating..." : "Create Shop & Admin"}
                                        </Button>
                                    </DialogFooter>
                                </form>
                            </DialogContent>
                        </Dialog>
                    </div>

                    {shops.length === 0 ? (
                        <div className="p-10 text-center">
                            <Store className="mx-auto h-8 w-8 text-slate-600" />
                            <p className="mt-3 font-medium text-slate-300">No shops registered yet</p>
                            <p className="mt-1 text-sm text-slate-500">Create the first shop to get started.</p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[980px] text-left text-sm">
                                <thead className="bg-slate-950/60 text-xs uppercase tracking-wider text-slate-400">
                                    <tr>
                                        <th scope="col" className="px-5 py-3.5">Shop</th>
                                        <th scope="col" className="px-4 py-3.5">Status</th>
                                        <th scope="col" className="px-4 py-3.5">Expiry</th>
                                        <th scope="col" className="px-4 py-3.5 text-right">Users</th>
                                        <th scope="col" className="px-4 py-3.5 text-right">Orders</th>
                                        <th scope="col" className="px-5 py-3.5 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-800/80">
                                    {shops.map((shop) => {
                                        const status = getShopStatus(shop);
                                        const pending = pendingShopId === shop.id;
                                        const expiryDraft = expiryDrafts[shop.id] ?? dateInputValue(shop.expiresAt);
                                        const expiryChanged = expiryDraft !== dateInputValue(shop.expiresAt);
                                        return (
                                            <tr key={shop.id} className="transition-colors hover:bg-slate-800/35">
                                                <td className="px-5 py-4">
                                                    <p className="font-semibold text-slate-100">{shop.name}</p>
                                                    <p className="mt-0.5 text-xs text-slate-500">{shop.slug}</p>
                                                </td>
                                                <td className="px-4 py-4">
                                                    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                                                        status === "Active"
                                                            ? "border-emerald-400/20 bg-emerald-400/10 text-emerald-300"
                                                            : status === "Expired"
                                                                ? "border-amber-400/20 bg-amber-400/10 text-amber-200"
                                                                : "border-rose-400/20 bg-rose-400/10 text-rose-200"
                                                    }`}>
                                                        <span className={`h-1.5 w-1.5 rounded-full ${status === "Active" ? "bg-emerald-400" : status === "Expired" ? "bg-amber-300" : "bg-rose-300"}`} />
                                                        {status}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-4">
                                                    <div className="flex min-w-[220px] items-center gap-2">
                                                        <div className="relative min-w-0 flex-1">
                                                            <CalendarDays className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                                                            <Input
                                                                aria-label={`Expiry date for ${shop.name}`}
                                                                className="dark-autofill h-8 min-w-0 border-slate-700 bg-slate-950/60 pl-8 text-xs text-slate-200"
                                                                type="date"
                                                                value={expiryDraft}
                                                                onChange={(event) => setExpiryDrafts((current) => ({ ...current, [shop.id]: event.target.value }))}
                                                            />
                                                        </div>
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="outline"
                                                            className="h-8 border-slate-700 bg-slate-950/50 px-2 text-xs text-slate-200 hover:bg-slate-800"
                                                            disabled={pending || !expiryChanged}
                                                            onClick={() => void saveExpiry(shop)}
                                                        >
                                                            {pending ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : "Save"}
                                                        </Button>
                                                    </div>
                                                </td>
                                                <td className="px-4 py-4 text-right tabular-nums text-slate-300">{shop._count.users.toLocaleString()}</td>
                                                <td className="px-4 py-4 text-right tabular-nums text-slate-300">{shop._count.orders.toLocaleString()}</td>
                                                <td className="px-5 py-4">
                                                    <div className="flex min-w-[290px] items-center justify-end gap-2">
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="outline"
                                                            className={shop.isActive
                                                                ? "h-8 border-rose-400/25 bg-rose-400/5 px-2.5 text-rose-200 hover:bg-rose-400/15"
                                                                : "h-8 border-emerald-400/25 bg-emerald-400/5 px-2.5 text-emerald-200 hover:bg-emerald-400/15"}
                                                            disabled={pending}
                                                            onClick={() => void updateShop(shop, { isActive: !shop.isActive })}
                                                        >
                                                            {pending ? <LoaderCircle className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <ShieldAlert className="mr-1.5 h-3.5 w-3.5" />}
                                                            {shop.isActive ? "Suspend" : "Activate"}
                                                        </Button>
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="outline"
                                                            className="h-8 border-slate-700 bg-slate-950/50 px-2.5 text-slate-200 hover:border-cyan-400/30 hover:bg-cyan-400/10"
                                                            disabled={pending}
                                                            onClick={() => {
                                                                setResetPassword("");
                                                                setResetError("");
                                                                setResetShop(shop);
                                                            }}
                                                        >
                                                            <KeyRound className="mr-1.5 h-3.5 w-3.5" />
                                                            Reset Password
                                                        </Button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                    <div className="flex items-center justify-between border-t border-slate-800 px-5 py-3 text-xs text-slate-500">
                        <span>{shops.length.toLocaleString()} registered {shops.length === 1 ? "shop" : "shops"}</span>
                        <span className="inline-flex items-center gap-1.5"><Users className="h-3.5 w-3.5" /><Clock3 className="ml-1 h-3.5 w-3.5" />Subscription controls</span>
                    </div>
                </section>
            </div>

            <Dialog open={Boolean(resetShop)} onOpenChange={(open) => {
                if (!open && !resettingPassword) {
                    setResetShop(null);
                    setResetPassword("");
                    setResetError("");
                }
            }}>
                <DialogContent className="border-slate-800 bg-slate-900 text-slate-100 sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Reset Admin password</DialogTitle>
                        <DialogDescription className="text-slate-400">
                            Set a new password for the Admin account at {resetShop?.name}.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={saveAdminPassword} className="space-y-4">
                        {resetError && (
                            <p role="alert" className="rounded-lg border border-rose-400/30 bg-rose-950/50 px-3 py-2 text-sm text-rose-200">
                                {resetError}
                            </p>
                        )}
                        <div className="space-y-2">
                            <Label className={labelClassName} htmlFor="reset-admin-password">New password</Label>
                            <Input
                                id="reset-admin-password"
                                className={fieldClassName}
                                type="password"
                                autoComplete="new-password"
                                minLength={8}
                                value={resetPassword}
                                onChange={(event) => setResetPassword(event.target.value)}
                                required
                            />
                            <p className="text-xs text-slate-500">Use at least 8 characters, including a letter and a number.</p>
                        </div>
                        <DialogFooter>
                            <Button type="button" variant="outline" className="border-slate-700 bg-transparent text-slate-200 hover:bg-slate-800" onClick={() => setResetShop(null)} disabled={resettingPassword}>
                                Cancel
                            </Button>
                            <Button type="submit" className="bg-cyan-500 text-slate-950 hover:bg-cyan-400" disabled={resettingPassword || resetPassword.length < 8}>
                                {resettingPassword && <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />}
                                Reset Password
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </main>
    );
}
