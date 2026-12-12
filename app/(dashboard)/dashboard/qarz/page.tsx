import { getCustomers } from "@/actions/customers";
import { getQarzData } from "@/actions/qarz";
import { QarzPageClient } from "@/components/qarz/QarzPageClient";

export default async function QarzPage() {
    const [qarz, customers] = await Promise.all([getQarzData(), getCustomers()]);

    return (
        <QarzPageClient
            loans={qarz.loans}
            tiers={qarz.tiers}
            customers={customers.map(({ id, name }) => ({ id, name }))}
        />
    );
}
