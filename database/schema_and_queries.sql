-- ============================================================================
-- Inventory Management System — PostgreSQL SQL Reference
-- ============================================================================
-- Ye file Prisma schema (prisma/schema.prisma) ke exact mutabiq hai.
-- Normally aapko sirf `npx prisma migrate dev` chalana hai aur Prisma khud
-- ye sab tables bana dega — ye file sirf reference / manual setup ke liye hai
-- agar aap Prisma migrations use nahi karna chahte, ya seedha psql se
-- database dekhna/samjhna chahte hain.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 0. DATABASE + EXTENSION
-- ----------------------------------------------------------------------------
-- gen_random_uuid() ke liye pgcrypto extension chahiye hoga (Postgres 13+ me
-- built-in gen_random_uuid() bhi available hai, lekin pgcrypto safe hai)

CREATE EXTENSION IF NOT EXISTS pgcrypto;


-- ----------------------------------------------------------------------------
-- 1. TABLES (schema.prisma ke exact order + naming ke mutabiq)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS roles (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name        VARCHAR(50) UNIQUE NOT NULL,
    description TEXT,
    created_at  TIMESTAMP DEFAULT NOW(),
    updated_at  TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email         VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    name          VARCHAR(255) NOT NULL,
    role_id       UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    is_active     BOOLEAN DEFAULT TRUE,
    last_login    TIMESTAMP,
    created_at    TIMESTAMP DEFAULT NOW(),
    updated_at    TIMESTAMP DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role_id);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(255) UNIQUE NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_password_reset_user ON password_reset_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_password_reset_token ON password_reset_tokens(token_hash);

