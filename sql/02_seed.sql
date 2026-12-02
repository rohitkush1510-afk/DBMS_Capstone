-- 02/10 — Seed customers, preference links, tables and menu items.

USE restaurant_db;

INSERT INTO preference_tags (name) VALUES
('none'), ('vegetarian'), ('non-vegetarian'), ('vegan'),
('window seat'), ('no peanuts'), ('extra spicy'), ('quiet corner');

INSERT INTO customers (full_name, phone, email) VALUES
('Asha Rao','9000000001','asha@mail.com'),
('Ben Carter','9000000002','ben@mail.com'),
('Chen Wei','9000000003','chen@mail.com');

-- Asha has two atomic rows instead of one comma-separated string.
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