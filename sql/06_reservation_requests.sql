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
