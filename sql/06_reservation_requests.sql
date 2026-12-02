-- 06/10 — Customer-request workflow. Run after 05_views_indexes.sql.
-- Adds the pending status to existing databases; a no-op on a fresh 01_schema.sql install.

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

-- Existing rows keep their current status; only new customer requests are pending.
UPDATE reservations SET status = 'booked' WHERE status IS NULL;
