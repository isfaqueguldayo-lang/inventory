import { execFileSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

const projectRoot = process.cwd();
const schemaPath = path.join(projectRoot, "prisma", "schema.prisma");
const templatePath = path.join(projectRoot, "prisma", "template.db");
const prismaCliPath = path.join(
    projectRoot,
    "node_modules",
    "prisma",
    "build",
    "index.js"
);
const databaseUrl = `file:${templatePath.replace(/\\/g, "/")}`;

async function main() {
    for (const suffix of ["", "-journal", "-wal", "-shm"]) {
        rmSync(`${templatePath}${suffix}`, { force: true });
    }

    process.env.DATABASE_URL = databaseUrl;
    execFileSync(
        process.execPath,
        [prismaCliPath, "db", "push", "--schema", schemaPath, "--skip-generate"],
        {
            cwd: projectRoot,
            env: { ...process.env, DATABASE_URL: databaseUrl },
            stdio: "inherit",
        }
    );

    const prisma = new PrismaClient();
    try {
        await prisma.$transaction(async (transaction) => {
            await Promise.all([
                transaction.role.upsert({
                    where: { name: "Admin" },
                    update: {},
                    create: {
                        name: "Admin",
                        description: "Full system access",
                    },
                }),
                transaction.role.upsert({
                    where: { name: "Manager" },
                    update: {},
                    create: {
                        name: "Manager",
                        description: "Product, order, and report access",
                    },
                }),
                transaction.role.upsert({
                    where: { name: "Staff" },
                    update: {},
                    create: {
                        name: "Staff",
                        description: "Product and order access only",
                    },
                }),
            ]);

            await transaction.systemConfig.upsert({
                where: { id: "default" },
                update: {},
                create: {
                    id: "default",
                    machineId: "",
                    licenseKey: "",
                    isActivated: false,
                },
            });
        });
    } finally {
        await prisma.$disconnect();
    }

    if (!existsSync(templatePath)) {
        throw new Error("Prisma did not create the SQLite database template.");
    }
    console.log(`Created clean SQLite template at ${templatePath}`);
}

void main().catch((error: unknown) => {
    console.error("Failed to prepare SQLite database template:", error);
    process.exitCode = 1;
});
