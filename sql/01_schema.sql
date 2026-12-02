-- 01/10 — Base schema. Run first; this recreates the database.

DROP DATABASE IF EXISTS restaurant_db;
CREATE DATABASE restaurant_db;
USE restaurant_db;

-- Lookup list for the fixed preference tags shown in the UI.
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

-- Login credentials for the customer portal. Kept separate from the customer
-- profile so a walk-in booking can exist without a login account.
CREATE TABLE customer_accounts (
  account_id    INT AUTO_INCREMENT PRIMARY KEY,
  customer_id   INT NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES customers(customer_id) ON DELETE CASCADE
);

-- Many-to-many bridge: one customer can have several preference tags,
-- and one tag can belong to many customers. No comma-separated lists.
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
  unit_price    DECIMAL(10,2) NOT NULL,     -- price snapshot at order time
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