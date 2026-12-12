"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
    LayoutDashboard,
    Package,
    ShoppingCart,
    Users,
    Truck,
    Building2,
    ClipboardList,
    BarChart3,
    Settings,
    LogOut,
    ChevronLeft,
    ChevronRight,
    Box,
    Warehouse,
    FileText,
    HandCoins,
    CalendarDays,
    type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
    Sheet,
    SheetContent,
    SheetHeader,
    SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { signOut } from "next-auth/react";
import { useSession } from "next-auth/react";
import { getCurrentUser } from "@/actions/auth";
import { canAccessModule, isPermission, type Permission } from "@/lib/permissions";
import type { RoleName } from "@/lib/rbac";

type MenuItem = {
    title: string;
    icon: LucideIcon;
    href: string;
    module?: string;
    adminOnly?: boolean;
};

const menuItems: MenuItem[] = [
    {
        title: "Dashboard",
        icon: LayoutDashboard,
        href: "/dashboard",
        module: "dashboard",
    },
    {
        title: "Products",
        icon: Package,
        href: "/dashboard/products",
        module: "products",
    },

    // ✅ Categories page ko Boxes naam se show karo
    {
        title: "Boxes",
        icon: Box,
        href: "/dashboard/categories",
        module: "categories",
    },

    {
        title: "Orders",
        icon: ShoppingCart,
        href: "/dashboard/orders",
        module: "orders",
    },
    {
        title: "Customers",
        icon: Users,
        href: "/dashboard/customers",
        module: "customers",
    },
    {
        title: "Qarz / Credit",
        icon: HandCoins,
        href: "/dashboard/qarz",
        module: "qarz",
    },
    {
        title: "Suppliers",
        icon: Truck,
        href: "/dashboard/suppliers",
        module: "suppliers",
    },
    {
        title: "Purchases",
        icon: ClipboardList,
        href: "/dashboard/purchases",
        module: "purchases",
    },
    {
        title: "Inventory",
        icon: Warehouse,
        href: "/dashboard/inventory",
        module: "inventory",
    },
    {
        title: "Warehouses",
        icon: Building2,
        href: "/dashboard/warehouses",
        module: "warehouses",
    },
    {
        title: "Reports",
        icon: BarChart3,
        href: "/dashboard/reports",
        module: "reports",
    },
    {
        title: "Daily Report",
        icon: CalendarDays,
        href: "/dashboard/daily-report",
        module: "reports",
    },
    {
        title: "Audit Logs",
        icon: FileText,
        href: "/dashboard/audit",
        adminOnly: true,
    },
    {
        title: "Settings",
        icon: Settings,
        href: "/dashboard/settings",
        module: "settings",
    },
    {
        title: "User Management",
        icon: Users,
        href: "/dashboard/users",
        adminOnly: true,
    },
];

interface SidebarProps {
    isCollapsed: boolean;
    toggleSidebar: () => void;
    mobileOpen?: boolean;
    onMobileOpenChange?: (open: boolean) => void;
}

function SidebarNav({
    collapsed,
    onNavigate,
    role,
    permissions,
}: {
    collapsed: boolean;
    onNavigate?: () => void;
    role: RoleName | null;
    permissions: Permission[] | null;
}) {
    const pathname = usePathname();

    return (
        <>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
                {menuItems.map((item) => {
                    if (item.adminOnly && role !== "Admin") return null;
                    if (item.module && role && !canAccessModule(role, permissions, item.module)) return null;
                    const isActive =
                        item.href === "/dashboard"
                            ? pathname === "/dashboard"
                            : pathname === item.href ||
                              pathname.startsWith(item.href + "/");

                    return (
                        <Link
                            key={item.href}
                            href={item.href}
                            onClick={onNavigate}
                            className={cn(
                                "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors",
                                isActive
                                    ? "bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300"
                                    : "text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800",
                                collapsed && "justify-center px-2"
                            )}
                        >
                            <item.icon
                                className={cn(
                                    "h-5 w-5 shrink-0",
                                    isActive && "text-blue-700 dark:text-blue-300"
                                )}
                            />
                            {!collapsed && <span>{item.title}</span>}
                        </Link>
                    );
                })}
            </nav>

            <div className="border-t border-gray-200 dark:border-gray-800 p-3">
                <Button
                    variant="ghost"
                    className={cn(
                        "w-full justify-start text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950",
                        collapsed && "justify-center px-2"
                    )}
                    onClick={() => signOut()}
                >
                    <LogOut className="h-5 w-5 shrink-0" />
                    {!collapsed && <span className="ml-3">Logout</span>}
                </Button>
            </div>
        </>
    );
}

export function Sidebar({
    isCollapsed,
    toggleSidebar,
    mobileOpen = false,
    onMobileOpenChange,
}: SidebarProps) {
    const { data: session } = useSession();
    const [liveAccess, setLiveAccess] = useState<{
        role: string;
        permissions: Permission[] | null;
    } | null>();

    useEffect(() => {
        let mounted = true;
        getCurrentUser()
            .then((user) => {
                if (mounted) {
                    setLiveAccess(user
                        ? { role: user.role, permissions: user.permissions }
                        : null);
                }
            })
            .catch((error: unknown) => {
                console.error("Unable to refresh navigation permissions:", error);
            });
        return () => { mounted = false; };
    }, []);

    const rawRole = liveAccess === undefined ? session?.user?.role : liveAccess?.role;
    const role: RoleName | null = rawRole === "Admin" || rawRole === "Manager" || rawRole === "Staff"
        ? rawRole
        : null;
    const sessionPermissions = Array.isArray(session?.user?.permissions)
        ? session.user.permissions.filter(isPermission)
        : null;
    const permissions = liveAccess === undefined ? sessionPermissions : liveAccess?.permissions ?? null;

    return (
        <>
            <aside
                className={cn(
                    "hidden lg:flex fixed left-0 top-0 z-40 h-screen bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-800 transition-all duration-300 flex-col",
                    isCollapsed ? "w-16" : "w-64"
                )}
            >
                <div className="flex items-center justify-between h-16 px-4 border-b border-gray-200 dark:border-gray-800">
                    {!isCollapsed && (
                        <span className="text-xl font-bold text-blue-600 dark:text-blue-400">
                            Inventory
                        </span>
                    )}

                    <Button
                        variant="ghost"
                        size="icon"
                        onClick={toggleSidebar}
                        className="ml-auto"
                        aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                    >
                        {isCollapsed ? (
                            <ChevronRight className="h-4 w-4" />
                        ) : (
                            <ChevronLeft className="h-4 w-4" />
                        )}
                    </Button>
                </div>

                <SidebarNav collapsed={isCollapsed} role={role} permissions={permissions} />
            </aside>

            <Sheet open={mobileOpen} onOpenChange={onMobileOpenChange}>
                <SheetContent side="left" className="flex w-72 max-w-[85vw] flex-col p-0">
                    <SheetHeader className="h-16 px-4 border-b border-gray-200 dark:border-gray-800 flex flex-row items-center justify-between space-y-0">
                        <SheetTitle className="text-xl font-bold text-blue-600 dark:text-blue-400">
                            Inventory
                        </SheetTitle>
                    </SheetHeader>
                    <SidebarNav
                        collapsed={false}
                        onNavigate={() => onMobileOpenChange?.(false)}
                        role={role}
                        permissions={permissions}
                    />
                </SheetContent>
            </Sheet>
        </>
    );
}