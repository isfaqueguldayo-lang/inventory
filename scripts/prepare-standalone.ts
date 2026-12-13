import { cpSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";

const projectRoot = process.cwd();
const standaloneRoot = path.join(projectRoot, ".next", "standalone");
const staticSource = path.join(projectRoot, ".next", "static");
const publicSource = path.join(projectRoot, "public");
const staticTarget = path.join(standaloneRoot, ".next", "static");
const publicTarget = path.join(standaloneRoot, "public");

if (!existsSync(path.join(standaloneRoot, "server.js"))) {
    throw new Error("Next.js standalone server was not generated.");
}
if (!existsSync(staticSource) || !existsSync(publicSource)) {
    throw new Error("Next.js static assets or public directory are missing.");
}

mkdirSync(path.dirname(staticTarget), { recursive: true });
cpSync(staticSource, staticTarget, { recursive: true, force: true });
cpSync(publicSource, publicTarget, { recursive: true, force: true });

console.log("Prepared standalone Next.js server with static and public assets.");
