import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
    const roles = await Promise.all([
        prisma.role.upsert({
            where: { name: "Admin" },
            update: { description: "Full shop access" },
            create: { name: "Admin", description: "Full shop access" },
        }),
        prisma.role.upsert({
            where: { name: "Manager" },
            update: { description: "Operational shop access" },
            create: { name: "Manager", description: "Operational shop access" },
        }),
        prisma.role.upsert({
            where: { name: "Staff" },
            update: { description: "Limited shop access" },
            create: { name: "Staff", description: "Limited shop access" },
        }),
    ]);

    const existingSuperAdmin = await prisma.user.findFirst({
        where: { isSuperAdmin: true },
        select: { id: true, shopId: true },
    });
    if (existingSuperAdmin) {
        if (existingSuperAdmin.shopId !== null) {
            throw new Error("Existing Super Admin must not be assigned to a shop.");
        }
        console.log("Super Admin already exists; no account changes made.");
        return;
    }

    const email = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
    const password = process.env.SUPER_ADMIN_PASSWORD;
    if (!email || !password) {
        throw new Error("Set SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD to seed the Super Admin.");
    }
    if (password.length < 8 || password.length > 72) {
        throw new Error("SUPER_ADMIN_PASSWORD must be between 8 and 72 characters.");
    }

    const existingEmail = await prisma.user.findUnique({ where: { email } });
    if (existingEmail) {
        throw new Error("SUPER_ADMIN_EMAIL is already assigned to another user.");
    }

    const adminRole = roles.find((role) => role.name === "Admin");
    if (!adminRole) throw new Error("Admin role could not be seeded.");

    await prisma.user.create({
        data: {
            email,
            passwordHash: await bcrypt.hash(password, 10),
            name: "Super Admin",
            roleId: adminRole.id,
            isActive: true,
            isSuperAdmin: true,
            shopId: null,
        },
    });
    console.log("Super Admin account created.");
}

main()
    .catch((error) => {
        console.error("Seed failed:", error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
