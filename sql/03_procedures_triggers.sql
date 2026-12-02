-- 03/10 — Initial triggers and billing procedure.
-- Later replaced by 07_hardening.sql and 08_branches.sql.

USE restaurant_db;
DELIMITER $$

-- Prevents double-booking: a table may not have overlapping active reservations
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

-- Audit trail for every bill
CREATE TRIGGER trg_bill_audit AFTER INSERT ON bills
FOR EACH ROW
BEGIN
  INSERT INTO audit_log(action, details)
  VALUES ('BILL_CREATED', CONCAT('order=', NEW.order_id, ' total=', NEW.total));
END$$

-- Atomic bill generation: computes subtotal, discount, tax, total in one transaction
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