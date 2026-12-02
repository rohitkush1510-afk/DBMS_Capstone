-- 11/11 — Customer portal login. Run after 10_queries.sql (or any time after 01).
-- Fresh installs already get this table from 01_schema.sql; this migration is
-- for existing databases and is safe to re-run.

USE restaurant_db;

CREATE TABLE IF NOT EXISTS customer_accounts (
  account_id    INT AUTO_INCREMENT PRIMARY KEY,
  customer_id   INT NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_accounts_customer FOREIGN KEY (customer_id)
    REFERENCES customers(customer_id) ON DELETE CASCADE
);

-- Passwords are written by the API using Node's scrypt KDF, so no demo
-- password can be seeded here. Customers create an account from the login
-- screen; the API also creates this table automatically on startup.
