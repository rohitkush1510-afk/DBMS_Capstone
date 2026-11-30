USE restaurant_db;

-- Test 1: overlapping reservation must FAIL (should show error)
INSERT INTO reservations (customer_id, table_id, res_start, res_end, party_size)
VALUES (1, 2, '2026-12-01 19:00', '2026-12-01 21:00', 2);
INSERT INTO reservations (customer_id, table_id, res_start, res_end, party_size)
VALUES (2, 2, '2026-12-01 20:00', '2026-12-01 22:00', 2);  -- EXPECTED ERROR

-- Test 2: create an order and bill it atomically
INSERT INTO orders (reservation_id) VALUES (1);
INSERT INTO order_items (order_id, item_id, quantity, unit_price) VALUES
(1, 3, 2, 250), (1, 8, 2, 80);
CALL sp_generate_bill(1, 10, 5);   -- 10% discount, 5% tax
SELECT * FROM bills;

-- Test 3: report outputs
SELECT * FROM v_daily_sales;
SELECT * FROM v_popular_dishes LIMIT 5;

-- Test 4: optimization proof
EXPLAIN SELECT * FROM reservations WHERE table_id=2 AND res_start < '2026-12-01 22:00' AND res_end > '2026-12-01 19:00';