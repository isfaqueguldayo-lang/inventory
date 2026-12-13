import { redirect } from "next/navigation";
import { isMachineActivated } from "@/lib/activation";

export const dynamic = "force-dynamic";

export default async function AuthLayout({
    children,
}: Readonly<{ children: React.ReactNode }>) {
    if (!(await isMachineActivated())) {
        redirect("/setup");
    }

    return children;
}
