/* ==========================================================================
   CampusShelf – University Bookstore
   database.sql  (run once in Supabase → SQL Editor → New query → Run)

   Based on Lab 3 (tables), Lab 4 (public read RLS), Lab 6 (orders + RLS),
   Lab 8 (analytics queries) – with the fixes discussed in the project plan:
     • ONE order table: orders (the duplicate "orderr" is not used)
     • orders.customer_id is a UUID that references auth.users(id) (Lab 6 note)
     • customer rows are created automatically when someone registers
     • only admins can add / edit / delete products (no "anon" write policies)
   ========================================================================== */


/* --------------------------------------------------------------------------
   0. Clean start (safe to re-run while developing)
   -------------------------------------------------------------------------- */
DROP VIEW  IF EXISTS v_low_stock, v_order_status, v_monthly_sales,
                     v_revenue_by_category, v_top_products, v_kpi_summary;
DROP TABLE IF EXISTS order_items CASCADE;
DROP TABLE IF EXISTS orders    CASCADE;
DROP TABLE IF EXISTS orderr     CASCADE;   -- old duplicate table from the labs
DROP TABLE IF EXISTS product    CASCADE;
DROP TABLE IF EXISTS category   CASCADE;
DROP TABLE IF EXISTS customers   CASCADE;
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;


/* --------------------------------------------------------------------------
   1. Tables (Lab 3, Step 5)
   -------------------------------------------------------------------------- */
CREATE TABLE category (
    category_id   SERIAL PRIMARY KEY,
    category_name TEXT NOT NULL UNIQUE
);

