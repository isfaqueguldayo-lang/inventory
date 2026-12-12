import { getCustomerLedger } from "@/actions/customers";
import { CustomerLedgerClient } from "@/components/customers/CustomerLedgerClient";
import { requireRole } from "@/lib/rbac";
import { getEffectivePermissions } from "@/lib/permissions";

export default async function CustomerLedgerPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = await params;
    const [ledger, user] = await Promise.all([
        getCustomerLedger(id),
        requireRole(),
    ]);
    const canReceivePayments = getEffectivePermissions(user.role, user.permissions).includes("payments.receive");

    return <CustomerLedgerClient ledger={ledger} canReceivePayments={canReceivePayments} />;
}
