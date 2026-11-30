# Amber Cutlery — Restaurant Management System

A complete full-lifecycle DBMS application for a restaurant chain: table and reservation management, menu and order handling, transactional billing with tax and discount, customer preferences and history, and branch-aware sales/popularity reporting.

The project deliberately combines the concepts of four database labs into one working system:

1. **Data modeling** — normalized relational schema, keys, constraints, ERD.
2. **SQL querying** — joins, views, aggregates, subqueries, set operators, window functions.
3. **Transactions / procedural / security** — atomic transactions, stored procedure, triggers, roles and a least-privilege application user.
4. **Optimization / reporting** — indexes, `EXPLAIN` evidence, daily sales and popular-dish dashboards.

---

## 1. Quick start

### Prerequisites

- Node.js 18+ (tested with Node 24)
- MySQL 8.0+ (tested with MySQL 8.0)
- npm

### Database setup

Run the SQL scripts in order. `01_schema.sql` recreates the database, so this is a **fresh-install** path:

```bash
mysql -u root -p < sql/01_schema.sql
mysql -u root -p < sql/02_seed.sql
mysql -u root -p < sql/03_procedures_triggers.sql
mysql -u root -p < sql/04_security.sql
mysql -u root -p < sql/05_views_indexes.sql
mysql -u root -p < sql/08_hardening.sql      # hardened triggers/procedure + extra indexes
mysql -u root -p < sql/09_branches.sql       # chain/branch support
```

Optional lab evidence scripts:

```bash
mysql -u root -p < sql/06_test_transactions.sql
mysql -u root -p < sql/07_queries.sql
```

> On Windows PowerShell, pipe a script into the MySQL client, for example
> `Get-Content sql\09_branches.sql -Raw | mysql -u root -p restaurant_db`, or run the files from MySQL Workbench.

`04_security.sql` creates the application user `rest_app` with password `AppPass#123` and the `waiter_role` / `manager_role` roles. Change that password for any real deployment.

### Backend

```bash
cd backend
npm install
cp .env.example .env        # Windows: copy .env.example .env
npm start                   # http://localhost:5000/api/health
npm test                    # 7 integration smoke tests (needs the DB running)
```

> Quote passwords containing `#` in `.env`, otherwise dotenv treats the rest of the line as a comment.

### Frontend

```bash
cd frontend
npm install
npm run dev                 # http://localhost:5173
```

Vite proxies `/api` to `http://localhost:5000`, so the browser only talks to port 5173. `npm run lint` and `npm run build` both pass.

### Verify

- `GET http://localhost:5000/api/health` → `{"ok": true}`
- Open `http://localhost:5173` — dashboard shows live reservation, order and revenue numbers.
- Select an outlet in the top bar (or use `?branch=2`) — dashboard, orders, reservations, billing and reports all filter to that branch.

---

## 2. Project structure

```
.
├── backend/
│   ├── .env.example          # safe credentials template
│   ├── src/
│   │   ├── server.js         # Express app + central error handler
│   │   ├── db.js             # mysql2 connection pool (rest_app)
│   │   ├── routes/           # branches, tables, reservations, menu, orders,
│   │   │                     # billing, customers, reports
│   │   └── services/
│   │       └── billingService.js  # pure discount/tax/total calculation
│   └── tests/smoke.test.mjs  # automated API smoke tests
├── frontend/
│   ├── public/images/biryani-hero.jpg   # real photograph (Pexels)
│   └── src/
│       ├── App.jsx           # shell, sidebar, search, branch picker, theme
│       ├── BranchContext.jsx # shared outlet filter (?branch=)
│       ├── api.js            # axios instance (baseURL '/api')
│       ├── components/       # shared UI + restaurant brand icon
│       ├── pages/            # Dashboard, Reservations, Orders, Menu, Billing, Customers, Reports
│       └── styles.css        # flat white + green design system
├── sql/
│   ├── 01_schema.sql
│   ├── 02_seed.sql
│   ├── 03_procedures_triggers.sql
│   ├── 04_security.sql
│   ├── 05_views_indexes.sql
│   ├── 06_test_transactions.sql
│   ├── 07_queries.sql        # advanced query examples (lab 2)
│   ├── 08_hardening.sql      # improved triggers, procedure, extra indexes (labs 3 & 4)
│   └── 09_branches.sql       # chain/branch migration (lab 1)
└── docs/
    ├── ERD.md
    ├── er-diagram.mmd        # standalone Mermaid ER source
    ├── output-traces.md
    ├── project-report.md     # formal final report
    ├── project-report.pdf    # printable report
    ├── real-world-report.md
    └── screenshots/          # 9 UI screenshots + 1 rendered ERD
```

