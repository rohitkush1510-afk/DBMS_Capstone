USE restaurant_db;

-- Lab 3 hardening, applied on top of 03_procedures_triggers.sql.
-- Run once after the base scripts; it replaces the trigger and procedure
-- with safer versions and adds reporting/concurrency indexes.

DROP TRIGGER IF EXISTS trg_no_overlap;
DROP TRIGGER IF EXISTS trg_no_overlap_update;
DROP TRIGGER IF EXISTS trg_party_fits_capacity;
DROP TRIGGER IF EXISTS trg_party_fits_capacity_update;

DELIMITER $$

-- INSERT protection: active reservations cannot overlap on the same table.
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

-- INSERT protection: the guest count must fit the chosen table.
CREATE TRIGGER trg_party_fits_capacity BEFORE INSERT ON reservations
FOR EACH ROW
BEGIN
  IF NEW.party_size > (SELECT capacity FROM restaurant_tables WHERE table_id = NEW.table_id) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Party size exceeds table capacity';
  END IF;
END$$

-- UPDATE protection: a table change or larger party must still fit.
CREATE TRIGGER trg_party_fits_capacity_update BEFORE UPDATE ON reservations
FOR EACH ROW
BEGIN
  IF NEW.party_size > (SELECT capacity FROM restaurant_tables WHERE table_id = NEW.table_id) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Party size exceeds table capacity';
  END IF;
END$$

-- UPDATE protection: a reschedule or status change cannot create an overlap.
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

-- Atomic billing with an exception handler, explicit isolation level,
-- and a server-side duplicate-bill guard (the API guard is only a fast path).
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

-- Lab 4 indexes. Guarded so the script can be re-run safely.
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
