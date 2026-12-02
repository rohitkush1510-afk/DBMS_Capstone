# Output traces and lab evidence

All traces below were captured from the running application on `2026-11-28`. API responses came from `http://localhost:5001`; SQL results came from MySQL 8.0 via the same connection pool used by the backend.

---

## 1. API smoke traces

```text
GET /api/health -> 200
{ "ok": true }

GET /api/reports/summary -> 200
{
  "active_reservations": 1,
  "open_orders": 1,
  "today_revenue": "3812.13"
}

GET /api/reports/daily-sales -> 200
[
  {
    "sale_date": "2026-11-28",
    "bills_count": 3,
    "gross": "3690.00",
    "discounts": "59.40",
    "taxes": "181.53",
    "net_revenue": "3812.13"
  }
]
```

`GET /api/reports/popular-dishes -> 200` returned 8 ranked dishes, led by:

```json
[
  { "item_id": 9, "name": "Cold Coffee",      "category": "drink",   "times_ordered": "14", "revenue": "2100.00" },
  { "item_id": 5, "name": "Margherita Pizza", "category": "main",    "times_ordered": "3",  "revenue": "840.00"  },
  { "item_id": 1, "name": "Paneer Tikka",     "category": "starter", "times_ordered": "2",  "revenue": "360.00"  },
  { "item_id": 6, "name": "Gulab Jamun",      "category": "dessert", "times_ordered": "2",  "revenue": "180.00"  }
]
```

### Validation and duplicate-bill guards

```text
POST /api/billing/generate  { "order_id": 5, "discount_pct": 0, "tax_pct": 5 } -> 409
{ "error": "Bill #6 already exists — open it again from \"Past bills\"." }

POST /api/customers  { "full_name": "Trace User", "phone": "12345", ... } -> 400
{ "error": "Phone must contain exactly 10 digits" }

POST /api/customers  { "full_name": "Trace User", "phone": "12345678901", ... } -> 400
{ "error": "Phone must contain exactly 10 digits" }
```

---

## 2. Trigger and procedure tests (Lab 3)

### Reservation overlap — INSERT rejected

```sql
INSERT INTO reservations (customer_id, table_id, res_start, res_end, party_size)
VALUES (1, 4, '2026-11-28 20:30:00', '2026-11-28 21:30:00', 2);
```

```text
ERROR: Table already reserved for this time slot
```

(Table 4 already had an active `seated` booking from 20:00 to 22:32, so the trigger correctly blocked the new booking.)

### Reservation overlap — UPDATE rejected

Inside a transaction, two temporary bookings were created on table 2, then the first was extended into the second:

```text
Created temp reservations 5 and 6
EXPECTED ERROR: Table already reserved for this time slot
Rolled back test data.
Reservation count after rollback: 3
```

This proves `trg_no_overlap_update` protects rescheduling as well as new bookings.

### Stored procedure duplicate guard

```sql
CALL sp_generate_bill(5, 0, 5);
```

```text
ERROR: Bill already exists for this order
```

### Database objects present

```json
[
  { "kind": "trigger",   "name": "trg_bill_audit" },
  { "kind": "trigger",   "name": "trg_no_overlap" },
  { "kind": "trigger",   "name": "trg_no_overlap_update" },
  { "kind": "trigger",   "name": "trg_party_fits_capacity" },
  { "kind": "trigger",   "name": "trg_party_fits_capacity_update" },
  { "kind": "procedure", "name": "sp_generate_bill" },
  { "kind": "view",      "name": "v_daily_sales" },
  { "kind": "view",      "name": "v_popular_dishes" },
  { "kind": "view",      "name": "v_branch_daily_sales" },
  { "kind": "view",      "name": "v_branch_popular_dishes" }
]
```

---

## 3. `EXPLAIN` traces (Lab 4)

### Reservation conflict lookup — index used

```sql
EXPLAIN SELECT * FROM reservations
WHERE table_id=4 AND status IN ('booked','seated')
  AND '2026-11-28 20:30:00' < res_end
  AND '2026-11-28 21:30:00' > res_start;
```

```text
id=1  type=range  possible_keys=idx_res_table_time  key=idx_res_table_time
key_len=9  rows=1  filtered=33.33  Extra="Using index condition; Using where"
```

### Available-tables lookup — correlated subquery uses index

```text
id=1  table=t             type=ALL   rows=5   Extra="Using where"
id=1  table=reservations  type=ref   key=idx_res_table_time  rows=1
      ref=restaurant_db.t.table_id   Extra="Using where; Not exists"
```

The outer table scan is intentional: there are only five tables. The expensive part — matching reservations — is resolved by `idx_res_table_time` (1 row probed instead of scanning the reservation table).

### Popular-dishes view

```text
id=1  table=<derived2>  type=ALL    rows=14
id=2  table=oi          type=ALL    possible_keys=item_id  rows=14  Extra="Using temporary; Using filesort"
id=2  table=m           type=eq_ref key=PRIMARY             rows=1
```

This trace motivated the hardening index `idx_order_items_cover(item_id, quantity, unit_price)`, which supplies the grouped columns directly from the index.

### Index inventory after hardening

```json
[
  { "TABLE_NAME": "reservations",     "INDEX_NAME": "idx_res_table_time" },
  { "TABLE_NAME": "reservations",     "INDEX_NAME": "idx_res_status_time" },
  { "TABLE_NAME": "reservations",     "INDEX_NAME": "idx_res_branch_table_time" },
  { "TABLE_NAME": "orders",           "INDEX_NAME": "idx_orders_res" },
  { "TABLE_NAME": "orders",           "INDEX_NAME": "idx_orders_branch_res" },
  { "TABLE_NAME": "order_items",      "INDEX_NAME": "idx_order_items_cover" },
  { "TABLE_NAME": "bills",            "INDEX_NAME": "idx_bills_paid_at" },
  { "TABLE_NAME": "bills",            "INDEX_NAME": "idx_bills_order_paid" },
  { "TABLE_NAME": "bills",            "INDEX_NAME": "idx_bills_branch_paid" },
  { "TABLE_NAME": "restaurant_tables","INDEX_NAME": "uq_branch_table_number" }
]
```

