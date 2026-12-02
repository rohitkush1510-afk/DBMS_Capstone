-- 04/10 — Database roles and application user grants.

USE restaurant_db;

CREATE ROLE IF NOT EXISTS 'waiter_role', 'manager_role';

GRANT SELECT, INSERT, UPDATE ON restaurant_db.reservations TO 'waiter_role';
GRANT SELECT, INSERT, UPDATE ON restaurant_db.orders       TO 'waiter_role';
GRANT SELECT, INSERT, UPDATE ON restaurant_db.order_items  TO 'waiter_role';
GRANT SELECT ON restaurant_db.menu_items                   TO 'waiter_role';

GRANT ALL PRIVILEGES ON restaurant_db.* TO 'manager_role';

CREATE USER IF NOT EXISTS 'rest_app'@'localhost' IDENTIFIED BY 'AppPass#123';
-- Keep the password correct when re-running the script on an existing install.
ALTER USER 'rest_app'@'localhost' IDENTIFIED BY 'AppPass#123';
GRANT 'manager_role' TO 'rest_app'@'localhost';
SET DEFAULT ROLE 'manager_role' TO 'rest_app'@'localhost';
GRANT EXECUTE ON restaurant_db.* TO 'rest_app'@'localhost';