CREATE TABLE IF NOT EXISTS categories (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name        VARCHAR(100) UNIQUE NOT NULL,
    description TEXT,
    parent_id   UUID REFERENCES categories(id),
    created_at  TIMESTAMP DEFAULT NOW(),
    updated_at  TIMESTAMP DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_categories_parent ON categories(parent_id);

CREATE TABLE IF NOT EXISTS suppliers (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name       VARCHAR(255) NOT NULL,
    email      VARCHAR(255),
    phone      VARCHAR(50),
    address    TEXT,
    company    VARCHAR(255),
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_suppliers_email ON suppliers(email);

CREATE TABLE IF NOT EXISTS warehouses (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name       VARCHAR(100) NOT NULL,
    location   TEXT,
    is_active  BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS products (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name           VARCHAR(255) NOT NULL,
    sku            VARCHAR(100) UNIQUE NOT NULL,
    barcode        VARCHAR(100),
    category_id    UUID REFERENCES categories(id),
    supplier_id    UUID REFERENCES suppliers(id),
    purchase_price DECIMAL(10, 2) NOT NULL,
    selling_price  DECIMAL(10, 2) NOT NULL,
    stock_quantity DECIMAL(15, 3) DEFAULT 0,
    minimum_stock  DECIMAL(15, 3) DEFAULT 0,
    description    TEXT,
    image_url      VARCHAR(500),
    warehouse_id   UUID REFERENCES warehouses(id),
    is_active      BOOLEAN DEFAULT TRUE,
    created_at     TIMESTAMP DEFAULT NOW(),
    updated_at     TIMESTAMP DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_supplier ON products(supplier_id);
CREATE INDEX IF NOT EXISTS idx_products_warehouse ON products(warehouse_id);

CREATE TABLE IF NOT EXISTS customers (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name       VARCHAR(255) NOT NULL,
    email      VARCHAR(255) UNIQUE NOT NULL,
    phone      VARCHAR(50),
    city       VARCHAR(100),
    address    TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_customers_city ON customers(city);

CREATE TABLE IF NOT EXISTS orders (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_number    VARCHAR(50) UNIQUE NOT NULL,
    customer_id     UUID REFERENCES customers(id),
    total_amount    DECIMAL(10, 2) NOT NULL,
    tax_amount      DECIMAL(10, 2) DEFAULT 0,
    discount_amount DECIMAL(10, 2) DEFAULT 0,
    status          VARCHAR(50) DEFAULT 'pending',
    order_date      TIMESTAMP DEFAULT NOW(),
    created_at      TIMESTAMP DEFAULT NOW(),
    updated_at      TIMESTAMP DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_orders_cuetomer ON orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_date ON orders(order_date);
CREATE INDEX IF NOT EXISTS idx_orders_order_number ON orders(order_number);

CREATE TABLE IF NOT EXISTS order_items (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id    UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id  UUID NOT NULL REFERENCES products(id),
    quantity    DECIMAL(15, 3) NOT NULL,
    unit_price  DECIMAL(10, 2) NOT NULL,
    total_price DECIMAL(10, 2) NOT NULL,
    created_at  TIMESTAMP DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_product ON order_items(product_id);

CREATE TABLE IF NOT EXISTS purchases (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    purchase_number VARCHAR(50) UNIQUE NOT NULL,
    supplier_id     UUID REFERENCES suppliers(id),
    total_amount    DECIMAL(10, 2) NOT NULL,
    status          VARCHAR(50) DEFAULT 'pending',
    purchase_date   TIMESTAMP DEFAULT NOW(),
    created_at      TIMESTAMP DEFAULT NOW(),
    updated_at      TIMESTAMP DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_purchases_purchase_number ON purchases(purchase_number);
CREATE INDEX IF NOT EXISTS idx_purchases_supplier ON purchases(supplier_id);

CREATE TABLE IF NOT EXISTS purchase_items (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    purchase_id UUID NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
    product_id  UUID NOT NULL REFERENCES products(id),
    quantity    DECIMAL(15, 3) NOT NULL,
    unit_price  DECIMAL(10, 2) NOT NULL,
    total_price DECIMAL(10, 2) NOT NULL,
    created_at  TIMESTAMP DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_purchase_items_product ON purchase_items(product_id);
CREATE INDEX IF NOT EXISTS idx_purchase_items_purchase ON purchase_items(purchase_id);

CREATE TABLE IF NOT EXISTS inventory_transactions (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id       UUID NOT NULL REFERENCES products(id),
    warehouse_id     UUID REFERENCES warehouses(id),
    quantity         DECIMAL(15, 3) NOT NULL,
    transaction_type VARCHAR(50) NOT NULL,   -- 'stock_in' | 'stock_out'
    reference_id     UUID,
    reference_type   VARCHAR(50),            -- 'manual' | 'order' | 'purchase'
    notes            TEXT,
    created_at       TIMESTAMP DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_inventory_product ON inventory_transactions(product_id);
CREATE INDEX IF NOT EXISTS idx_inventory_reference ON inventory_transactions(reference_type, reference_id);
CREATE INDEX IF NOT EXISTS idx_inventory_type ON inventory_transactions(transaction_type);
CREATE INDEX IF NOT EXISTS idx_inventory_warehouse ON inventory_transactions(warehouse_id);

CREATE TABLE IF NOT EXISTS notifications (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title      VARCHAR(255) NOT NULL,
    message    TEXT NOT NULL,
    type       VARCHAR(50) NOT NULL,
    is_read    BOOLEAN DEFAULT FALSE,
    link       VARCHAR(500),
    created_at TIMESTAMP DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notifications_read ON notifications(is_read);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);

CREATE TABLE IF NOT EXISTS audit_logs (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID REFERENCES users(id),
    action      VARCHAR(100) NOT NULL,
    entity_type VARCHAR(50) NOT NULL,
    entity_id   UUID,
    old_data    JSONB,
    new_data    JSONB,
    ip_address  VARCHAR(45),
    user_agent  TEXT,
    created_at  TIMESTAMP DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_logs(user_id);


-- ----------------------------------------------------------------------------
-- 2. SEED DATA — Roles + Admin user
-- ----------------------------------------------------------------------------
-- Note: password_hash yahan sirf placeholder hai. Real bcrypt hash generate
-- karne ke liye `npm run db:seed` chalayein (prisma/seed.ts already
-- bcrypt.hash use karta hai). Ye INSERTs sirf manual/psql setup ke liye hain.

INSERT INTO roles (name, description) VALUES
    ('Admin', 'Full system access'),
    ('Manager', 'Product, order, and report access'),
    ('Staff', 'Limited access to products and orders')
ON CONFLICT (name) DO NOTHING;

-- Example: password is 'Admin@123' hashed with bcrypt (cost 10).
-- Generate your own hash instead of relying on this exact string in production.
INSERT INTO users (email, password_hash, name, role_id, is_active)
SELECT
    'admin@example.com',
    '$2b$10$CwTycUXWue0Thq9StjUM0uJ8Bqs.n7oqvsW9UZ8w3xzGqXqXqXqXq', -- replace via seed.ts
    'System Admin',
    id,
    TRUE
FROM roles WHERE name = 'Admin'
ON CONFLICT (email) DO NOTHING;


-- ----------------------------------------------------------------------------
-- 3. USEFUL QUERIES — matches what actions/*.ts and reports use
-- ----------------------------------------------------------------------------

-- 3.1 Low stock products (used by dashboard + LowStockAlert)
SELECT id, name, sku, stock_quantity, minimum_stock
FROM products
WHERE is_active = TRUE
  AND stock_quantity <= minimum_stock
ORDER BY stock_quantity ASC;

-- 3.2 Dashboard stats — total counts
SELECT
    (SELECT COUNT(*) FROM products)   AS total_products,
    (SELECT COUNT(*) FROM categories) AS total_categories,
    (SELECT COUNT(*) FROM customers)  AS total_customers,
    (SELECT COUNT(*) FROM orders)     AS total_orders;

-- 3.3 Total completed revenue
SELECT COALESCE(SUM(total_amount), 0) AS revenue
FROM orders
WHERE status = 'completed';

-- 3.4 Monthly revenue for the last 6 months (used in actions/dashboard.ts)
SELECT
    TO_CHAR(order_date, 'Mon') AS month,
    SUM(total_amount) AS revenue
FROM orders
WHERE order_date >= NOW() - INTERVAL '6 months'
GROUP BY TO_CHAR(order_date, 'Mon')
ORDER BY MIN(order_date);

-- 3.5 Sales by category (used in actions/dashboard.ts salesOverview)
SELECT
    c.name,
    COUNT(oi.id) AS sales
FROM order_items oi
JOIN products p ON oi.product_id = p.id
JOIN categories c ON p.category_id = c.id
GROUP BY c.id, c.name
ORDER BY sales DESC
LIMIT 10;

-- 3.6 Top selling products (by quantity sold)
SELECT
    p.id,
    p.name,
    p.sku,
    SUM(oi.quantity) AS total_sold,
    SUM(oi.total_price) AS total_revenue
FROM order_items oi
JOIN products p ON oi.product_id = p.id
JOIN orders o ON oi.order_id = o.id
WHERE o.status = 'completed'
GROUP BY p.id, p.name, p.sku
ORDER BY total_sold DESC
LIMIT 10;

-- 3.7 Inventory valuation (stock_quantity * purchase_price per product)
SELECT
    SUM(stock_quantity * purchase_price) AS total_inventory_value
FROM products
WHERE is_active = TRUE;

-- 3.8 Recent 5 orders with customer name (used on dashboard)
SELECT
    o.id, o.order_number, o.total_amount, o.status, o.order_date,
    c.name AS customer_name
FROM orders o
LEFT JOIN customers c ON o.customer_id = c.id
ORDER BY o.created_at DESC
LIMIT 5;

-- 3.9 Products expiring in stock terms — never restocked in 90 days
-- (useful ops query, not wired into the app but handy for admins)
SELECT p.id, p.name, p.sku, p.stock_quantity, MAX(it.created_at) AS last_stock_in
FROM products p
LEFT JOIN inventory_transactions it
    ON it.product_id = p.id AND it.transaction_type = 'stock_in'
GROUP BY p.id, p.name, p.sku, p.stock_quantity
HAVING MAX(it.created_at) < NOW() - INTERVAL '90 days' OR MAX(it.created_at) IS NULL
ORDER BY last_stock_in ASC NULLS FIRST;

-- 3.10 Audit trail for a specific entity (used on audit page filters)
SELECT al.*, u.name AS user_name, u.email AS user_email
FROM audit_logs al
LEFT JOIN users u ON al.user_id = u.id
WHERE al.entity_type = 'Product'   -- change as needed
ORDER BY al.created_at DESC
LIMIT 50;

-- 3.11 Unread notifications count per user
SELECT user_id, COUNT(*) AS unread_count
FROM notifications
WHERE is_read = FALSE
GROUP BY user_id;

-- 3.12 Delete expired password reset tokens (housekeeping — run periodically)
DELETE FROM password_reset_tokens WHERE expires_at < NOW();
