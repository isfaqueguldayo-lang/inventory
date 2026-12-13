import { createPublicKey, verify as verifySignature } from "node:crypto";
import { LICENSE_PUBLIC_KEY } from "./license-public";
import { getCurrentMachineId } from "../electron/machine-id";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const BASE32_SIGNATURE_LENGTH = 103;
const MACHINE_ID_PATTERN = /^PC-[A-F0-9]{4}(?:-[A-F0-9]{4}){2}$/;
const publicKey = createPublicKey(LICENSE_PUBLIC_KEY);

export { getCurrentMachineId };

export function normalizeMachineId(machineId: string): string | null {
    if (typeof machineId !== "string") {
        return null;
    }

    const normalized = machineId.trim().toUpperCase();
    return MACHINE_ID_PATTERN.test(normalized) ? normalized : null;
}

export function formatLicenseKey(signature: Buffer): string {
    if (signature.length !== 64) {
        throw new Error("An Ed25519 signature must be 64 bytes.");
    }

    return `KEY-${encodeBase32(signature)}`;
}

export function verifyLicenseKey(machineId: string, inputKey: string): boolean {
    if (typeof inputKey !== "string") {
        return false;
    }

    const normalizedMachineId = normalizeMachineId(machineId);
    const normalizedKey = inputKey.trim().toUpperCase();
    if (!normalizedMachineId || !normalizedKey.startsWith("KEY-")) {
        return false;
    }

    const encodedSignature = normalizedKey.slice(4);
    if (!/^[A-Z2-7]+(?:-[A-Z2-7]+)*$/.test(encodedSignature)) {
        return false;
    }

    const signature = decodeBase32(encodedSignature.replace(/-/g, ""));
    if (!signature) {
        return false;
    }

    return verifySignature(
        null,
        Buffer.from(normalizedMachineId, "utf8"),
        publicKey,
        signature
    );
}

function encodeBase32(input: Buffer): string {
    let accumulator = 0;
    let bits = 0;
    let output = "";

    for (const byte of input) {
        accumulator = (accumulator << 8) | byte;
        bits += 8;
        while (bits >= 5) {
            bits -= 5;
            output += BASE32_ALPHABET[(accumulator >>> bits) & 31];
            accumulator &= (1 << bits) - 1;
        }
    }

    if (bits > 0) {
        output += BASE32_ALPHABET[(accumulator << (5 - bits)) & 31];
    }

    return output;
}

function decodeBase32(input: string): Buffer | null {
    if (input.length !== BASE32_SIGNATURE_LENGTH) {
        return null;
    }

    let accumulator = 0;
    let bits = 0;
    const bytes: number[] = [];

    for (const character of input) {
        const value = BASE32_ALPHABET.indexOf(character);
        if (value < 0) {
            return null;
        }

        accumulator = (accumulator << 5) | value;
        bits += 5;
        if (bits >= 8) {
            bits -= 8;
            bytes.push((accumulator >>> bits) & 255);
            accumulator &= (1 << bits) - 1;
        }
    }

    if (bytes.length !== 64 || bits !== 3 || accumulator !== 0) {
        return null;
    }

    return Buffer.from(bytes);
}
