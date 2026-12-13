import { createPrivateKey, sign, type KeyObject } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { formatLicenseKey, normalizeMachineId } from "../lib/license";

async function main() {
    const machineId = normalizeMachineId(process.argv[2] ?? "");

    if (!machineId) {
        console.error("Usage: npx tsx scripts/generate-key.ts <MACHINE_ID>");
        process.exitCode = 1;
        return;
    }

    const privateKeyPath = resolve(process.cwd(), ".license-private.pem");
    let privateKey: KeyObject;
    try {
        privateKey = createPrivateKey(readFileSync(privateKeyPath));
    } catch (error) {
        if (
            error instanceof Error &&
            "code" in error &&
            error.code === "ENOENT"
        ) {
            throw new Error(
                "Private signing key not found. Run npx tsx scripts/init-keys.ts on the developer machine first."
            );
        }
        throw error;
    }

    if (privateKey.asymmetricKeyType !== "ed25519") {
        throw new Error("The local license signing key is not an Ed25519 private key.");
    }

    const signature = sign(null, Buffer.from(machineId, "utf8"), privateKey);
    console.log(formatLicenseKey(signature));
}

void main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
});
