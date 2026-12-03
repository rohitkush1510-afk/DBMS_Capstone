DROP DATABASE IF EXISTS restaurant_db;
CREATE DATABASE restaurant_db;
USE restaurant_db;

CREATE TABLE preference_tags (
  preference_id INT AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(50) NOT NULL UNIQUE
);

CREATE TABLE customers (
  customer_id   INT AUTO_INCREMENT PRIMARY KEY,
  full_name     VARCHAR(100) NOT NULL,
  phone         CHAR(10) NOT NULL UNIQUE CHECK (phone REGEXP '^[0-9]{10}$'),
  email         VARCHAR(100),
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE customer_accounts (
  account_id    INT AUTO_INCREMENT PRIMARY KEY,
  customer_id   INT NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES customers(customer_id) ON DELETE CASCADE
);

CREATE TABLE customer_preferences (
  customer_id   INT NOT NULL,
  preference_id INT NOT NULL,
  PRIMARY KEY (customer_id, preference_id),
  INDEX idx_cp_preference (preference_id),
  FOREIGN KEY (customer_id)   REFERENCES customers(customer_id) ON DELETE CASCADE,
  FOREIGN KEY (preference_id) REFERENCES preference_tags(preference_id) ON DELETE CASCADE
);

CREATE TABLE restaurant_tables (
  table_id      INT AUTO_INCREMENT PRIMARY KEY,
  table_number  VARCHAR(10) NOT NULL UNIQUE,
  capacity      INT NOT NULL CHECK (capacity BETWEEN 1 AND 20),
  location      ENUM('indoor','outdoor','bar') DEFAULT 'indoor',
  is_active     BOOLEAN DEFAULT TRUE
);

CREATE TABLE reservations (
  reservation_id INT AUTO_INCREMENT PRIMARY KEY,
  customer_id    INT NOT NULL,
  table_id       INT NOT NULL,
  res_start      DATETIME NOT NULL,
  res_end        DATETIME NOT NULL,
  party_size     INT NOT NULL CHECK (party_size > 0),
  status         ENUM('pending','booked','seated','cancelled','no_show','completed') DEFAULT 'pending',
  FOREIGN KEY (customer_id) REFERENCES customers(customer_id),
  FOREIGN KEY (table_id)    REFERENCES restaurant_tables(table_id),
  CHECK (res_end > res_start)
);

CREATE TABLE menu_items (
  item_id       INT AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  category      ENUM('starter','main','dessert','drink') NOT NULL,
  price         DECIMAL(10,2) NOT NULL CHECK (price >= 0),
  is_available  BOOLEAN DEFAULT TRUE
);

CREATE TABLE orders (
  order_id      INT AUTO_INCREMENT PRIMARY KEY,
  reservation_id INT NOT NULL,
  order_time    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  status        ENUM('open','served','paid','void') DEFAULT 'open',
  FOREIGN KEY (reservation_id) REFERENCES reservations(reservation_id)
);

CREATE TABLE order_items (
  order_item_id INT AUTO_INCREMENT PRIMARY KEY,
  order_id      INT NOT NULL,
  item_id       INT NOT NULL,
  quantity      INT NOT NULL CHECK (quantity > 0),
  unit_price    DECIMAL(10,2) NOT NULL,
  FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE CASCADE,
  FOREIGN KEY (item_id)  REFERENCES menu_items(item_id)
);

CREATE TABLE bills (
  bill_id       INT AUTO_INCREMENT PRIMARY KEY,
  order_id      INT NOT NULL UNIQUE,
  subtotal      DECIMAL(10,2) NOT NULL,
  discount_pct  DECIMAL(5,2) DEFAULT 0 CHECK (discount_pct BETWEEN 0 AND 100),
  tax_pct       DECIMAL(5,2) DEFAULT 5.00,
  discount_amt  DECIMAL(10,2) NOT NULL,
  tax_amt       DECIMAL(10,2) NOT NULL,
  total         DECIMAL(10,2) NOT NULL,
  paid_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (order_id) REFERENCES orders(order_id)
);

CREATE TABLE audit_log (
  log_id     INT AUTO_INCREMENT PRIMARY KEY,
  action     VARCHAR(50),
  details    VARCHAR(255),
  logged_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

USE restaurant_db;

INSERT INTO preference_tags (name) VALUES
('none'), ('vegetarian'), ('non-vegetarian'), ('vegan'),
('window seat'), ('no peanuts'), ('extra spicy'), ('quiet corner');

INSERT INTO customers (full_name, phone, email) VALUES
('Asha Rao','9000000001','asha@mail.com'),
('Ben Carter','9000000002','ben@mail.com'),
('Chen Wei','9000000003','chen@mail.com');

INSERT INTO customer_preferences (customer_id, preference_id)
SELECT c.customer_id, p.preference_id FROM customers c
JOIN preference_tags p ON p.name = 'vegetarian' WHERE c.phone = '9000000001';
INSERT INTO customer_preferences (customer_id, preference_id)
SELECT c.customer_id, p.preference_id FROM customers c
JOIN preference_tags p ON p.name = 'window seat' WHERE c.phone = '9000000001';
INSERT INTO customer_preferences (customer_id, preference_id)
SELECT c.customer_id, p.preference_id FROM customers c
JOIN preference_tags p ON p.name = 'no peanuts' WHERE c.phone = '9000000002';
INSERT INTO customer_preferences (customer_id, preference_id)
SELECT c.customer_id, p.preference_id FROM customers c
JOIN preference_tags p ON p.name = 'extra spicy' WHERE c.phone = '9000000003';

INSERT INTO restaurant_tables (table_number, capacity, location) VALUES
('T1',2,'indoor'),('T2',4,'indoor'),('T3',6,'outdoor'),('T4',4,'bar'),('T5',8,'indoor');

INSERT INTO menu_items (name, category, price) VALUES
('Paneer Tikka','starter',180),('Chicken Wings','starter',220),
('Veg Biryani','main',250),('Butter Chicken','main',320),
('Margherita Pizza','main',280),('Gulab Jamun','dessert',90),
('Chocolate Brownie','dessert',140),('Masala Soda','drink',80),('Cold Coffee','drink',150);

USE restaurant_db;
DELIMITER $$

CREATE TRIGGER trg_no_overlap BEFORE INSERT ON reservations
FOR EACH ROW
BEGIN
  IF EXISTS (
    SELECT 1 FROM reservations
    WHERE table_id = NEW.table_id
      AND status IN ('booked','seated')
      AND NEW.res_start < res_end
      AND NEW.res_end   > res_start
  ) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Table already reserved for this time slot';
  END IF;
END$$

CREATE TRIGGER trg_bill_audit AFTER INSERT ON bills
FOR EACH ROW
BEGIN
  INSERT INTO audit_log(action, details)
  VALUES ('BILL_CREATED', CONCAT('order=', NEW.order_id, ' total=', NEW.total));
END$$

CREATE PROCEDURE sp_generate_bill(IN p_order_id INT, IN p_discount_pct DECIMAL(5,2), IN p_tax_pct DECIMAL(5,2))
BEGIN
  DECLARE v_subtotal DECIMAL(10,2);
  DECLARE v_discount DECIMAL(10,2);
  DECLARE v_tax DECIMAL(10,2);

  START TRANSACTION;
    SELECT IFNULL(SUM(quantity * unit_price),0) INTO v_subtotal
      FROM order_items WHERE order_id = p_order_id;

    IF v_subtotal = 0 THEN
      ROLLBACK;
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Order has no items';
    END IF;

    SET v_discount = ROUND(v_subtotal * p_discount_pct / 100, 2);
    SET v_tax      = ROUND((v_subtotal - v_discount) * p_tax_pct / 100, 2);

    INSERT INTO bills(order_id, subtotal, discount_pct, tax_pct, discount_amt, tax_amt, total)
    VALUES (p_order_id, v_subtotal, p_discount_pct, p_tax_pct, v_discount, v_tax,
            v_subtotal - v_discount + v_tax);

    UPDATE orders SET status = 'paid' WHERE order_id = p_order_id;
  COMMIT;
END$$

DELIMITER ;

USE restaurant_db;

CREATE ROLE IF NOT EXISTS 'waiter_role', 'manager_role';

GRANT SELECT, INSERT, UPDATE ON restaurant_db.reservations TO 'waiter_role';
GRANT SELECT, INSERT, UPDATE ON restaurant_db.orders       TO 'waiter_role';
GRANT SELECT, INSERT, UPDATE ON restaurant_db.order_items  TO 'waiter_role';
GRANT SELECT ON restaurant_db.menu_items                   TO 'waiter_role';

GRANT ALL PRIVILEGES ON restaurant_db.* TO 'manager_role';

CREATE USER IF NOT EXISTS 'rest_app'@'localhost' IDENTIFIED BY 'AppPass#123';

ALTER USER 'rest_app'@'localhost' IDENTIFIED BY 'AppPass#123';
GRANT 'manager_role' TO 'rest_app'@'localhost';
SET DEFAULT ROLE 'manager_role' TO 'rest_app'@'localhost';
GRANT EXECUTE ON restaurant_db.* TO 'rest_app'@'localhost';

USE restaurant_db;

CREATE INDEX idx_res_table_time ON reservations(table_id, res_start, res_end);
CREATE INDEX idx_orders_res     ON orders(reservation_id);
CREATE INDEX idx_bills_paid_at  ON bills(paid_at);

CREATE VIEW v_daily_sales AS
SELECT DATE_FORMAT(paid_at, '%Y-%m-%d') AS sale_date,
       COUNT(*)      AS bills_count,
       SUM(subtotal) AS gross,
       SUM(discount_amt) AS discounts,
       SUM(tax_amt)  AS taxes,
       SUM(total)    AS net_revenue
FROM bills
GROUP BY DATE_FORMAT(paid_at, '%Y-%m-%d');

CREATE VIEW v_popular_dishes AS
SELECT m.item_id, m.name, m.category,
       SUM(oi.quantity) AS times_ordered,
       SUM(oi.quantity * oi.unit_price) AS revenue
FROM order_items oi
JOIN menu_items m ON m.item_id = oi.item_id
GROUP BY m.item_id, m.name, m.category
ORDER BY times_ordered DESC;

USE restaurant_db;
SET @s := IF(
  (SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = 'restaurant_db'
      AND TABLE_NAME = 'reservations'
      AND COLUMN_NAME = 'status'
      AND COLUMN_TYPE LIKE '%pending%') = 0,
  'ALTER TABLE reservations MODIFY COLUMN status ENUM(''pending'',''booked'',''seated'',''cancelled'',''no_show'',''completed'') NOT NULL DEFAULT ''pending''',
  'SELECT 1');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

UPDATE reservations SET status = 'booked' WHERE status IS NULL;

USE restaurant_db;

DROP TRIGGER IF EXISTS trg_no_overlap;
DROP TRIGGER IF EXISTS trg_no_overlap_update;
DROP TRIGGER IF EXISTS trg_party_fits_capacity;
DROP TRIGGER IF EXISTS trg_party_fits_capacity_update;

DELIMITER $$

CREATE TRIGGER trg_no_overlap BEFORE INSERT ON reservations
FOR EACH ROW
BEGIN
  IF NEW.status IN ('booked', 'seated') AND EXISTS (
    SELECT 1 FROM reservations
    WHERE table_id = NEW.table_id
      AND status IN ('booked', 'seated')
      AND NEW.res_start < res_end
      AND NEW.res_end   > res_start
  ) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Table already reserved for this time slot';
  END IF;
END$$

CREATE TRIGGER trg_party_fits_capacity BEFORE INSERT ON reservations
FOR EACH ROW
BEGIN
  IF NEW.party_size > (SELECT capacity FROM restaurant_tables WHERE table_id = NEW.table_id) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Party size exceeds table capacity';
  END IF;
END$$

CREATE TRIGGER trg_party_fits_capacity_update BEFORE UPDATE ON reservations
FOR EACH ROW
BEGIN
  IF NEW.party_size > (SELECT capacity FROM restaurant_tables WHERE table_id = NEW.table_id) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Party size exceeds table capacity';
  END IF;
END$$

CREATE TRIGGER trg_no_overlap_update BEFORE UPDATE ON reservations
FOR EACH ROW
BEGIN
  IF NEW.status IN ('booked', 'seated') AND EXISTS (
    SELECT 1 FROM reservations
    WHERE table_id = NEW.table_id
      AND reservation_id <> NEW.reservation_id
      AND status IN ('booked', 'seated')
      AND NEW.res_start < res_end
      AND NEW.res_end   > res_start
  ) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Table already reserved for this time slot';
  END IF;
END$$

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

  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  IF EXISTS (SELECT 1 FROM bills WHERE order_id = p_order_id) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Bill already exists for this order';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM orders WHERE order_id = p_order_id AND status IN ('open','served')) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Order not found or already closed';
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

    INSERT INTO bills(order_id, subtotal, discount_pct, tax_pct,
                      discount_amt, tax_amt, total)
    VALUES (p_order_id, v_subtotal, p_discount_pct, p_tax_pct,
            v_discount, v_tax, v_subtotal - v_discount + v_tax);

    UPDATE orders SET status = 'paid' WHERE order_id = p_order_id;

  COMMIT;
END$$

DELIMITER ;

SET @s := IF(
  (SELECT COUNT(*) FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA='restaurant_db' AND TABLE_NAME='reservations'
      AND INDEX_NAME='idx_res_status_time') = 0,
  'CREATE INDEX idx_res_status_time ON reservations(status, res_start, res_end)',
  'SELECT 1');
PREPARE stmt FROM @s; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @s := IF(
  (SELECT COUNT(*) FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA='restaurant_db' AND TABLE_NAME='order_items'
      AND INDEX_NAME='idx_order_items_cover') = 0,
  'CREATE INDEX idx_order_items_cover ON order_items(item_id, quantity, unit_price)',
  'SELECT 1');
PREPARE stmt FROM @s; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @s := IF(
  (SELECT COUNT(*) FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA='restaurant_db' AND TABLE_NAME='bills'
      AND INDEX_NAME='idx_bills_order_paid') = 0,
  'CREATE INDEX idx_bills_order_paid ON bills(order_id, paid_at)',
  'SELECT 1');
PREPARE stmt FROM @s; EXECUTE stmt; DEALLOCATE PREPARE stmt;

USE restaurant_db;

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

SET @s := IF((SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA='restaurant_db' AND TABLE_NAME='restaurant_tables' AND INDEX_NAME='table_number')>0,
  'ALTER TABLE restaurant_tables DROP INDEX table_number', 'SELECT 1');
PREPARE stmt FROM @s; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @s := IF((SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA='restaurant_db' AND TABLE_NAME='restaurant_tables' AND INDEX_NAME='uq_branch_table_number')=0,
  'CREATE UNIQUE INDEX uq_branch_table_number ON restaurant_tables(branch_id, table_number)', 'SELECT 1');
PREPARE stmt FROM @s; EXECUTE stmt; DEALLOCATE PREPARE stmt;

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

USE restaurant_db;

CREATE TABLE IF NOT EXISTS preference_tags (
  preference_id INT AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(50) NOT NULL UNIQUE
);

INSERT IGNORE INTO preference_tags (name) VALUES
('none'), ('vegetarian'), ('non-vegetarian'), ('vegan'),
('window seat'), ('no peanuts'), ('extra spicy'), ('quiet corner');

GRANT SELECT ON restaurant_db.preference_tags TO 'waiter_role';
GRANT SELECT, INSERT, UPDATE, DELETE ON restaurant_db.customer_preferences TO 'waiter_role';
GRANT SELECT, INSERT, UPDATE ON restaurant_db.customers TO 'waiter_role';

CREATE TABLE IF NOT EXISTS customer_preferences (
  customer_id   INT NOT NULL,
  preference_id INT NOT NULL,
  PRIMARY KEY (customer_id, preference_id),
  INDEX idx_cp_preference (preference_id),
  FOREIGN KEY (customer_id)   REFERENCES customers(customer_id) ON DELETE CASCADE,
  FOREIGN KEY (preference_id) REFERENCES preference_tags(preference_id) ON DELETE CASCADE
);

SET @s := IF(
  (SELECT COUNT(*) FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA='restaurant_db' AND TABLE_NAME='customer_preferences'
      AND INDEX_NAME='idx_cp_preference') = 0,
  'CREATE INDEX idx_cp_preference ON customer_preferences(preference_id)',
  'SELECT 1');
PREPARE stmt FROM @s; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @legacy_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA='restaurant_db' AND TABLE_NAME='customers' AND COLUMN_NAME='preferences');

SET @s := IF(@legacy_exists = 0, 'SELECT 1', '
INSERT IGNORE INTO customer_preferences (customer_id, preference_id)
SELECT c.customer_id, p.preference_id
FROM customers c
JOIN preference_tags p
  ON p.name <> ''none''
 AND FIND_IN_SET(p.name, REPLACE(COALESCE(c.preferences, ''''), '', '', '')) > 0
WHERE c.preferences IS NOT NULL AND TRIM(c.preferences) <> ''''
');
PREPARE stmt FROM @s; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @s := IF(@legacy_exists = 0, 'SELECT 1',
  'ALTER TABLE customers DROP COLUMN preferences');
PREPARE stmt FROM @s; EXECUTE stmt; DEALLOCATE PREPARE stmt;

CREATE OR REPLACE VIEW v_customers AS
SELECT c.customer_id, c.full_name, c.phone, c.email, c.created_at,
       COALESCE(GROUP_CONCAT(p.name ORDER BY p.name SEPARATOR ', '), '') AS preferences
FROM customers c
LEFT JOIN customer_preferences cp ON cp.customer_id = c.customer_id
LEFT JOIN preference_tags p       ON p.preference_id = cp.preference_id
GROUP BY c.customer_id, c.full_name, c.phone, c.email, c.created_at;

USE restaurant_db;

SELECT m.name, m.category,
       SUM(oi.quantity) AS times_ordered,
       SUM(oi.quantity * oi.unit_price) AS revenue
FROM order_items oi
JOIN menu_items m ON m.item_id = oi.item_id
GROUP BY m.item_id, m.name, m.category
HAVING SUM(oi.quantity) >= 2
ORDER BY times_ordered DESC;

SELECT c.customer_id, c.full_name,
       (SELECT COUNT(*) FROM reservations r WHERE r.customer_id = c.customer_id) AS reservation_count,
       (SELECT COUNT(*) FROM orders o
          JOIN reservations r2 ON r2.reservation_id = o.reservation_id
         WHERE r2.customer_id = c.customer_id) AS order_count
FROM customers c
ORDER BY reservation_count DESC, c.customer_id;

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

SELECT name, category, revenue,
       RANK() OVER (ORDER BY revenue DESC) AS revenue_rank,
       DENSE_RANK() OVER (PARTITION BY category ORDER BY revenue DESC) AS category_rank
FROM v_popular_dishes
ORDER BY revenue_rank;

SELECT order_id, status,
       CASE status
         WHEN 'open'   THEN 'Kitchen queue'
         WHEN 'served' THEN 'Ready to bill'
         WHEN 'paid'   THEN 'Completed'
         ELSE 'Closed'
       END AS stage
FROM orders
ORDER BY order_id;

USE restaurant_db;

CREATE TABLE IF NOT EXISTS customer_accounts (
  account_id    INT AUTO_INCREMENT PRIMARY KEY,
  customer_id   INT NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_accounts_customer FOREIGN KEY (customer_id)
    REFERENCES customers(customer_id) ON DELETE CASCADE
);
