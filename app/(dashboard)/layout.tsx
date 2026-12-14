import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { requireShopContext, TenantAccessError } from "@/lib/tenant";
import { DashboardShell } from "./DashboardShell";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
    children,
}: Readonly<{ children: React.ReactNode }>) {
    const session = await auth();
    if (!session?.user?.id) redirect("/login");
    if (session.user.isSuperAdmin) redirect("/super-admin");
    try {
        await requireShopContext();
    } catch (error) {
        if (error instanceof TenantAccessError) {
            redirect(error.message === "Shop subscription inactive or expired"
                ? "/login?error=shopInactive"
                : "/login");
        }
        throw error;
    }

    return <DashboardShell>{children}</DashboardShell>;
}
