USE restaurant;

CREATE ROLE IF NOT EXISTS 'waiter_role', 'manager_role';

GRANT SELECT, INSERT, UPDATE ON restaurant.reservations TO 'waiter_role';
GRANT SELECT, INSERT, UPDATE ON restaurant.orders       TO 'waiter_role';
GRANT SELECT, INSERT, UPDATE ON restaurant.order_items  TO 'waiter_role';
GRANT SELECT ON restaurant.menu_items                   TO 'waiter_role';

GRANT ALL PRIVILEGES ON restaurant.* TO 'manager_role';

CREATE USER IF NOT EXISTS 'rest_app'@'localhost' IDENTIFIED BY 'AppPass#123';

ALTER USER 'rest_app'@'localhost' IDENTIFIED BY 'AppPass#123';
GRANT 'manager_role' TO 'rest_app'@'localhost';
SET DEFAULT ROLE 'manager_role' TO 'rest_app'@'localhost';
GRANT EXECUTE ON restaurant.* TO 'rest_app'@'localhost';
