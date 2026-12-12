import type { ReactNode } from "react";
import { requirePermission } from "@/lib/rbac";

export default async function NewProductLayout({ children }: { children: ReactNode }) {
    await requirePermission("products.manage");
    return children;
}
