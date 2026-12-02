-- 05/10 — Base reporting views and lookup indexes.

USE restaurant_db;

-- Indexes for common lookups (optimization lab)
CREATE INDEX idx_res_table_time ON reservations(table_id, res_start, res_end);
CREATE INDEX idx_orders_res     ON orders(reservation_id);
CREATE INDEX idx_bills_paid_at  ON bills(paid_at);

-- Daily sales report view
CREATE VIEW v_daily_sales AS
SELECT DATE_FORMAT(paid_at, '%Y-%m-%d') AS sale_date,
       COUNT(*)      AS bills_count,
       SUM(subtotal) AS gross,
       SUM(discount_amt) AS discounts,
       SUM(tax_amt)  AS taxes,
       SUM(total)    AS net_revenue
FROM bills
GROUP BY DATE_FORMAT(paid_at, '%Y-%m-%d');

-- Popular dishes view
CREATE VIEW v_popular_dishes AS
SELECT m.item_id, m.name, m.category,
       SUM(oi.quantity) AS times_ordered,
       SUM(oi.quantity * oi.unit_price) AS revenue
FROM order_items oi
JOIN menu_items m ON m.item_id = oi.item_id
GROUP BY m.item_id, m.name, m.category
ORDER BY times_ordered DESC;