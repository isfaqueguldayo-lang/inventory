"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Eye, EyeOff } from "lucide-react";
import { createManagedUser, updateManagedUser } from "@/actions/users";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/use-toast";
import {
    PERMISSION_LABELS,
    roleDefaultPermissions,
    type Permission,
} from "@/lib/permissions";
import type { RoleName } from "@/lib/rbac";

type ManagedUser = Awaited<ReturnType<typeof import("@/actions/users").getManagedUsers>>[number];

const GROUPS: { name: string; permissions: Permission[] }[] = [
    { name: "Dashboard", permissions: ["dashboard.view"] },
    { name: "Products", permissions: ["products.view", "products.manage", "products.delete"] },
    { name: "Orders", permissions: ["orders.view", "orders.create", "orders.progress", "orders.cancel"] },
    { name: "Customers & Ledger", permissions: ["customers.view", "customers.manage", "customers.delete", "ledger.view"] },
    { name: "Payments", permissions: ["payments.receive"] },
    { name: "Purchases", permissions: ["purchases.view", "purchases.manage"] },
    { name: "Inventory", permissions: ["inventory.view", "inventory.adjust"] },
    { name: "Warehouses", permissions: ["warehouses.view", "warehouses.manage"] },
    { name: "Reports", permissions: ["reports.view"] },
    { name: "Settings", permissions: ["settings.view", "settings.manage"] },
    { name: "Suppliers", permissions: ["suppliers.view", "suppliers.manage"] },
    { name: "Categories", permissions: ["categories.view", "categories.manage"] },
    { name: "Qarz", permissions: ["qarz.view", "qarz.manage"] },
    { name: "Administration", permissions: ["audit.view", "users.manage"] },
];

