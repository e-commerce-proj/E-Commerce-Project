/* ==========================================================================
   analytics.sql – Lab 8 KPI queries (for the SQL Editor / Google Sheets export)
   The website's dashboard.html reads the same numbers from the v_* views
   created in database.sql.
   ========================================================================== */

/* 1. Total revenue, number of orders, average order value */
SELECT SUM(total)            AS total_revenue,
       COUNT(*)              AS number_of_orders,
       ROUND(AVG(total), 2)  AS avg_order_value
FROM orders
WHERE status <> 'Cancelled';

/* 2. Number of customers who placed an order */
SELECT COUNT(DISTINCT customer_id) AS number_of_customers
FROM orders
WHERE status <> 'Cancelled';

/* 3. Top-selling products */
SELECT p.name, SUM(oi.quantity) AS units_sold
FROM order_items oi
JOIN orders o ON o.order_id = oi.order_id AND o.status <> 'Cancelled'
JOIN product p ON oi.product_id = p.product_id
GROUP BY p.name
ORDER BY units_sold DESC
LIMIT 10;

/* 4. Revenue by category */
SELECT c.category_name, SUM(oi.quantity * oi.price) AS category_revenue
FROM order_items oi
JOIN orders o  ON o.order_id = oi.order_id AND o.status <> 'Cancelled'
JOIN product p  ON oi.product_id = p.product_id
JOIN category c ON p.category_id = c.category_id
GROUP BY c.category_name
ORDER BY category_revenue DESC;

/* 5. Monthly sales trend */
SELECT DATE_TRUNC('month', order_date) AS month, SUM(total) AS monthly_revenue
FROM orders
WHERE status <> 'Cancelled'
GROUP BY month
ORDER BY month;

/* 6. Order-status distribution */
SELECT status, COUNT(*) AS orders
FROM orders
GROUP BY status;

/* 7. Products with low stock (5 or fewer left) */
SELECT p.name, c.category_name, p.stock
FROM product p
JOIN category c ON c.category_id = p.category_id
WHERE p.stock <= 5
ORDER BY p.stock;

/* 8. Products with low sales relative to stock (Lab 8 interpretation question) */
SELECT p.name, p.stock, COALESCE(SUM(oi.quantity), 0) AS units_sold
FROM product p
LEFT JOIN order_items oi ON oi.product_id = p.product_id
GROUP BY p.product_id, p.name, p.stock
ORDER BY units_sold ASC, p.stock DESC
LIMIT 10;


/* ==========================================================================
   RLS checks (Lab 7 helper queries) – confirm every table has RLS + policies
   ========================================================================== */
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public';

SELECT tablename, policyname, cmd, roles
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, cmd;
