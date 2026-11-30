USE restaurant_db;

-- Restaurant-chain support. Run after 08_hardening.sql.
-- Existing rows are assigned to branch 1 automatically; every statement is
-- guarded so the script can be re-run safely.

CREATE TABLE IF NOT EXISTS branches (
  branch_id INT AUTO_INCREMENT PRIMARY KEY,
  name      VARCHAR(100) NOT NULL UNIQUE,
  city      VARCHAR(100),
  address   VARCHAR(255),
  is_active BOOLEAN DEFAULT TRUE
);

INSERT INTO branches (name, city, address)
SELECT 'Amber Cutlery - Central', 'Bengaluru', '12 MG Road'
WHERE NOT EXISTS (SELECT 1 FROM branches WHERE name = 'Amber Cutlery - Central');
INSERT INTO branches (name, city, address)
SELECT 'Amber Cutlery - Riverside', 'Bengaluru', '8 River View Road'
WHERE NOT EXISTS (SELECT 1 FROM branches WHERE name = 'Amber Cutlery - Riverside');
INSERT INTO branches (name, city, address)
SELECT 'Amber Cutlery - Airport', 'Bengaluru', 'Terminal 1, Airport Road'
WHERE NOT EXISTS (SELECT 1 FROM branches WHERE name = 'Amber Cutlery - Airport');

-- Add branch_id with a default so all pre-existing data belongs to branch 1.
SET @s := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA='restaurant_db' AND TABLE_NAME='restaurant_tables' AND COLUMN_NAME='branch_id')=0,
  'ALTER TABLE restaurant_tables ADD COLUMN branch_id INT NOT NULL DEFAULT 1, ADD CONSTRAINT fk_tables_branch FOREIGN KEY (branch_id) REFERENCES branches(branch_id)', 'SELECT 1');
PREPARE stmt FROM @s; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @s := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA='restaurant_db' AND TABLE_NAME='reservations' AND COLUMN_NAME='branch_id')=0,
  'ALTER TABLE reservations ADD COLUMN branch_id INT NOT NULL DEFAULT 1, ADD CONSTRAINT fk_reservations_branch FOREIGN KEY (branch_id) REFERENCES branches(branch_id)', 'SELECT 1');
PREPARE stmt FROM @s; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @s := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA='restaurant_db' AND TABLE_NAME='orders' AND COLUMN_NAME='branch_id')=0,
  'ALTER TABLE orders ADD COLUMN branch_id INT NOT NULL DEFAULT 1, ADD CONSTRAINT fk_orders_branch FOREIGN KEY (branch_id) REFERENCES branches(branch_id)', 'SELECT 1');
PREPARE stmt FROM @s; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @s := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA='restaurant_db' AND TABLE_NAME='bills' AND COLUMN_NAME='branch_id')=0,
  'ALTER TABLE bills ADD COLUMN branch_id INT NOT NULL DEFAULT 1, ADD CONSTRAINT fk_bills_branch FOREIGN KEY (branch_id) REFERENCES branches(branch_id)', 'SELECT 1');
PREPARE stmt FROM @s; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Table numbers are unique within a branch, not globally.
SET @s := IF((SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA='restaurant_db' AND TABLE_NAME='restaurant_tables' AND INDEX_NAME='table_number')>0,
  'ALTER TABLE restaurant_tables DROP INDEX table_number', 'SELECT 1');
PREPARE stmt FROM @s; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @s := IF((SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA='restaurant_db' AND TABLE_NAME='restaurant_tables' AND INDEX_NAME='uq_branch_table_number')=0,
  'CREATE UNIQUE INDEX uq_branch_table_number ON restaurant_tables(branch_id, table_number)', 'SELECT 1');
PREPARE stmt FROM @s; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Sample tables for the other outlets (T1 is intentionally reused per branch).
INSERT INTO restaurant_tables (branch_id, table_number, capacity, location)
SELECT 2, 'T1', 4, 'indoor'  WHERE NOT EXISTS (SELECT 1 FROM restaurant_tables WHERE branch_id=2 AND table_number='T1');
INSERT INTO restaurant_tables (branch_id, table_number, capacity, location)
SELECT 2, 'T2', 6, 'outdoor' WHERE NOT EXISTS (SELECT 1 FROM restaurant_tables WHERE branch_id=2 AND table_number='T2');
INSERT INTO restaurant_tables (branch_id, table_number, capacity, location)
SELECT 2, 'B1', 4, 'bar'     WHERE NOT EXISTS (SELECT 1 FROM restaurant_tables WHERE branch_id=2 AND table_number='B1');
INSERT INTO restaurant_tables (branch_id, table_number, capacity, location)
SELECT 3, 'T1', 2, 'indoor'  WHERE NOT EXISTS (SELECT 1 FROM restaurant_tables WHERE branch_id=3 AND table_number='T1');
INSERT INTO restaurant_tables (branch_id, table_number, capacity, location)
SELECT 3, 'T2', 8, 'indoor'  WHERE NOT EXISTS (SELECT 1 FROM restaurant_tables WHERE branch_id=3 AND table_number='T2');

-- Branch-scoped indexes.
SET @s := IF((SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA='restaurant_db' AND TABLE_NAME='reservations' AND INDEX_NAME='idx_res_branch_table_time')=0,
  'CREATE INDEX idx_res_branch_table_time ON reservations(branch_id, table_id, res_start, res_end)', 'SELECT 1');
