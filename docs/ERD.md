# ERD and normalization notes — Amber Cutlery

## Entity–relationship diagram


```mermaid
erDiagram
    BRANCHES ||--o{ RESTAURANT_TABLES : "has"
    BRANCHES ||--o{ RESERVATIONS : "hosts"
    BRANCHES ||--o{ ORDERS : "owns"
    BRANCHES ||--o{ BILLS : "records"
    CUSTOMERS ||--o{ RESERVATIONS : "books"
    RESTAURANT_TABLES ||--o{ RESERVATIONS : "hosted at"
    RESERVATIONS ||--o{ ORDERS : "places"
    ORDERS ||--o{ ORDER_ITEMS : "contains"
    MENU_ITEMS ||--o{ ORDER_ITEMS : "priced as"
    ORDERS ||--o| BILLS : "paid by"
    BILLS ||..o{ AUDIT_LOG : "logs BILL_CREATED"
    CUSTOMERS ||--o{ CUSTOMER_PREFERENCES : "has"
    PREFERENCE_TAGS ||--o{ CUSTOMER_PREFERENCES : "classifies"
    CUSTOMERS ||--o| CUSTOMER_ACCOUNTS : "logs in with"

    BRANCHES {
        INT branch_id PK
        VARCHAR_100 name UK
        VARCHAR_100 city
        VARCHAR_255 address
        BOOLEAN is_active
    }
    CUSTOMERS {
        INT customer_id PK
        CHAR_10 phone UK "CHECK 10 digits"
        VARCHAR_100 full_name
        VARCHAR_100 email
        TIMESTAMP created_at
    }
    CUSTOMER_ACCOUNTS {
        INT account_id PK
        INT customer_id FK, UK
        VARCHAR_255 password_hash "scrypt hash"
        TIMESTAMP created_at
    }
    PREFERENCE_TAGS {
        INT preference_id PK
        VARCHAR_50 name UK
    }
    CUSTOMER_PREFERENCES {
        INT customer_id PK, FK
        INT preference_id PK, FK
    }
    RESTAURANT_TABLES {
        INT table_id PK
        INT branch_id FK
        VARCHAR_10 table_number "UNIQUE within branch"
        INT capacity "CHECK 1..20"
        ENUM location "indoor/outdoor/bar"
        BOOLEAN is_active
    }
    RESERVATIONS {
        INT reservation_id PK
        INT customer_id FK
        INT table_id FK
        INT branch_id FK
        DATETIME res_start
        DATETIME res_end "CHECK > res_start"
        INT party_size
        ENUM status "pending/booked/seated/cancelled/no_show/completed"
    }
    MENU_ITEMS {
        INT item_id PK
        VARCHAR_100 name
        ENUM category "starter/main/dessert/drink"
        DECIMAL_10_2 price "CHECK >= 0"
        BOOLEAN is_available
    }
    ORDERS {
        INT order_id PK
        INT reservation_id FK
        INT branch_id FK
        TIMESTAMP order_time
        ENUM status "open/served/paid/void"
    }
    ORDER_ITEMS {
        INT order_item_id PK
        INT order_id FK
        INT item_id FK
        INT quantity "CHECK > 0"
        DECIMAL_10_2 unit_price "price snapshot"
    }
    BILLS {
        INT bill_id PK
        INT order_id FK, UK "one bill per order"
        INT branch_id FK
        DECIMAL_10_2 subtotal
        DECIMAL_5_2 discount_pct "CHECK 0..100"
        DECIMAL_5_2 tax_pct
        DECIMAL_10_2 discount_amt
        DECIMAL_10_2 tax_amt
        DECIMAL_10_2 total
        TIMESTAMP paid_at
    }
    AUDIT_LOG {
        INT log_id PK
        VARCHAR_50 action
        VARCHAR_255 details
        TIMESTAMP logged_at
    }
```

