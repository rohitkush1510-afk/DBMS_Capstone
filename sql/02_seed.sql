USE restaurant_db;

INSERT INTO customers (full_name, phone, email, preferences) VALUES
('Asha Rao','9000000001','asha@mail.com','vegetarian, window seat'),
('Ben Carter','9000000002','ben@mail.com','no peanuts'),
('Chen Wei','9000000003','chen@mail.com','extra spicy');

INSERT INTO restaurant_tables (table_number, capacity, location) VALUES
('T1',2,'indoor'),('T2',4,'indoor'),('T3',6,'outdoor'),('T4',4,'bar'),('T5',8,'indoor');

INSERT INTO menu_items (name, category, price) VALUES
('Paneer Tikka','starter',180),('Chicken Wings','starter',220),
('Veg Biryani','main',250),('Butter Chicken','main',320),
('Margherita Pizza','main',280),('Gulab Jamun','dessert',90),
('Chocolate Brownie','dessert',140),('Masala Soda','drink',80),('Cold Coffee','drink',150);