import { getOutstandingCustomers } from "@/actions/dashboard";
import { OutstandingPageClient } from "@/components/dashboard/OutstandingPageClient";

export default async function OutstandingPage() {
    const customers = await getOutstandingCustomers();

    return <OutstandingPageClient customers={customers} />;
}
