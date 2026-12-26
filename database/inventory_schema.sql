-- ============================================================================
-- Inventory Management System — PostgreSQL Schema & Queries
-- Matches prisma/schema.prisma exactly. Run this if you want to create the
-- database by hand instead of using `npx prisma migrate dev`.
-- ============================================================================

-- Needed for gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. TABLES
-- ============================================================================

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
    transaction_type VARCHAR(50) NOT NULL,   -- e.g. 'stock_in', 'stock_out'
    reference_id     UUID,
    reference_type   VARCHAR(50),            -- e.g. 'order', 'purchase', 'manual'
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

-- ============================================================================
-- 2. SEED DATA (roles + a default Admin login: admin@example.com / admin123)
--    Password hash below is bcrypt("admin123", 10 rounds).
--    You can also just run `npm run db:seed` instead of this section.
-- ============================================================================

INSERT INTO roles (name, description) VALUES
    ('Admin', 'Full system access'),
    ('Manager', 'Product, order, and report access'),
    ('Staff', 'Product and order access only')
ON CONFLICT (name) DO NOTHING;

-- NOTE: replace this hash by running `npm run db:seed` if you want a fresh one;
-- this is only here so the schema file is self-sufficient.
INSERT INTO users (email, password_hash, name, role_id, is_active)
SELECT
    'admin@example.com',
    '$2a$10$CwTycUXWue0Thq9StjUM0uJ8Y0i5MtY2/1iA1P3g8lBK/rBqzy8vG', -- admin123
    'Admin User',
    id,
    TRUE
FROM roles WHERE name = 'Admin'
ON CONFLICT (email) DO NOTHING;

-- ============================================================================
-- 3. USEFUL / REPORTING QUERIES
--    These mirror what actions/dashboard.ts, actions/reports.ts, etc. do.
-- ============================================================================

-- 3.1 Low stock products (used for the Low Stock Alert widget)
SELECT id, name, sku, stock_quantity, minimum_stock
FROM products
WHERE is_active = TRUE
  AND stock_quantity <= minimum_stock
ORDER BY stock_quantity ASC;

-- 3.2 Total inventory value (purchase-price based)
SELECT SUM(stock_quantity * purchase_price) AS total_inventory_value
FROM products
WHERE is_active = TRUE;

-- 3.3 Revenue by month, last 6 months (dashboard revenue chart)
SELECT
    TO_CHAR(order_date, 'Mon') AS month,
    SUM(total_amount) AS revenue
FROM orders
WHERE order_date >= NOW() - INTERVAL '6 months'
  AND status = 'completed'
GROUP BY TO_CHAR(order_date, 'Mon'), DATE_TRUNC('month', order_date)
ORDER BY MIN(order_date);

-- 3.4 Sales by category (dashboard sales overview widget)
SELECT
    c.name,
    COUNT(oi.id) AS sales
FROM order_items oi
JOIN products p ON oi.product_id = p.id
JOIN categories c ON p.category_id = c.id
GROUP BY c.id, c.name
ORDER BY sales DESC
LIMIT 10;

-- 3.5 Top-selling products by quantity
SELECT
    p.name,
    p.sku,
    SUM(oi.quantity) AS units_sold,
    SUM(oi.total_price) AS total_revenue
FROM order_items oi
JOIN products p ON oi.product_id = p.id
JOIN orders o ON oi.order_id = o.id
WHERE o.status = 'completed'
GROUP BY p.id, p.name, p.sku
ORDER BY units_sold DESC
LIMIT 10;

-- 3.6 Monthly revenue vs tax breakdown (revenue report)
SELECT
    TO_CHAR(order_date, 'YYYY-MM') AS period,
    COUNT(*) AS orders,
    SUM(total_amount) AS revenue,
    SUM(tax_amount) AS tax,
    SUM(total_amount - tax_amount) AS net_revenue
FROM orders
WHERE status = 'completed'
GROUP BY TO_CHAR(order_date, 'YYYY-MM')
ORDER BY period;

-- 3.7 Customers with the most orders
SELECT
    c.name,
    c.email,
    COUNT(o.id) AS total_orders,
    SUM(o.total_amount) AS lifetime_value
FROM customers c
JOIN orders o ON o.customer_id = c.id
GROUP BY c.id, c.name, c.email
ORDER BY lifetime_value DESC
LIMIT 10;

-- 3.8 Products never ordered (dead stock candidates)
SELECT p.id, p.name, p.sku, p.stock_quantity
FROM products p
LEFT JOIN order_items oi ON oi.product_id = p.id
WHERE oi.id IS NULL AND p.is_active = TRUE;

-- 3.9 Recent inventory transactions for a given product
-- (replace :product_id with an actual UUID)
-- SELECT * FROM inventory_transactions
-- WHERE product_id = :product_id
-- ORDER BY created_at DESC
-- LIMIT 20;

-- 3.10 Pending purchases awaiting delivery, grouped by supplier
SELECT
    s.name AS supplier,
    COUNT(pu.id) AS pending_purchases,
    SUM(pu.total_amount) AS total_value
FROM purchases pu
JOIN suppliers s ON pu.supplier_id = s.id
WHERE pu.status = 'pending'
GROUP BY s.id, s.name
ORDER BY total_value DESC;

-- 3.11 Unread notifications per user
SELECT u.name, u.email, COUNT(n.id) AS unread_count
FROM notifications n
JOIN users u ON n.user_id = u.id
WHERE n.is_read = FALSE
GROUP BY u.id, u.name, u.email
ORDER BY unread_count DESC;

-- 3.12 Audit trail for a specific entity (e.g. a product)
-- SELECT al.*, u.name AS user_name
-- FROM audit_logs al
-- LEFT JOIN users u ON al.user_id = u.id
-- WHERE al.entity_type = 'product' AND al.entity_id = :entity_id
-- ORDER BY al.created_at DESC;
