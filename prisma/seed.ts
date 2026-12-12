import { randomBytes } from "crypto";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
    console.log("🌱 Starting seed...");

    // Create roles
    const roles = await Promise.all([
        prisma.role.upsert({
            where: { name: "Admin" },
            update: {},
            create: {
                name: "Admin",
                description: "Full system access",
            },
        }),
        prisma.role.upsert({
            where: { name: "Manager" },
            update: {},
            create: {
                name: "Manager",
                description: "Product, order, and report access",
            },
        }),
        prisma.role.upsert({
            where: { name: "Staff" },
            update: {},
            create: {
                name: "Staff",
                description: "Product and order access only",
            },
        }),
    ]);

    console.log("✅ Roles created");

    // Create admin user
    const adminRole = await prisma.role.findUnique({
        where: { name: "Admin" },
    });

    if (adminRole) {
        const adminEmail = process.env.SEED_ADMIN_EMAIL ?? "admin@example.com";
        let adminPassword = process.env.SEED_ADMIN_PASSWORD;
        if (!adminPassword) {
            if (process.env.NODE_ENV === "production") {
                throw new Error("Set SEED_ADMIN_PASSWORD before seeding production");
            }
            adminPassword = randomBytes(9).toString("base64url");
            console.log(`🔑 Generated admin password (shown once): ${adminPassword}`);
        }
        const hashedPassword = await bcrypt.hash(adminPassword, 10);
        await prisma.user.upsert({
            where: { email: adminEmail },
            update: {},
            create: {
                email: adminEmail,
                passwordHash: hashedPassword,
                name: "Admin User",
                roleId: adminRole.id,
                isActive: true,
            },
        });
        console.log("✅ Admin user created");
    }

    // Create Boxes
    const Boxes = await Promise.all([
        prisma.category.upsert({
            where: { name: "Electronics" },
            update: {},
            create: {
                name: "Electronics",
                description: "Electronic devices and accessories",
            },
        }),
        prisma.category.upsert({
            where: { name: "Clothing" },
            update: {},
            create: {
                name: "Clothing",
                description: "Apparel and fashion items",
            },
        }),
        prisma.category.upsert({
            where: { name: "Food & Beverages" },
            update: {},
            create: {
                name: "Food & Beverages",
                description: "Food products and beverages",
            },
        }),
        prisma.category.upsert({
            where: { name: "Books" },
            update: {},
            create: {
                name: "Books",
                description: "Books and publications",
            },
        }),
    ]);

    console.log("✅ Boxes created");

    // Create suppliers
    const suppliers = await Promise.all([
        prisma.supplier.upsert({
            where: { id: "11111111-1111-4111-8111-111111111101" },
            update: {},
            create: {
                id: "11111111-1111-4111-8111-111111111101",
                name: "Tech Distributors Inc.",
                email: "info@techdist.com",
                phone: "+1-555-0101",
                address: "123 Tech Park, Silicon Valley, CA",
                company: "Tech Distributors Inc.",
            },
        }),
        prisma.supplier.upsert({
            where: { id: "11111111-1111-4111-8111-111111111102" },
            update: {},
            create: {
                id: "11111111-1111-4111-8111-111111111102",
                name: "Fashion Wholesale Co.",
                email: "sales@fashionwholesale.com",
                phone: "+1-555-0102",
                address: "456 Fashion Ave, New York, NY",
                company: "Fashion Wholesale Co.",
            },
        }),
    ]);

    console.log("✅ Suppliers created");

    // Create warehouses
    const warehouses = await Promise.all([
        prisma.warehouse.upsert({
            where: { id: "22222222-2222-4222-8222-222222222201" },
            update: {},
            create: {
                id: "22222222-2222-4222-8222-222222222201",
                name: "Main Warehouse",
                location: "123 Main St, City Center",
                isActive: true,
            },
        }),
        prisma.warehouse.upsert({
            where: { id: "22222222-2222-4222-8222-222222222202" },
            update: {},
            create: {
                id: "22222222-2222-4222-8222-222222222202",
                name: "Secondary Warehouse",
                location: "456 Secondary Ave, Industrial Park",
                isActive: true,
            },
        }),
    ]);

    console.log("✅ Warehouses created");

    // Create products
    const electronicsCategory = Boxes.find(c => c.name === "Electronics");
    const clothingCategory = Boxes.find(c => c.name === "Clothing");
    const techSupplier = suppliers.find(s => s.name === "Tech Distributors Inc.");
    const mainWarehouse = warehouses.find(w => w.name === "Main Warehouse");

    if (electronicsCategory && techSupplier && mainWarehouse) {
        const products = await Promise.all([
            prisma.product.upsert({
                where: { sku: "LAPTOP-001" },
                update: {},
                create: {
                    name: "Premium Laptop",
                    sku: "LAPTOP-001",
                    barcode: "1234567890123",
                    categoryId: electronicsCategory.id,
                    supplierId: techSupplier.id,
                    purchasePrice: 800.00,
                    sellingPrice: 1200.00,
                    stockQuantity: 50,
                    minimumStock: 10,
                    description: "High-performance laptop with 16GB RAM, 512GB SSD",
                    imageUrl: "/images/laptop.jpg",
                    warehouseId: mainWarehouse.id,
                    isActive: true,
                },
            }),
            prisma.product.upsert({
                where: { sku: "PHONE-001" },
                update: {},
                create: {
                    name: "Smartphone Pro",
                    sku: "PHONE-001",
                    barcode: "1234567890124",
                    categoryId: electronicsCategory.id,
                    supplierId: techSupplier.id,
                    purchasePrice: 500.00,
                    sellingPrice: 800.00,
                    stockQuantity: 100,
                    minimumStock: 20,
                    description: "Latest smartphone with 5G, 256GB storage",
                    imageUrl: "/images/phone.jpg",
                    warehouseId: mainWarehouse.id,
                    isActive: true,
                },
            }),
        ]);

        console.log("✅ Products created");
    }

    // Create customers
    const customers = await Promise.all([
        prisma.customer.upsert({
            where: { email: "john.doe@example.com" },
            update: {},
            create: {
                name: "John Doe",
                email: "john.doe@example.com",
                phone: "+1-555-0201",
                city: "New York",
                address: "789 Customer St, New York, NY",
            },
        }),
        prisma.customer.upsert({
            where: { email: "jane.smith@example.com" },
            update: {},
            create: {
                name: "Jane Smith",
                email: "jane.smith@example.com",
                phone: "+1-555-0202",
                city: "Los Angeles",
                address: "321 Customer Ave, Los Angeles, CA",
            },
        }),
    ]);

    console.log("✅ Customers created");

    // Create orders
    const customer = customers[0];
    const product = await prisma.product.findFirst({
        where: { sku: "LAPTOP-001" },
    });

    if (customer && product) {
        const order = await prisma.order.create({
            data: {
                orderNumber: `ORD-${Date.now()}`,
                customerId: customer.id,
                totalAmount: 1200.00,
                taxAmount: 120.00,
                discountAmount: 0,
                status: "completed",
                orderDate: new Date(),
                items: {
                    create: {
                        productId: product.id,
                        quantity: 1,
                        unitPrice: 1200.00,
                        totalPrice: 1200.00,
                    },
                },
            },
        });

        console.log("✅ Sample order created");
    }

    console.log("🎉 Seed completed!");
}

main()
    .catch((e) => {
        console.error("❌ Seed failed:", e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });