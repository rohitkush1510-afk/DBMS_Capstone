-- 10/10 — Optional Lab 2 query demos. Run last, after every migration.

USE restaurant_db;

-- Each query demonstrates a different required technique.

-- 1. GROUP BY + HAVING: dishes ordered at least twice.
SELECT m.name, m.category,
       SUM(oi.quantity) AS times_ordered,
       SUM(oi.quantity * oi.unit_price) AS revenue
FROM order_items oi
JOIN menu_items m ON m.item_id = oi.item_id
GROUP BY m.item_id, m.name, m.category
HAVING SUM(oi.quantity) >= 2
ORDER BY times_ordered DESC;

-- 2. Correlated subqueries: reservation and order counts per customer.
SELECT c.customer_id, c.full_name,
       (SELECT COUNT(*) FROM reservations r WHERE r.customer_id = c.customer_id) AS reservation_count,
       (SELECT COUNT(*) FROM orders o
          JOIN reservations r2 ON r2.reservation_id = o.reservation_id
         WHERE r2.customer_id = c.customer_id) AS order_count
FROM customers c
ORDER BY reservation_count DESC, c.customer_id;

-- 3. NOT EXISTS: tables free at a requested slot (safer than NOT IN).
SELECT t.table_id, t.table_number, t.capacity, t.location
FROM restaurant_tables t
WHERE t.is_active = TRUE
  AND t.capacity >= 4
  AND NOT EXISTS (
    SELECT 1 FROM reservations r
    WHERE r.table_id = t.table_id
      AND r.status IN ('booked', 'seated')
      AND '2026-11-28 20:30:00' < r.res_end
      AND '2026-11-28 21:30:00' > r.res_start
  )
ORDER BY t.capacity;

-- 4. EXISTS: customers who have actually paid a bill.
SELECT c.customer_id, c.full_name
FROM customers c
WHERE EXISTS (
  SELECT 1
  FROM reservations r
  JOIN orders o ON o.reservation_id = r.reservation_id
  JOIN bills b ON b.order_id = o.order_id
  WHERE r.customer_id = c.customer_id
)
ORDER BY c.customer_id;

-- 5. UNION ALL: currently active reservations from two status buckets.
SELECT r.reservation_id, 'booked' AS bucket, c.full_name, t.table_number, r.res_start
FROM reservations r
JOIN customers c ON c.customer_id = r.customer_id
JOIN restaurant_tables t ON t.table_id = r.table_id
WHERE r.status = 'booked'
UNION ALL
SELECT r.reservation_id, 'seated' AS bucket, c.full_name, t.table_number, r.res_start
FROM reservations r
JOIN customers c ON c.customer_id = r.customer_id
JOIN restaurant_tables t ON t.table_id = r.table_id
WHERE r.status = 'seated'
ORDER BY res_start;

-- 6. Window functions: overall and per-category revenue ranks.
SELECT name, category, revenue,
       RANK() OVER (ORDER BY revenue DESC) AS revenue_rank,
       DENSE_RANK() OVER (PARTITION BY category ORDER BY revenue DESC) AS category_rank
FROM v_popular_dishes
ORDER BY revenue_rank;

-- 7. CASE expression: human-readable order stage.
SELECT order_id, status,
       CASE status
         WHEN 'open'   THEN 'Kitchen queue'
         WHEN 'served' THEN 'Ready to bill'
         WHEN 'paid'   THEN 'Completed'
         ELSE 'Closed'
       END AS stage
FROM orders
ORDER BY order_id;