`AUDIT_LOG` is populated by a trigger rather than by a foreign key, so the relationship to `BILLS` is shown for documentation purposes only. Menu items are chain-wide and shared by all branches. `v_customers` joins the two preference tables to present one display string; it stores no copy of that string.

## Cardinality summary

| Relationship | Cardinality | Rule enforced by |
|---|---|---|
| Branch → Tables | 1 : N | FK `restaurant_tables.branch_id`, unique `(branch_id, table_number)` |
| Branch → Reservations / Orders / Bills | 1 : N | FK `branch_id` on each table |
| Customer → Reservations | 1 : N | FK `reservations.customer_id` |
| Table → Reservations | 1 : N | FK `reservations.table_id` |
| Reservation → Orders | 1 : N | FK `orders.reservation_id` |
| Order → Order items | 1 : N | FK with `ON DELETE CASCADE` |
| Menu item → Order items | 1 : N | FK `order_items.item_id` |
| Order → Bill | 1 : 0..1 | UNIQUE FK `bills.order_id` |
| Customer → Preference tag | M : N | Composite PK `customer_preferences(customer_id, preference_id)` + two FKs |

## Normalization analysis

### First normal form (1NF)

- Every table has a primary key and atomic scalar columns.
- `order_items` stores one dish per row — never a comma-separated basket.
- Customer preferences are no longer a repeating group. `preference_tags` holds one tag per row and `customer_preferences` holds one customer–tag pair per row. The old comma-separated `customers.preferences` column is removed by `sql/09_normalization.sql`.
- `audit_log.details` is free-form text, acceptable for an append-only log.

### Second normal form (2NF)

- All non-key attributes depend on the whole primary key.
- `order_items` uses a surrogate `order_item_id`; `quantity` and `unit_price` depend on the full `(order_id, item_id)` pair, not on either part alone.
- `customer_preferences` has no non-key attribute: its composite key is the whole relationship, and the tag label lives only in `preference_tags`.
- `restaurant_tables.table_number` is only unique together with `branch_id`, which is captured by the composite unique index `uq_branch_table_number`.

### Third normal form (3NF)

- No transitive dependencies: customer data lives in `customers`, table attributes in `restaurant_tables`, dish price/category in `menu_items`, outlet details in `branches`.
- `bills.subtotal`, `discount_amt`, `tax_amt` and `total` are **derived** values, intentionally stored as a financial snapshot. Storing them avoids recalculating historical bills if a menu price or tax rule changes — a standard accounting exception to strict 3NF.
- `order_items.unit_price` is similarly a snapshot of `menu_items.price` at the moment of ordering.
- `branch_id` on reservations/orders/bills is a controlled denormalization for branch-scoped reads; the authoritative branch comes from the table FK chain, and the duplicated value is never edited independently.

## Constraint checklist

| Constraint | SQL / object |
|---|---|
| Unique 10-digit phone | `CHAR(10) UNIQUE CHECK (phone REGEXP '^[0-9]{10}$')` |
| Unique preference tag | `preference_tags.name UNIQUE` |
| One tag per customer | `PRIMARY KEY (customer_id, preference_id)` on `customer_preferences` |
| Table capacity 1–20 | `CHECK (capacity BETWEEN 1 AND 20)` |
| Table number unique per branch | `UNIQUE(branch_id, table_number)` |
| End after start | `CHECK (res_end > res_start)` |
| Positive party size / quantity | `CHECK (party_size > 0)`, `CHECK (quantity > 0)` |
| Non-negative prices | `CHECK (price >= 0)` |
| Discount range | `CHECK (discount_pct BETWEEN 0 AND 100)` |
| One bill per order | `UNIQUE(order_id)` on `bills` |
| No overlapping active bookings in a branch | `trg_no_overlap` + `trg_no_overlap_update` |
| Party fits the table | `trg_party_fits_capacity` + `trg_party_fits_capacity_update` |
| No empty / closed-order bills | `sp_generate_bill` raises `Order has no items` / `Order not found or already closed` |
