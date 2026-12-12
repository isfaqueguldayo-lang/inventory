import type { RoleName } from "@/lib/rbac";

export const PERMISSIONS = [
    "dashboard.view",
    "products.view",
    "products.manage",
    "products.delete",
    "orders.view",
    "orders.create",
    "orders.progress",
    "orders.cancel",
    "customers.view",
    "customers.manage",
    "customers.delete",
    "ledger.view",
    "payments.receive",
    "purchases.view",
    "purchases.manage",
    "inventory.view",
    "inventory.adjust",
    "warehouses.view",
    "warehouses.manage",
    "reports.view",
    "settings.view",
    "settings.manage",
    "backup.download",
    "users.manage",
    "suppliers.view",
    "suppliers.manage",
    "categories.view",
    "categories.manage",
    "qarz.view",
    "qarz.manage",
    "audit.view",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const PERMISSION_LABELS: Record<Permission, string> = {
    "dashboard.view": "Dashboard",
    "products.view": "View products",
    "products.manage": "Create or edit products",
    "products.delete": "Delete products",
    "orders.view": "View orders",
    "orders.create": "Create orders",
    "orders.progress": "Progress orders",
    "orders.cancel": "Cancel orders",
    "customers.view": "View customers",
    "customers.manage": "Create or edit customers",
    "customers.delete": "Delete customers",
    "ledger.view": "View customer ledgers",
    "payments.receive": "Receive payments",
    "purchases.view": "View purchases",
    "purchases.manage": "Manage purchases",
    "inventory.view": "View stock and history",
    "inventory.adjust": "Adjust stock",
    "warehouses.view": "View warehouses",
    "warehouses.manage": "Manage warehouses and transfers",
    "reports.view": "View reports",
    "settings.view": "View settings",
    "settings.manage": "Change shop settings",
    "backup.download": "Download backups",
    "users.manage": "Manage users (Admin only)",
    "suppliers.view": "View suppliers",
    "suppliers.manage": "Manage suppliers",
    "categories.view": "View categories",
    "categories.manage": "Manage categories",
    "qarz.view": "View Qarz",
    "qarz.manage": "Manage Qarz",
    "audit.view": "View audit logs (Admin only)",
};

const ALL_PERMISSIONS: Permission[] = [...PERMISSIONS];

const ROLE_DEFAULTS: Record<RoleName, Permission[]> = {
    Admin: ALL_PERMISSIONS,
    Manager: ALL_PERMISSIONS.filter((permission) =>
        permission !== "users.manage" && permission !== "audit.view"
    ),
    Staff: [
        "dashboard.view",
        "products.view",
        "orders.view",
        "orders.create",
        "orders.progress",
        "customers.view",
        "customers.manage",
        "ledger.view",
        "payments.receive",
        "settings.view",
        "backup.download",
    ],
};

const permissionSet = new Set<string>(PERMISSIONS);

export function isPermission(value: unknown): value is Permission {
    return typeof value === "string" && permissionSet.has(value);
}

export function roleDefaultPermissions(role: RoleName): Permission[] {
    return [...ROLE_DEFAULTS[role]];
}

export function getEffectivePermissions(
    role: RoleName,
    assigned: readonly Permission[] | null
): Permission[] {
    if (role === "Admin") return [...ALL_PERMISSIONS];
    return assigned === null ? roleDefaultPermissions(role) : [...assigned];
}

export function hasPermission(
    role: RoleName,
    assigned: readonly Permission[] | null,
    permission: Permission
) {
    if (role === "Admin") return true;
    if (permission === "users.manage" || permission === "audit.view") return false;
    const permissions = getEffectivePermissions(role, assigned);
    if (permissions.includes(permission)) return true;
    if (!permission.endsWith(".view")) return false;
    const moduleName = permission.slice(0, -".view".length);
    return permissions.some((assignedPermission) =>
        assignedPermission === `${moduleName}.manage` ||
        assignedPermission === `${moduleName}.delete` ||
        assignedPermission === `${moduleName}.adjust`
    );
}

export function canAccessModule(
    role: RoleName,
    assigned: readonly Permission[] | null,
    module: string
) {
    return getEffectivePermissions(role, assigned).some(
        (permission) =>
            permission === `${module}.view` ||
            permission === `${module}.manage` ||
            permission === `${module}.delete` ||
            permission === `${module}.adjust`
    );
}
