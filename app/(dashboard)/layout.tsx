import { redirect } from "next/navigation";
import { isMachineActivated } from "@/lib/activation";
import { DashboardShell } from "./DashboardShell";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
    children,
}: Readonly<{ children: React.ReactNode }>) {
    if (!(await isMachineActivated())) {
        redirect("/setup");
    }

    return <DashboardShell>{children}</DashboardShell>;
}
