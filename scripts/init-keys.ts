import { generateKeyPairSync } from "node:crypto";
import { existsSync, unlinkSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const privateKeyPath = resolve(process.cwd(), ".license-private.pem");
const publicKeyPath = resolve(process.cwd(), "lib", "license-public.ts");

if (existsSync(privateKeyPath) || existsSync(publicKeyPath)) {
    throw new Error(
        "A license key file already exists. Refusing to overwrite the signing keypair."
    );
}

const { privateKey, publicKey } = generateKeyPairSync("ed25519");
const privatePem = privateKey.export({ type: "pkcs8", format: "pem" });
const publicPem = publicKey.export({ type: "spki", format: "pem" });
let privateKeyCreated = false;

try {
    writeFileSync(privateKeyPath, privatePem, {
        encoding: "utf8",
        flag: "wx",
        mode: 0o600,
    });
    privateKeyCreated = true;
    writeFileSync(
        publicKeyPath,
        `export const LICENSE_PUBLIC_KEY = ${JSON.stringify(publicPem)};\n`,
        { encoding: "utf8", flag: "wx" }
    );
} catch (error) {
    if (privateKeyCreated) {
        unlinkSync(privateKeyPath);
    }
    throw error;
}

console.log("Generated the Ed25519 license keypair.");
console.log("Private signing key: .license-private.pem (keep this file off client PCs).");
console.log("Public verification key embedded in lib/license-public.ts.");
