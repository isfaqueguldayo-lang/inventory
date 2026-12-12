"use client";

import { useState } from "react";
import { Sidebar } from "@/components/layouts/Sidebar";
import { Navbar } from "@/components/layouts/Navbar";
import { cn } from "@/lib/utils";

export default function DashboardLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

    const toggleSidebar = () => {
        setIsSidebarCollapsed((prev) => !prev);
    };

    return (
        <div className="min-h-screen bg-gray-50 dark:bg-gray-950 overflow-x-hidden">
            <Sidebar
                isCollapsed={isSidebarCollapsed}
                toggleSidebar={toggleSidebar}
                mobileOpen={isMobileMenuOpen}
                onMobileOpenChange={setIsMobileMenuOpen}
            />
            <div
                className={cn(
                    "min-w-0 transition-all duration-300 ml-0",
                    isSidebarCollapsed ? "lg:ml-16" : "lg:ml-64"
                )}
            >
                <Navbar onMenuClick={() => setIsMobileMenuOpen(true)} />
                <main className="p-3 sm:p-4 md:p-6">{children}</main>
            </div>
        </div>
    );
}