---

## 3. Feature map

| Area | What the app does | Where |
|---|---|---|
| Branches | Three seeded outlets; shared top-bar filter; branch-scoped bookings, bills and reports | `BranchContext.jsx`, `/api/branches`, `sql/09_branches.sql` |
| Tables | Indoor / outdoor / bar tables, capacity, free-table search within a branch | `Reservations.jsx`, `/api/tables/available` |
| Reservations | Create, status changes, conflict prevention, sorted by ID | `Reservations.jsx`, `trg_no_overlap`, `trg_no_overlap_update` |
| Menu | 9 seeded dishes, availability, add item, search/filter, show-more | `Menu.jsx`, `/api/menu` |
| Orders | Cart, price snapshot, status lifecycle, transaction rollback on error, popular dishes | `Orders.jsx`, `/api/orders` |
| Billing | Discount + tax calculation, atomic bill procedure, invoice, reprint | `Billing.jsx`, `sp_generate_bill`, `/api/billing/*` |
| Customers | Preferences, contact validation, order history | `Customers.jsx`, `/api/customers/*` |
| Reports | Daily sales chart, popular dishes, dashboard summary, per-branch views | `Reports.jsx`, `v_daily_sales`, `v_popular_dishes`, `v_branch_*` |

### Integrity rules enforced in the database

- `trg_no_overlap` / `trg_no_overlap_update` reject overlapping active bookings **within the same branch**. Table `T1` in Central and `T1` in Airport are different physical tables.
- `trg_party_fits_capacity` / `trg_party_fits_capacity_update` reject a guest count larger than the table capacity.
- `trg_bill_audit` records every bill in `audit_log`.
- `sp_generate_bill` re-checks duplicates, checks order status, derives the branch from the reservation, and runs `READ COMMITTED` with an exception handler that rolls back and re-signals.

The API repeats validation before writing (phone, email, preferences, menu category/price, date-times, party size, tax/discount ranges, non-empty orders), so bad input gets a helpful 400 message instead of a raw MySQL error.

### Billing flow

`POST /api/billing/generate` performs a fast duplicate check, then calls `CALL sp_generate_bill(order_id, discount_pct, tax_pct)`. The procedure sums `quantity * unit_price` (the price snapshot), applies discount before tax, inserts the bill, marks the order paid, and commits. A second attempt returns HTTP 409 with `Bill #N already exists — open it again from "Past bills".` The invoice can be reprinted any number of times through `/api/billing/invoice/:orderId`.

---

## 4. Lab-concept coverage

| Lab | Implementation | Evidence |
|---|---|---|
| 1 — Modeling | 9 base tables including `branches`, PK/FK, unique phone and bill-per-order, CHECK constraints, `order_items.unit_price` snapshot | `sql/01…`, `sql/09…`, [ERD](docs/ERD.md) |
| 2 — Querying | Multi-table joins in every list endpoint; `GROUP BY`/`HAVING`, correlated subqueries, `EXISTS`/`NOT EXISTS`, `UNION ALL`, window functions, `CASE` | `sql/07_queries.sql`, [output traces](docs/output-traces.md) |
| 3 — Transactions / procedural / security | Explicit transaction in `POST /api/orders`; stored procedure; four protective triggers + audit trigger; parameterized queries; roles `waiter_role` / `manager_role`; app user `rest_app` | `sql/03…`, `sql/04…`, `sql/08…` |
| 4 — Optimization / reporting | 9 named indexes, four reporting views, `EXPLAIN` proof, daily sales chart, popular dish ranking | `sql/05…`, `sql/08…`, `sql/09…`, [EXPLAIN traces](docs/output-traces.md) |

