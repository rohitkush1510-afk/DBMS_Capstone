USE restaurant_db;

CREATE TABLE IF NOT EXISTS customer_accounts (
  account_id    INT AUTO_INCREMENT PRIMARY KEY,
  customer_id   INT NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_accounts_customer FOREIGN KEY (customer_id)
    REFERENCES customers(customer_id) ON DELETE CASCADE
);