PREPARE stmt FROM @s; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @s := IF((SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA='restaurant_db' AND TABLE_NAME='orders' AND INDEX_NAME='idx_orders_branch_res')=0,
  'CREATE INDEX idx_orders_branch_res ON orders(branch_id, reservation_id)', 'SELECT 1');
PREPARE stmt FROM @s; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @s := IF((SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA='restaurant_db' AND TABLE_NAME='bills' AND INDEX_NAME='idx_bills_branch_paid')=0,
  'CREATE INDEX idx_bills_branch_paid ON bills(branch_id, paid_at)', 'SELECT 1');
PREPARE stmt FROM @s; EXECUTE stmt; DEALLOCATE PREPARE stmt;

DELIMITER $$

-- Overlap checks are now scoped to a branch: T1 in Central and T1 in Airport
-- are different physical tables and may be booked at the same time.
DROP TRIGGER IF EXISTS trg_no_overlap$$
CREATE TRIGGER trg_no_overlap BEFORE INSERT ON reservations
FOR EACH ROW
BEGIN
  IF NEW.status IN ('booked', 'seated') AND EXISTS (
    SELECT 1 FROM reservations
    WHERE branch_id = NEW.branch_id
      AND table_id = NEW.table_id
      AND status IN ('booked', 'seated')
      AND NEW.res_start < res_end
      AND NEW.res_end   > res_start
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Table already reserved for this time slot';
  END IF;
END$$

DROP TRIGGER IF EXISTS trg_no_overlap_update$$
CREATE TRIGGER trg_no_overlap_update BEFORE UPDATE ON reservations
FOR EACH ROW
BEGIN
  IF NEW.status IN ('booked', 'seated') AND EXISTS (
    SELECT 1 FROM reservations
    WHERE branch_id = NEW.branch_id
      AND table_id = NEW.table_id
      AND reservation_id <> NEW.reservation_id
      AND status IN ('booked', 'seated')
      AND NEW.res_start < res_end
      AND NEW.res_end   > res_start
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Table already reserved for this time slot';
  END IF;
END$$

-- Branch-aware billing: the bill inherits the branch of the order's reservation.
DROP PROCEDURE IF EXISTS sp_generate_bill$$
CREATE PROCEDURE sp_generate_bill(
  IN p_order_id INT,
  IN p_discount_pct DECIMAL(5,2),
  IN p_tax_pct DECIMAL(5,2)
)
BEGIN
  DECLARE v_subtotal DECIMAL(10,2);
  DECLARE v_discount DECIMAL(10,2);
  DECLARE v_tax      DECIMAL(10,2);
  DECLARE v_branch   INT;

  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  IF EXISTS (SELECT 1 FROM bills WHERE order_id = p_order_id) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Bill already exists for this order';
  END IF;

  SELECT r.branch_id INTO v_branch
  FROM orders o JOIN reservations r ON r.reservation_id = o.reservation_id
  WHERE o.order_id = p_order_id;

  IF v_branch IS NULL OR NOT EXISTS (
    SELECT 1 FROM orders WHERE order_id = p_order_id AND status IN ('open','served')
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Order not found or already closed';
  END IF;

  SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
  START TRANSACTION;

    SELECT IFNULL(SUM(quantity * unit_price), 0) INTO v_subtotal
    FROM order_items WHERE order_id = p_order_id;

    IF v_subtotal = 0 THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Order has no items';
    END IF;

    SET v_discount = ROUND(v_subtotal * p_discount_pct / 100, 2);
    SET v_tax      = ROUND((v_subtotal - v_discount) * p_tax_pct / 100, 2);

    INSERT INTO bills(branch_id, order_id, subtotal, discount_pct, tax_pct,
                      discount_amt, tax_amt, total)
    VALUES (v_branch, p_order_id, v_subtotal, p_discount_pct, p_tax_pct,
            v_discount, v_tax, v_subtotal - v_discount + v_tax);

    UPDATE orders SET status = 'paid' WHERE order_id = p_order_id;

  COMMIT;
END$$

DELIMITER ;

-- Branch-filtered reporting views. The original global views remain unchanged
-- so existing screens keep working.
CREATE OR REPLACE VIEW v_branch_daily_sales AS
SELECT b.branch_id, br.name AS branch_name,
       DATE_FORMAT(b.paid_at, '%Y-%m-%d') AS sale_date,
       COUNT(*) AS bills_count,
       SUM(b.subtotal) AS gross,
       SUM(b.discount_amt) AS discounts,
       SUM(b.tax_amt) AS taxes,
       SUM(b.total) AS net_revenue
FROM bills b
JOIN branches br ON br.branch_id = b.branch_id
GROUP BY b.branch_id, br.name, DATE_FORMAT(b.paid_at, '%Y-%m-%d');

CREATE OR REPLACE VIEW v_branch_popular_dishes AS
SELECT r.branch_id, br.name AS branch_name,
       m.item_id, m.name, m.category,
       SUM(oi.quantity) AS times_ordered,
       SUM(oi.quantity * oi.unit_price) AS revenue
FROM order_items oi
JOIN orders o       ON o.order_id = oi.order_id
JOIN reservations r ON r.reservation_id = o.reservation_id
JOIN branches br    ON br.branch_id = r.branch_id
JOIN menu_items m   ON m.item_id = oi.item_id
GROUP BY r.branch_id, br.name, m.item_id, m.name, m.category;