---

## 5. API reference

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Health check |
| GET | `/api/branches` | Active outlets |
| GET | `/api/tables` · `/api/tables?branch_id=2` | All tables, optionally one outlet |
| GET | `/api/tables/available?start=&end=&party=&branch_id=` | Free tables for a slot |
| GET | `/api/reservations` | All reservations (ID ascending), optional branch filter |
| POST | `/api/reservations` | Create booking (branch derived from table; triggers validate) |
| PATCH | `/api/reservations/:id/status` | Change booking status |
| GET | `/api/menu` · POST `/api/menu` | Available dishes / add dish |
| GET | `/api/orders` · POST `/api/orders` | Orders / atomic order creation |
| PATCH | `/api/orders/:id/status` | open → served / void |
| GET | `/api/billing/bills` | Paid bills, optional branch filter |
| POST | `/api/billing/generate` | Generate bill via stored procedure |
| GET | `/api/billing/invoice/:orderId` | Invoice with line items |
| GET | `/api/customers` · POST `/api/customers` | Customers / validated add |
| GET | `/api/customers/:id/history` | Customer order history |
| GET | `/api/reports/summary` · `/daily-sales` · `/popular-dishes` | Reports, all accept `branch_id` |

All inputs are bound with `?` placeholders; the only dynamic SQL identifier is a fixed whitelist of view names in `reports.js`.

---

## 6. Design notes

- **Theme:** white background, green accent, borders instead of shadows, DM Sans / Plus Jakarta Sans typography, Lucide icons.
- **Brand icon:** SVG Repo "Restaurant store" component (`frontend/src/components/RestaurantIcon.jsx`).
- **Imagery:** one real biryani photograph from Pexels (`biryani-hero.jpg`); no generated or placeholder food images.
- **Mobile:** 44×44 px touch targets; collapsible sidebar.
- **Branding:** "Amber Cutlery", admin shown as "Tarun Nehar · Admin"; search placeholder `Search for food, orders, or customers...`.

---

## 7. Screenshots and evidence

| Screenshot | File |
|---|---|
| Dashboard | [01-dashboard.png](docs/screenshots/01-dashboard.png) |
| Reservations | [02-reservations.png](docs/screenshots/02-reservations.png) |
| Orders + popular dishes | [03-orders.png](docs/screenshots/03-orders.png) |
| Menu | [04-menu.png](docs/screenshots/04-menu.png) |
| Billing | [05-billing.png](docs/screenshots/05-billing.png) |
| Customers | [06-customers.png](docs/screenshots/06-customers.png) |
| Reports | [07-reports.png](docs/screenshots/07-reports.png) |
| Invoice | [08-invoice.png](docs/screenshots/08-invoice.png) |
| Riverside branch reports | [09-reports-riverside.png](docs/screenshots/09-reports-riverside.png) |
| ER diagram (rendered) | [10-er-diagram.png](docs/screenshots/10-er-diagram.png) |

The editable Mermaid source is [docs/er-diagram.mmd](docs/er-diagram.mmd); the same diagram is embedded in [docs/ERD.md](docs/ERD.md).

API responses, trigger errors, branch end-to-end trace, advanced query outputs and `EXPLAIN` plans are in [docs/output-traces.md](docs/output-traces.md).

A short explanation of where this system is used in practice is in [docs/real-world-report.md](docs/real-world-report.md).

The formal submission report is available as [Markdown](docs/project-report.md) and [PDF](docs/project-report.pdf). It covers the problem statement, database design, all four lab areas, verification results and evidence links.

---

## 8. Known scope limits

- `customers.preferences` is a comma-separated varchar for simplicity; a strictly 1NF design would use a `customer_preferences` child table.
- Reports support branch filtering but not arbitrary date ranges; export is print-to-PDF via the browser.
- Authentication is demonstrated at the **database role level** (`waiter_role`, `manager_role`, `rest_app`); the web UI itself has no login screen. These are documented so the submission is honest about scope while every required lab concept remains demonstrable.
