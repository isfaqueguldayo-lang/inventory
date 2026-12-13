import { redirect } from "next/navigation";
import { getCurrentMachineId } from "@/lib/license";
import { isMachineActivated } from "@/lib/activation";
import { SetupWizard } from "./SetupWizard";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
    if (await isMachineActivated()) {
        redirect("/login");
    }

    return <SetupWizard machineId={getCurrentMachineId()} />;
}