export function UsersPageClient({ users }: { users: ManagedUser[] }) {
    const router = useRouter();
    const [selectedUser, setSelectedUser] = useState<ManagedUser | null>(null);
    const [open, setOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [role, setRole] = useState<RoleName>("Staff");
    const [permissions, setPermissions] = useState<Permission[]>(roleDefaultPermissions("Staff"));
    const [isActive, setIsActive] = useState(true);

    const openEditor = (user?: ManagedUser) => {
        setSelectedUser(user ?? null);
        setName(user?.name ?? "");
        setEmail(user?.email ?? "");
        setPassword("");
        setShowPassword(false);
        const nextRole = user?.role ?? "Staff";
        setRole(nextRole);
        setPermissions(user?.permissions ?? roleDefaultPermissions(nextRole));
        setIsActive(user?.isActive ?? true);
        setOpen(true);
    };

    const togglePermission = (permission: Permission) => {
        setPermissions((current) => current.includes(permission)
            ? current.filter((value) => value !== permission)
            : [...current, permission]);
    };

    const submit = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setSaving(true);
        try {
            const result = selectedUser
                ? await updateManagedUser({
                    id: selectedUser.id,
                    name,
                    email,
                    password: password || undefined,
                    role,
                    permissions,
                    isActive,
                })
                : await createManagedUser({ name, email, password, role, permissions });
            if (!result.ok) {
                toast({ title: "User not saved", description: result.error, variant: "destructive" });
                return;
            }
            toast({ title: selectedUser ? "User updated" : "User created" });
            setPassword("");
            setOpen(false);
            router.refresh();
        } catch (error) {
            console.error("Failed to save user:", error);
            toast({
                title: "User not saved",
                description: error instanceof Error ? error.message : "Please try again.",
                variant: "destructive",
            });
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="space-y-6">
            <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">User Management</h1>
                    <p className="text-sm text-muted-foreground">Create accounts, reset passwords, and control module access.</p>
                </div>
                <Button className="w-full sm:w-auto" onClick={() => openEditor()}>
                    <Plus className="mr-2 h-4 w-4" />Add User
                </Button>
            </header>

            <div className="space-y-3 xl:hidden">
                {users.map((user) => (
                    <article key={user.id} className="space-y-3 rounded-xl border bg-card p-4">
                        <div className="min-w-0">
                            <p className="break-words font-semibold">{user.name}</p>
                            <p className="break-all text-sm text-muted-foreground">{user.email}</p>
                        </div>
                        <div className="grid grid-cols-2 gap-3 border-t pt-3 text-sm">
                            <div>
                                <p className="text-xs text-muted-foreground">Role</p>
                                <p className="font-medium">{user.role}</p>
                            </div>
                            <div>
                                <p className="text-xs text-muted-foreground">Status</p>
                                <p className={user.isActive ? "font-medium text-emerald-600" : "font-medium text-red-600"}>
                                    {user.isActive ? "Active" : "Inactive"}
                                </p>
                            </div>
                            <div className="col-span-2">
                                <p className="text-xs text-muted-foreground">Last login</p>
                                <p>{user.lastLogin ? new Date(user.lastLogin).toLocaleString() : "Never"}</p>
                            </div>
                        </div>
                        <Button variant="outline" className="w-full" onClick={() => openEditor(user)}>
                            <Pencil className="mr-2 h-4 w-4" />Manage user
                        </Button>
                    </article>
                ))}
                {users.length === 0 && (
                    <div className="rounded-lg border p-8 text-center text-sm text-muted-foreground">
                        No users found.
                    </div>
                )}
            </div>

            <div className="hidden overflow-x-auto rounded-lg border bg-card xl:block">
                <table className="w-full text-sm">
                    <thead className="border-b text-left text-muted-foreground">
                        <tr>
                            <th className="p-3 font-medium">Name</th>
                            <th className="p-3 font-medium">Email</th>
                            <th className="p-3 font-medium">Role</th>
                            <th className="p-3 font-medium">Status</th>
                            <th className="p-3 font-medium">Last login</th>
                            <th className="p-3 text-right font-medium">Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {users.map((user) => (
                            <tr key={user.id} className="border-b last:border-0">
                                <td className="p-3 font-medium">{user.name}</td>
                                <td className="p-3">{user.email}</td>
                                <td className="p-3">{user.role}</td>
                                <td className="p-3">
                                    <span className={user.isActive ? "text-emerald-600" : "text-red-600"}>
                                        {user.isActive ? "Active" : "Inactive"}
                                    </span>
                                </td>
                                <td className="p-3 whitespace-nowrap">
                                    {user.lastLogin ? new Date(user.lastLogin).toLocaleString() : "Never"}
                                </td>
                                <td className="p-3 text-right">
                                    <Button variant="outline" size="sm" onClick={() => openEditor(user)}>
                                        <Pencil className="mr-2 h-4 w-4" />Manage
                                    </Button>
                                </td>
                            </tr>
                        ))}
                        {users.length === 0 && (
                            <tr><td colSpan={6} className="p-8 text-center text-muted-foreground">No users found.</td></tr>
                        )}
                    </tbody>
                </table>
            </div>

            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>{selectedUser ? "Manage user" : "Create user"}</DialogTitle>
                        <DialogDescription>
                            Passwords are stored securely and cannot be viewed later. Set a new password here to reset it.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submit} className="space-y-5">
                        <div className="grid gap-4 md:grid-cols-2">
                            <div className="space-y-2">
                                <Label htmlFor="managed-user-name">Name</Label>
                                <Input id="managed-user-name" value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={255} required />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="managed-user-email">Email</Label>
                                <Input id="managed-user-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={255} required />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="managed-user-password">{selectedUser ? "New password (optional)" : "Password"}</Label>
                                <div className="flex gap-2">
                                    <Input
                                        id="managed-user-password"
                                        type={showPassword ? "text" : "password"}
                                        value={password}
                                        onChange={(event) => setPassword(event.target.value)}
                                        minLength={8}
                                        maxLength={72}
                                        required={!selectedUser}
                                        autoComplete="new-password"
                                    />
                                    <Button type="button" variant="outline" size="icon" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Hide password" : "Show password"}>
                                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                    </Button>
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="managed-user-role">Role</Label>
                                <select
                                    id="managed-user-role"
                                    value={role}
                                    onChange={(event) => {
                                        const nextRole = event.target.value as RoleName;
                                        setRole(nextRole);
                                        setPermissions(roleDefaultPermissions(nextRole));
                                    }}
                                    className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                                >
                                    {(["Staff", "Manager", "Admin"] as const).map((value) => <option key={value} value={value}>{value}</option>)}
                                </select>
                            </div>
                        </div>

                        {selectedUser && (
                            <label className="flex items-center gap-2 text-sm">
                                <input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} />
                                Account active
                            </label>
                        )}

                        <section className="space-y-3">
                            <div>
                                <h3 className="font-semibold">Permissions</h3>
                                <p className="text-xs text-muted-foreground">Role defaults are preselected. User Management remains Admin-only.</p>
                            </div>
                            <div className="grid gap-3 md:grid-cols-2">
                                {GROUPS.map((group) => (
                                    <fieldset key={group.name} className="space-y-2 rounded-md border p-3">
                                        <legend className="px-1 text-sm font-medium">{group.name}</legend>
                                        {group.permissions.map((permission) => (
                                            <label key={permission} className="flex items-center gap-2 text-sm">
                                                <input
                                                    type="checkbox"
                                                    checked={permissions.includes(permission)}
                                                    disabled={
                                                        role === "Admin" ||
                                                        permission === "users.manage" ||
                                                        permission === "audit.view"
                                                    }
                                                    onChange={() => togglePermission(permission)}
                                                />
                                                {PERMISSION_LABELS[permission]}
                                            </label>
                                        ))}
                                    </fieldset>
                                ))}
                            </div>
                        </section>

                        <div className="flex justify-end gap-2">
                            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={saving}>Cancel</Button>
                            <Button type="submit" disabled={saving}>
                                {saving ? "Saving..." : selectedUser ? "Save user" : "Create user"}
                            </Button>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}