CREATE TABLE product (
    product_id  SERIAL PRIMARY KEY,
    name        TEXT NOT NULL,
    description TEXT,
    price       NUMERIC(10,2) NOT NULL CHECK (price >= 0),
    stock       INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
    image_url   TEXT,                                   -- optional picture
    category_id INTEGER NOT NULL REFERENCES category(category_id),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- One row per registered user (filled automatically by the trigger in section 2)
CREATE TABLE customers (
    customer_id  SERIAL PRIMARY KEY,
    name         TEXT NOT NULL,
    email        TEXT NOT NULL UNIQUE,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    auth_user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
    is_admin     BOOLEAN NOT NULL DEFAULT false
);

-- The labs called this table "order", a reserved word that needs double quotes.
-- The project brief's name "orders" is not reserved, so no quotes are needed.
CREATE TABLE orders (
    order_id         BIGSERIAL PRIMARY KEY,
    customer_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    order_date       TIMESTAMPTZ NOT NULL DEFAULT now(),
    status           TEXT NOT NULL DEFAULT 'Paid'
                     CHECK (status IN ('Pending','Paid','Processing','Shipped','Delivered','Cancelled')),
    total            NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (total >= 0),
    shipping_name    TEXT,
    shipping_address TEXT,
    phone            TEXT
);

CREATE TABLE order_items (
    order_item_id SERIAL PRIMARY KEY,
    order_id      BIGINT  NOT NULL REFERENCES orders(order_id) ON DELETE CASCADE,
    product_id    INTEGER NOT NULL REFERENCES product(product_id),  -- RESTRICT: ordered products can't be deleted
    quantity      INTEGER NOT NULL CHECK (quantity > 0),
    price         NUMERIC(10,2) NOT NULL CHECK (price >= 0)
);

CREATE INDEX idx_product_category ON product(category_id);
CREATE INDEX idx_order_customer   ON orders(customer_id);
CREATE INDEX idx_item_order       ON order_items(order_id);


/* --------------------------------------------------------------------------
   2. Helper functions and triggers
   -------------------------------------------------------------------------- */

-- 2a. Create a customer row automatically when a user registers (Supabase Auth).
--     The name comes from signUp({ options: { data: { name } } }) in register.html.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
    INSERT INTO public.customers (name, email, auth_user_id)
    VALUES (
        COALESCE(NULLIF(NEW.raw_user_meta_data->>'name', ''), split_part(NEW.email, '@', 1)),
        NEW.email,
        NEW.id
    );
    RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Users who registered before this script ran also get a customer row.
INSERT INTO public.customers (name, email, auth_user_id)
SELECT COALESCE(NULLIF(u.raw_user_meta_data->>'name', ''), split_part(u.email, '@', 1)), u.email, u.id
FROM auth.users u
WHERE u.email IS NOT NULL
ON CONFLICT DO NOTHING;


-- 2b. Is the person making this request an admin?  Used inside RLS policies.
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
    SELECT COALESCE(
        (SELECT is_admin FROM public.customers WHERE auth_user_id = auth.uid()),
        false
    );
$$;


-- 2c. A new order always starts with total 0 – the real total is calculated
--     from the order items below, so a user can't send a fake total.
CREATE OR REPLACE FUNCTION public.order_before_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.total := 0;
    IF NEW.order_date IS NULL THEN NEW.order_date := now(); END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_order_before_insert
BEFORE INSERT ON orders
FOR EACH ROW EXECUTE FUNCTION public.order_before_insert();


-- 2d. Before an order item is saved:
--       • check there is enough stock
--       • use the REAL price from the product table (not the price from the browser)
--       • reduce the stock
CREATE OR REPLACE FUNCTION public.order_item_before_insert()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
    p RECORD;
BEGIN
    SELECT name, price, stock INTO p
    FROM product WHERE product_id = NEW.product_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Product % does not exist', NEW.product_id;
    END IF;

    IF p.stock < NEW.quantity THEN
        RAISE EXCEPTION 'Not enough stock for "%": only % left', p.name, p.stock;
    END IF;

    NEW.price := p.price;
    UPDATE product SET stock = stock - NEW.quantity WHERE product_id = NEW.product_id;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_order_item_before_insert
BEFORE INSERT ON order_items
FOR EACH ROW EXECUTE FUNCTION public.order_item_before_insert();


-- 2e. After order items are saved, recalculate the order total from them.
CREATE OR REPLACE FUNCTION public.order_item_after_insert()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
    UPDATE orders
    SET total = (SELECT COALESCE(SUM(quantity * price), 0)
                 FROM order_items WHERE order_id = NEW.order_id)
    WHERE order_id = NEW.order_id;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_order_item_after_insert
AFTER INSERT ON order_items
FOR EACH ROW EXECUTE FUNCTION public.order_item_after_insert();


-- 2f. When an order is cancelled, put its items back in stock.
CREATE OR REPLACE FUNCTION public.order_after_cancel()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
    IF NEW.status = 'Cancelled' AND OLD.status <> 'Cancelled' THEN
        UPDATE product p
        SET stock = p.stock + oi.quantity
        FROM order_items oi
        WHERE oi.order_id = NEW.order_id
          AND oi.product_id = p.product_id;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_order_after_cancel
AFTER UPDATE OF status ON orders
FOR EACH ROW EXECUTE FUNCTION public.order_after_cancel();


/* --------------------------------------------------------------------------
   3. Row Level Security (Lab 4 + Lab 6, tightened for the final project)
   -------------------------------------------------------------------------- */
ALTER TABLE category   ENABLE ROW LEVEL SECURITY;
ALTER TABLE product    ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers   ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders    ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;

-- 3a. Catalogue: everyone can read (Lab 4), only admins can change.
CREATE POLICY "Public read access" ON category FOR SELECT USING (true);
CREATE POLICY "Admins manage categories" ON category
    FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "Public read access" ON product FOR SELECT USING (true);
CREATE POLICY "Admins insert products" ON product
    FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "Admins update products" ON product
    FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Admins delete products" ON product
    FOR DELETE TO authenticated USING (public.is_admin());

-- 3b. Customer: you can see your own row (admins see all). You may change only your name.
CREATE POLICY "Customers view own profile" ON customers
    FOR SELECT TO authenticated USING (auth_user_id = auth.uid() OR public.is_admin());
CREATE POLICY "Customers update own profile" ON customers
    FOR UPDATE TO authenticated USING (auth_user_id = auth.uid()) WITH CHECK (auth_user_id = auth.uid());

-- 3c. Orders (Lab 6, Step 3)
CREATE POLICY "Customers can insert their own orders" ON orders
    FOR INSERT TO authenticated
    WITH CHECK (auth.uid() = customer_id AND status = 'Paid');

CREATE POLICY "Customers can view their own orders" ON orders
    FOR SELECT TO authenticated
    USING (auth.uid() = customer_id OR public.is_admin());

-- A customer may only CANCEL their own order, and only before it is processed.
CREATE POLICY "Customers can cancel their own orders" ON orders
    FOR UPDATE TO authenticated
    USING      (auth.uid() = customer_id AND status IN ('Pending','Paid'))
    WITH CHECK (auth.uid() = customer_id AND status = 'Cancelled');

-- Admins can move any order through Pending → Paid → Processing → Shipped → Delivered.
CREATE POLICY "Admins update order status" ON orders
    FOR UPDATE TO authenticated
    USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 3d. Order items (Lab 6, Step 3)
CREATE POLICY "Customers can insert their own order items" ON order_items
    FOR INSERT TO authenticated
    WITH CHECK (EXISTS (
        SELECT 1 FROM orders o
        WHERE o.order_id = order_items.order_id
          AND o.customer_id = auth.uid()
    ));

CREATE POLICY "Customers can view their own order items" ON order_items
    FOR SELECT TO authenticated
    USING (public.is_admin() OR EXISTS (
        SELECT 1 FROM orders o
        WHERE o.order_id = order_items.order_id
          AND o.customer_id = auth.uid()
    ));


/* --------------------------------------------------------------------------
   4. Analytics views (Lab 8 KPI queries)
      security_invoker = true → the view obeys the RLS of the person asking.
      Admins see every order; a normal customer would only see their own data.
   -------------------------------------------------------------------------- */
CREATE VIEW v_kpi_summary WITH (security_invoker = true) AS
SELECT
    COALESCE(SUM(total), 0)                    AS total_revenue,
    COUNT(*)                                   AS number_of_orders,
    COALESCE(ROUND(AVG(total), 2), 0)          AS avg_order_value,
    COUNT(DISTINCT customer_id)                AS number_of_customers,
    (SELECT COUNT(*) FROM product)             AS total_products,
    (SELECT COUNT(*) FROM product WHERE stock <= 5) AS low_stock_products
FROM orders
WHERE status <> 'Cancelled';

CREATE VIEW v_top_products WITH (security_invoker = true) AS
SELECT p.name, SUM(oi.quantity) AS units_sold, SUM(oi.quantity * oi.price) AS revenue
FROM order_items oi
JOIN orders o  ON o.order_id = oi.order_id AND o.status <> 'Cancelled'
JOIN product p  ON oi.product_id = p.product_id
GROUP BY p.name
ORDER BY units_sold DESC
LIMIT 10;

CREATE VIEW v_revenue_by_category WITH (security_invoker = true) AS
SELECT c.category_name, SUM(oi.quantity * oi.price) AS category_revenue
FROM order_items oi
JOIN orders o  ON o.order_id = oi.order_id AND o.status <> 'Cancelled'
JOIN product p  ON oi.product_id = p.product_id
JOIN category c ON p.category_id = c.category_id
GROUP BY c.category_name
ORDER BY category_revenue DESC;

CREATE VIEW v_monthly_sales WITH (security_invoker = true) AS
SELECT to_char(DATE_TRUNC('month', order_date), 'YYYY-MM') AS month,
       SUM(total) AS monthly_revenue,
       COUNT(*)   AS orders
FROM orders
WHERE status <> 'Cancelled'
GROUP BY 1
ORDER BY 1;

CREATE VIEW v_order_status WITH (security_invoker = true) AS
SELECT status, COUNT(*) AS orders
FROM orders
GROUP BY status;

CREATE VIEW v_low_stock WITH (security_invoker = true) AS
SELECT p.product_id, p.name, c.category_name, p.stock
FROM product p
JOIN category c ON c.category_id = p.category_id
WHERE p.stock <= 5
ORDER BY p.stock, p.name;


/* --------------------------------------------------------------------------
   4b. Table privileges (who may even try each operation)
       RLS decides WHICH ROWS a user can touch; these GRANTs decide which
       operations and columns the website's roles can use at all.
       Everything is revoked first, so the result is the same whether or not
       "Grant API access to new tables automatically" was ticked.
         anon          = visitor who is not logged in
         authenticated = logged-in user (customer or admin)
   -------------------------------------------------------------------------- */
REVOKE ALL ON category, product, customers, orders, order_items,
              v_kpi_summary, v_top_products, v_revenue_by_category,
              v_monthly_sales, v_order_status, v_low_stock
       FROM anon, authenticated;

GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- Catalogue: everyone may read; logged-in users may try to write (RLS allows admins only)
GRANT SELECT ON category, product TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON category, product TO authenticated;

-- Customer: read own row; only the name column can be changed (nobody can set is_admin)
GRANT SELECT ON customers TO authenticated;
GRANT UPDATE (name) ON customers TO authenticated;

-- Orders: read + create; only the status column can be changed (never the total)
GRANT SELECT, INSERT ON orders TO authenticated;
GRANT UPDATE (status) ON orders TO authenticated;

-- Order items: read + create only (never edited or deleted from the browser)
GRANT SELECT, INSERT ON order_items TO authenticated;

-- Analytics views: logged-in users only (RLS limits what they see)
GRANT SELECT ON v_kpi_summary, v_top_products, v_revenue_by_category,
                v_monthly_sales, v_order_status, v_low_stock TO authenticated;

-- SERIAL ids need the sequences for INSERT
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;


/* --------------------------------------------------------------------------
   5. Sample data (Lab 3, Step 6 – at least 20 products, 3+ categories)
   -------------------------------------------------------------------------- */
INSERT INTO category (category_name) VALUES
    ('Textbooks'),
    ('Notebooks & Stationery'),
    ('Calculators'),
    ('Laptops & Accessories'),
    ('University Merchandise');

INSERT INTO product (name, description, price, stock, category_id) VALUES
-- Textbooks (1)
('Introduction to Algorithms (4th Ed.)', 'Classic computer science textbook covering sorting, graphs, dynamic programming and complexity. Hardcover.', 389.00, 12, 1),
('Database System Concepts (7th Ed.)', 'Relational databases, SQL, normalization and transactions. Recommended for database courses.', 295.00, 8, 1),
('Calculus: Early Transcendentals', 'Limits, derivatives, integrals and series for first-year engineering and science students.', 340.00, 5, 1),
('Principles of Marketing', 'Marketing fundamentals for business students: consumers, branding, pricing and digital marketing.', 260.00, 15, 1),
('Computer Networking: A Top-Down Approach', 'Networking textbook covering HTTP, DNS, TCP/IP and network security.', 315.00, 3, 1),
('English for Academic Writing', 'Practical guide to essays, reports, referencing and research writing. Paperback.', 95.00, 30, 1),
('Introduction to Psychology', 'Paperback introduction to memory, learning, behaviour and research methods.', 180.00, 0, 1),

-- Notebooks & Stationery (2)
('A4 Spiral Notebook (Pack of 3)', 'Ruled A4 spiral notebooks, 100 pages each. Perfect for lecture notes.', 25.00, 120, 2),
('Dotted Bullet Journal A5', 'Hardcover dotted notebook with elastic band and ribbon bookmark.', 39.00, 45, 2),
('Gel Pen Set (12 Colours)', 'Smooth 0.5 mm gel pens in 12 colours for notes and highlighting.', 22.00, 80, 2),
('Highlighter Pack (6 Pastel)', 'Chisel-tip pastel highlighters for textbooks and printed notes.', 15.00, 4, 2),
('Mechanical Pencil Kit', '0.5 mm mechanical pencil with refill leads and erasers. Ideal for exams.', 18.00, 60, 2),
('Geometry & Drawing Set', 'Compass, protractor, set squares and ruler for engineering drawing.', 29.00, 2, 2),

-- Calculators (3)
('Casio fx-991EX Scientific Calculator', 'Scientific calculator with 552 functions, spreadsheet mode and solar power. Exam approved.', 95.00, 25, 3),
('Texas Instruments TI-84 Plus CE', 'Colour graphing calculator for calculus, statistics and engineering.', 549.00, 6, 3),
('HP 10bII+ Financial Calculator', 'Financial calculator for accounting and finance: NPV, IRR, loans and depreciation.', 189.00, 9, 3),
('Casio fx-82MS Basic Scientific Calculator', 'Affordable two-line scientific calculator for maths and physics.', 45.00, 0, 3),

-- Laptops & Accessories (4)
('Lenovo IdeaPad Student Laptop 15"', '15.6-inch laptop, Intel Core i5, 16GB RAM, 512GB SSD. Great for programming and assignments.', 2599.00, 7, 4),
('MacBook Air 13" M2', 'Lightweight laptop with all-day battery for students. 8GB RAM, 256GB SSD.', 3999.00, 3, 4),
('Wireless Mouse', 'Ergonomic silent wireless mouse with USB receiver.', 59.00, 40, 4),
('Laptop Backpack 15.6"', 'Water-resistant backpack with padded laptop compartment and USB charging port.', 149.00, 18, 4),
('USB-C Hub 7-in-1', 'HDMI, USB 3.0, SD card reader and USB-C charging for laptops.', 129.00, 1, 4),
('Noise-Cancelling Headphones', 'Over-ear Bluetooth headphones for focused study in the library.', 299.00, 10, 4),

-- University Merchandise (5)
('University Hoodie – Navy', 'Soft cotton hoodie with embroidered university logo. Sizes S–XL.', 119.00, 35, 5),
('University Coffee Mug', 'Ceramic 350 ml mug with university crest. Dishwasher safe.', 35.00, 50, 5),
('University Lanyard & ID Holder', 'Branded lanyard with clear ID card holder.', 12.00, 200, 5),
('Graduation Teddy Bear', 'Plush bear in graduation cap and gown – a perfect gift.', 79.00, 4, 5);


/* --------------------------------------------------------------------------
   6. Product images – Supabase Storage
      The picture files live in the "product-images" storage bucket;
      product.image_url stores each file's public https link.
        • anyone can view the images (it is a public shop)
        • only admins can upload, replace or delete them (same is_admin() check)
        • only JPEG / PNG / WebP up to 2 MB are accepted
   -------------------------------------------------------------------------- */
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('product-images', 'product-images', true, 2097152,
        ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Public can view product images" ON storage.objects;
DROP POLICY IF EXISTS "Admins upload product images"   ON storage.objects;
DROP POLICY IF EXISTS "Admins replace product images"  ON storage.objects;
DROP POLICY IF EXISTS "Admins delete product images"   ON storage.objects;

CREATE POLICY "Public can view product images" ON storage.objects
    FOR SELECT USING (bucket_id = 'product-images');
CREATE POLICY "Admins upload product images" ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (bucket_id = 'product-images' AND public.is_admin());
CREATE POLICY "Admins replace product images" ON storage.objects
    FOR UPDATE TO authenticated
    USING (bucket_id = 'product-images' AND public.is_admin())
    WITH CHECK (bucket_id = 'product-images' AND public.is_admin());
CREATE POLICY "Admins delete product images" ON storage.objects
    FOR DELETE TO authenticated
    USING (bucket_id = 'product-images' AND public.is_admin());

-- Re-link the sample photos (product-1.jpg … product-27.jpg) if they are already
-- in the bucket, e.g. when this script is run again. Photos: docs/image-credits.md
UPDATE product p
SET image_url = 'https://pnatwpzjynnetwieyjoj.supabase.co/storage/v1/object/public/product-images/product-'
                || p.product_id || '.jpg'
WHERE EXISTS (SELECT 1 FROM storage.objects o
              WHERE o.bucket_id = 'product-images'
                AND o.name = 'product-' || p.product_id || '.jpg');


/* --------------------------------------------------------------------------
   7. After you register your own account on the website, make it an admin:
      (replace the email, then run only this statement)
   -------------------------------------------------------------------------- */
-- UPDATE customers SET is_admin = true WHERE email = 'your-email@example.com';
