import "server-only";

import { prisma } from "@/lib/prisma";
import { getCurrentMachineId } from "@/lib/license";

export async function isMachineActivated(): Promise<boolean> {
    const config = await prisma.systemConfig.findUnique({
        where: { id: "default" },
        select: { machineId: true, isActivated: true },
    });

    return Boolean(
        config?.isActivated && config.machineId === getCurrentMachineId()
    );
}
