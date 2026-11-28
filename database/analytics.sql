SELECT SUM(total)            AS total_revenue,
       COUNT(*)              AS number_of_orders,
       ROUND(AVG(total), 2)  AS avg_order_value
FROM orders
WHERE status <> 'Cancelled';

SELECT COUNT(DISTINCT customer_id) AS number_of_customers
FROM orders
WHERE status <> 'Cancelled';

SELECT p.name, SUM(oi.quantity) AS units_sold
FROM order_items oi
JOIN orders o ON o.order_id = oi.order_id AND o.status <> 'Cancelled'
JOIN product p ON oi.product_id = p.product_id
GROUP BY p.name
ORDER BY units_sold DESC
LIMIT 10;

SELECT c.category_name, SUM(oi.quantity * oi.price) AS category_revenue
FROM order_items oi
JOIN orders o  ON o.order_id = oi.order_id AND o.status <> 'Cancelled'
JOIN product p  ON oi.product_id = p.product_id
JOIN category c ON p.category_id = c.category_id
GROUP BY c.category_name
ORDER BY category_revenue DESC;

SELECT DATE_TRUNC('month', order_date) AS month, SUM(total) AS monthly_revenue
FROM orders
WHERE status <> 'Cancelled'
GROUP BY month
ORDER BY month;

SELECT status, COUNT(*) AS orders
FROM orders
GROUP BY status;

SELECT p.name, c.category_name, p.stock
FROM product p
JOIN category c ON c.category_id = p.category_id
WHERE p.stock <= 5
ORDER BY p.stock;

SELECT p.name, p.stock, COALESCE(SUM(oi.quantity), 0) AS units_sold
FROM product p
LEFT JOIN order_items oi ON oi.product_id = p.product_id
GROUP BY p.product_id, p.name, p.stock
ORDER BY units_sold ASC, p.stock DESC
LIMIT 10;

SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public';

SELECT tablename, policyname, cmd, roles
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, cmd;
