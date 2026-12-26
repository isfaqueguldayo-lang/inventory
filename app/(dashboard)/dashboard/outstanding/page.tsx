import { getOutstandingCustomers } from "@/actions/dashboard";
import { OutstandingPageClient } from "@/components/dashboard/OutstandingPageClient";
import { requireRole } from "@/lib/rbac";
import { getEffectivePermissions } from "@/lib/permissions";

export default async function OutstandingPage() {
    const [customers, user] = await Promise.all([
        getOutstandingCustomers(),
        requireRole(),
    ]);
    const canReceivePayments = getEffectivePermissions(user.role, user.permissions).includes("payments.receive");

    return <OutstandingPageClient customers={customers} canReceivePayments={canReceivePayments} />;
}
