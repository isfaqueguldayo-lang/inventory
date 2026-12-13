const { createHash } = require("node:crypto");
const os = require("node:os");

function getCurrentMachineId() {
    const macAddresses = Object.values(os.networkInterfaces())
        .flatMap((interfaces) => interfaces ?? [])
        .filter((network) => !network.internal && network.mac !== "00:00:00:00:00:00")
        .map((network) => network.mac.toLowerCase())
        .sort();

    const fingerprint = [
        os.hostname().trim().toLowerCase(),
        os.platform(),
        os.arch(),
        os.cpus()[0]?.model.trim().toLowerCase() ?? "unknown-cpu",
        macAddresses.join(",") || "no-network-mac",
    ].join("|");
    const digest = createHash("sha256").update(fingerprint).digest("hex").toUpperCase();

    return `PC-${digest.slice(0, 4)}-${digest.slice(4, 8)}-${digest.slice(8, 12)}`;
}

module.exports = { getCurrentMachineId };
