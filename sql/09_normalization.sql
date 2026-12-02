-- 09/10 — Normalization migration. Run after 08_branches.sql.
-- Removes the comma-separated customers.preferences repeating group (1NF)
-- and replaces it with a lookup table plus a many-to-many bridge table.
-- Safe to re-run: a fresh 01_schema.sql install has no legacy column.

USE restaurant_db;

CREATE TABLE IF NOT EXISTS preference_tags (
  preference_id INT AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(50) NOT NULL UNIQUE
);

INSERT IGNORE INTO preference_tags (name) VALUES
('none'), ('vegetarian'), ('non-vegetarian'), ('vegan'),
('window seat'), ('no peanuts'), ('extra spicy'), ('quiet corner');

-- The waiter role can read tags and manage a customer's preference links.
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

-- Convert legacy "vegetarian, window seat" text into atomic bridge rows.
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

-- Presentation view: screens keep reading one "preferences" string, but the
-- stored data stays normalized. The view is not a stored copy.
CREATE OR REPLACE VIEW v_customers AS
SELECT c.customer_id, c.full_name, c.phone, c.email, c.created_at,
       COALESCE(GROUP_CONCAT(p.name ORDER BY p.name SEPARATOR ', '), '') AS preferences
FROM customers c
LEFT JOIN customer_preferences cp ON cp.customer_id = c.customer_id
LEFT JOIN preference_tags p       ON p.preference_id = cp.preference_id
GROUP BY c.customer_id, c.full_name, c.phone, c.email, c.created_at;