---

## 4. Advanced query outputs (Lab 2)

The full script is `sql/10_queries.sql`. Representative outputs:

### Query 1 — `GROUP BY` + `HAVING` (dishes ordered at least twice)

```text
Cold Coffee       drink    14  2100.00
Margherita Pizza  main      3   840.00
Paneer Tikka      starter   2   360.00
Gulab Jamun       dessert   2   180.00
```

### Query 2 — correlated subqueries (counts per customer)

```text
1  Asha Rao     reservations=1  orders=0
2  Ben Carter   reservations=1  orders=3
4  Nakul        reservations=1  orders=2
3  Chen Wei     reservations=0  orders=0
```

### Query 3 — `NOT EXISTS` (free tables for a slot)

```text
T2  capacity=4  indoor
T3  capacity=6  outdoor
T5  capacity=8  indoor
```

### Query 4 — `EXISTS` (customers who have paid)

```text
2  Ben Carter
4  Nakul
```

### Query 5 — `UNION ALL`

```text
3  seated  Ben Carter  T4  2026-11-28T14:30:00.000Z
```

### Query 6 — window functions

```text
Cold Coffee       revenue=2100.00  revenue_rank=1  category_rank=1
Margherita Pizza  revenue=840.00   revenue_rank=2  category_rank=1
Paneer Tikka      revenue=360.00   revenue_rank=3  category_rank=1
...
```

### Query 7 — `CASE` expression

```text
2  paid    Completed
3  paid    Completed
5  paid    Completed
6  open    Kitchen queue
7  served  Ready to bill
```

---

## 5. Branch / chain trace (Lab 1 + Lab 4)

Branches and tables after migration:

```text
branch_id  name
1          Amber Cutlery - Central
2          Amber Cutlery - Riverside
3          Amber Cutlery - Airport

branch_id  table_number  capacity  location
1          T1            2         indoor
1          T2            4         indoor
1          T3            6         outdoor
1          T4            4         bar
1          T5            8         indoor
2          B1            4         bar
2          T1            4         indoor   <-- same number, different outlet
2          T2            6         outdoor
3          T1            2         indoor
3          T2            8         indoor
```

End-to-end booking → order → bill in branch 2:

```text
branch-2 table: 6 Amber Cutlery - Riverside
reservation: 7
order: 8
bill: {"bill_id":7,"order_id":8,"subtotal":"360.00","discount_pct":"10.00",
       "tax_pct":"5.00","discount_amt":"36.00","tax_amt":"16.20",
       "total":"340.20","paid_at":"2026-11-28T13:05:41.000Z","branch_id":2}
invoice branch: Amber Cutlery - Riverside  lines: 1
branch-2 summary after bill: {"active_reservations":1,"open_orders":0,"today_revenue":"340.20"}
```

The test rows were removed afterwards, leaving the original 3 reservations and 3 bills.

Branch-filtered API responses:

```text
GET /api/branches              -> 200, 3 outlets
GET /api/tables                -> 200, 10 tables
GET /api/tables?branch_id=2    -> 200, 3 tables
GET /api/reservations?branch_id=3 -> 200, 0 rows
GET /api/reports/summary?branch_id=2 (before test) -> {"active_reservations":0,"open_orders":0,"today_revenue":"0.00"}
GET /api/reports/daily-sales?branch_id=2 -> 200, []
```

---

## 6. Security trace (Lab 3)

The API connects using the credentials configured in `backend/.env` (`DB_USER` / `DB_PASSWORD`). For the least-privilege DB lab path, `sql/04_security.sql` provisions `rest_app`; in local development a root/dev MySQL user may be used instead. The trace below shows a local development capture:

```text
SELECT CURRENT_USER(), DATABASE()
-> root@localhost , restaurant_db
```

---

## 7. Normalization trace (1NF)

`sql/09_normalization.sql` replaces the old comma-separated preference text with a lookup table and a bridge table.

```text
SELECT COLUMN_NAME FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA='restaurant_db' AND TABLE_NAME='customers';
-> customer_id, full_name, phone, email, created_at
   (no preferences column)

SELECT preference_id, name FROM preference_tags ORDER BY preference_id;
1  none
2  vegetarian
3  non-vegetarian
4  vegan
5  window seat
6  no peanuts
7  extra spicy
8  quiet corner

SELECT customer_id, preference_id FROM customer_preferences;
1  2   -> Asha / vegetarian
1  5   -> Asha / window seat
2  6   -> Ben / no peanuts
3  7   -> Chen / extra spicy

SELECT customer_id, full_name, preferences FROM v_customers;
1  Asha Rao    vegetarian, window seat
2  Ben Carter  no peanuts
3  Chen Wei    extra spicy
```

API trace after the change:

```text
GET  /api/customers/preferences -> 200
POST /api/customers             -> 201, writes one customer_preferences row
POST /api/customer/bookings    -> 201, pending reservation for signed-in customer
GET  /api/reservations          -> 200, preference shown from v_customers
PATCH /api/reservations/1/status -> booked
PATCH /api/reservations/2/status -> cancelled
```

Demo rows were removed afterwards; the seeded three customers and their four preference links remain.
```
