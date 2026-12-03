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
mysql -u root -p < sql/06_reservation_requests.sql  # pending status migration
mysql -u root -p < sql/07_hardening.sql             # hardened triggers/procedure + indexes
mysql -u root -p < sql/08_branches.sql              # chain/branch support
mysql -u root -p < sql/09_normalization.sql         # 1NF preference lookup + bridge
mysql -u root -p < sql/11_customer_login.sql        # customer portal accounts
```

Optional lab evidence script:

```bash
mysql -u root -p < sql/10_queries.sql
```

> On Windows PowerShell, pipe a script into the MySQL client, for example
> `Get-Content sql\08_branches.sql -Raw | mysql -u root -p restaurant`, or run the files from MySQL Workbench.

> For Railway, import the combined dump; it creates the `restaurant` database if needed, then rebuilds and seeds the tables:
> `mysql -h <host> -P <port> -u root -p < sql/railway_dump.sql`.
> The dump recreates tables and seed data; it does not drop the database itself.

`04_security.sql` creates the application user `rest_app` with password `AppPass#123` and the `waiter_role` / `manager_role` roles. Change that password for any real deployment.

### Backend

```bash
cd backend
npm install
cp .env.example .env        # Windows: copy .env.example .env
npm start                   # http://localhost:5001/api/health
```

> Database connection settings live in `.env`: `DB_HOST`, `DB_PORT` (defaults to `3306`), `DB_USER`, `DB_PASSWORD` and `DB_NAME`.
> Quote passwords containing `#` in `.env`, otherwise dotenv treats the rest of the line as a comment.
> The backend checks/creates `customer_accounts` on startup so customer login works on an existing database, but you should still run the SQL migrations for the full schema, views, triggers, and roles.
> The backend checks/creates `customer_accounts` on startup so customer login works on an existing database, but you should still run the SQL migrations for the full schema, views, triggers, and roles.

### Frontend

```bash
cd frontend
npm install
cp .env.example .env        # Windows: copy .env.example .env
npm run dev                 # http://localhost:5173
```

Frontend settings live in `.env`: `VITE_API_BASE_URL` (default `/api`), `VITE_API_PROXY_TARGET` (default `http://localhost:5001`) and `VITE_PORT` (default `5173`). Vite proxies `/api` to the backend, so the browser only talks to port 5173. `npm run lint` and `npm run build` pass. `npm run build` generates `dist/` for static hosting/preview; it is ignored by Git and should not be committed.

### Deploying on Railway + Vercel

1. **Backend and MySQL — Railway**
   - Create a MySQL service, then a Web Service with root directory `backend`.
   - Build command: `npm install`; start command: `npm start`.
   - Add the database variables from `backend/.env.example` in the Railway service's Variables tab.
   - When the backend and MySQL are in the same Railway project, `DB_HOST` can use the internal host (`mysql.railway.internal`, port `3306`). Otherwise use the public proxy host and port from the MySQL service's Connect tab.
   - Add `AUTH_SECRET`, `ADMIN_USERNAME`, `ADMIN_PASSWORD` and `ADMIN_NAME` as well.
   - Do not set `PORT`; Railway provides it.
   - The backend root URL returns a JSON status response and `/api/health` is the health check.

2. **Frontend — Vercel**
   - Import the repository and set the project Root Directory to `frontend`.
   - Framework preset: Vite. Build command: `npm run build`. Output directory: `dist`.
   - Add `VITE_API_BASE_URL=https://<your-backend>.up.railway.app/api` under Project Settings → Environment Variables for Production (and Preview if needed). No trailing slash.
   - Redeploy after adding the variable. `frontend/vercel.json` rewrites all routes to `index.html` so refreshing a React Router page works.

`.env` is ignored by Git, so Vercel and Railway read their settings from their own dashboards, not from the repository.

### Verify

- `GET http://localhost:5001/api/health` → `{"ok": true}`
- Open `http://localhost:5173` — the login screen appears.
- Admin demo login uses `ADMIN_USERNAME` / `ADMIN_PASSWORD` from `backend/.env` (the template defaults to **admin / admin123**; change it for real use). The dashboard shows live reservation, order and revenue numbers.
- Customer login: create an account from the same screen, then book a table from the customer portal and track it under “My reservations”.
- Select an outlet in the top bar (or use `?branch=2`) — dashboard, orders, reservations, billing and reports all filter to that branch.

---

## 2. Project structure

```
.
├── backend/
│   ├── .env.example          # safe credentials template
│   ├── src/
│   │   ├── server.js         # Express app + central error handler
│   │   ├── auth.js           # scrypt passwords + signed tokens + role guard
│   │   ├── db.js             # mysql2 connection pool (configured via .env)
│   │   ├── routes/           # auth, customer portal, branches, tables,
│   │   │                     # reservations, menu, orders, billing, customers, reports
│   │   └── services/
│   │       ├── billingService.js     # pure discount/tax/total calculation
│   │       ├── customerService.js    # auto find/create + preferences
│   │       └── reservationService.js # slot validation + table assignment
├── frontend/
│   ├── .env.example                     # API URL, proxy target, dev port
│   ├── public/images/biryani-hero.jpg   # real photograph (Pexels)
│   └── src/
│       ├── App.jsx           # role-aware shell: admin dashboard or customer portal
│       ├── AuthContext.jsx   # login/signup/logout + stored session
│       ├── BranchContext.jsx # shared outlet filter (?branch=)
│       ├── api.js            # axios instance + bearer-token interceptor
│       ├── components/       # shared UI + restaurant brand icon
│       ├── pages/            # Login, CustomerPortal, Dashboard, Reservations, Orders, Menu, Billing, Customers, Reports
│       └── styles.css        # flat white + green design system
├── sql/
│   ├── 01_schema.sql               # base tables + constraints
│   ├── 02_seed.sql                 # sample data
│   ├── 03_procedures_triggers.sql  # initial procedure + triggers
│   ├── 04_security.sql             # roles + app user
│   ├── 05_views_indexes.sql        # base views + indexes
│   ├── 06_reservation_requests.sql # pending status migration
│   ├── 07_hardening.sql            # hardened procedure/triggers + indexes
│   ├── 08_branches.sql             # chain/branch migration
│   ├── 09_normalization.sql        # 1NF preference lookup + bridge + view
│   ├── 10_queries.sql              # lab 2 query demos (optional)
│   ├── 11_customer_login.sql       # customer portal account table
│   └── railway_dump.sql            # Railway-safe rebuild + seed dump for restaurant DB
├── .gitignore                # ignores node_modules, env files, dist, logs
└── docs/
    ├── ERD.md                # embedded Mermaid ER source
    ├── output-traces.md
    ├── viva-guide.md         # teacher showcase + likely questions
    ├── project-report.pdf    # formal report
    ├── real-world-report.md
    └── screenshots/          # 9 UI screenshots + 1 rendered ERD
```

---

## 3. Feature map

| Area | What the app does | Where |
|---|---|---|
| Login | Shared admin/customer sign-in; customer signup creates a directory entry; admin uses env-configured credentials | `Login.jsx`, `AuthContext.jsx`, `/api/auth/*`, `sql/11_customer_login.sql` |
| Branches | Three seeded outlets; shared top-bar filter; branch-scoped bookings, bills and reports | `BranchContext.jsx`, `/api/branches`, `sql/08_branches.sql` |
| Tables | Indoor / outdoor / bar tables, capacity, free-table search within a branch | `Reservations.jsx`, `CustomerPortal.jsx`, `/api/tables/available` |
| Reservations | Customer portal booking, auto-updating admin list, approve/decline, conflict prevention | `CustomerPortal.jsx`, `Reservations.jsx`, `/api/customer/bookings`, `trg_no_overlap`, `trg_no_overlap_update` |
| Menu | 9 seeded dishes, availability, add item, search/filter, show-more | `Menu.jsx`, `/api/menu` |
| Orders | Cart, price snapshot, status lifecycle, transaction rollback on error, popular dishes | `Orders.jsx`, `/api/orders` |
| Billing | Discount + tax calculation, atomic bill procedure, invoice, reprint | `Billing.jsx`, `sp_generate_bill`, `/api/billing/*` |
| Customers | Auto-populated directory, normalized preference tags, login status, order history | `Customers.jsx`, `/api/customers/*`, `v_customers` |
| Normalization | Preference lookup + many-to-many bridge instead of comma-separated tags; one dropdown source from the DB | `preference_tags`, `customer_preferences`, `sql/09_normalization.sql` |
| Reports | Daily sales chart, popular dishes, dashboard summary, per-branch views | `Reports.jsx`, `v_daily_sales`, `v_popular_dishes`, `v_branch_*` |

### Integrity rules enforced in the database

- Customer requests start as `pending` and do not count as active bookings until an admin approves them. Availability checks hold pending slots so two customers cannot request the same table/time.
- Preference tags are rows in `preference_tags`; `customer_preferences(customer_id, preference_id)` is the only write target. `v_customers` joins them for display, so no comma-separated value is stored.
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
| 1 — Modeling | 12 tables including `branches`, lookup + bridge tables for preferences, PK/FK, unique phone and bill-per-order, CHECK constraints, `order_items.unit_price` snapshot | `sql/01…`, `sql/08…`, `sql/09…`, [ERD](docs/ERD.md) |
| 2 — Querying | Multi-table joins in every list endpoint; `GROUP BY`/`HAVING`, correlated subqueries, `EXISTS`/`NOT EXISTS`, `UNION ALL`, window functions, `CASE` | `sql/10_queries.sql`, [output traces](docs/output-traces.md) |
| 3 — Transactions / procedural / security | Explicit transactions in `POST /api/orders` and customer writes; stored procedure; four protective triggers + audit trigger; parameterized queries; roles `waiter_role` / `manager_role`; app user `rest_app` (configurable in `.env`) | `sql/03…`, `sql/04…`, `sql/07…`, `sql/09…` |
| 4 — Optimization / reporting | 10 named indexes, five views, `EXPLAIN` proof, daily sales chart, popular dish ranking | `sql/05…`, `sql/07…`, `sql/08…`, `sql/09…`, [EXPLAIN traces](docs/output-traces.md) |

---

## 5. API reference

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Health check |
| POST | `/api/auth/login` | Admin (`username`/`password`) or customer (`phone`/`password`) login |
| POST | `/api/auth/signup` | Customer signup; creates/updates the customer directory entry and account |
| GET | `/api/auth/me` | Current signed-in user (bearer token) |
| GET | `/api/branches` | Active outlets |
| GET | `/api/tables` · `/api/tables?branch_id=2` | All tables, optionally one outlet |
| GET | `/api/tables/available?start=&end=&party=&branch_id=` | Free tables for a slot |
| GET | `/api/customer/profile` | Signed-in customer's profile |
| GET | `/api/customer/reservations` | Signed-in customer's reservations |
| POST | `/api/customer/bookings` | Customer books a table for their own account (pending approval) |
| PATCH | `/api/customer/reservations/:id/cancel` | Cancel own pending/booked reservation |
| GET | `/api/reservations` | All reservations with customer details, pending first, optional branch filter |
| POST | `/api/reservations` | Admin direct booking with inline guest details (auto-adds the customer; confirmed immediately) |
| PATCH | `/api/reservations/:id/status` | Approve (`booked`), decline (`cancelled`), or advance the status lifecycle |
| GET | `/api/menu` · POST `/api/menu` | Available dishes / add dish (admin) |
| GET | `/api/orders` · POST `/api/orders` | Orders / atomic order creation (admin) |
| PATCH | `/api/orders/:id/status` | open → served / void (admin) |
| GET | `/api/billing/bills` | Paid bills, optional branch filter (admin) |
| POST | `/api/billing/generate` | Generate bill via stored procedure (admin) |
| GET | `/api/billing/invoice/:orderId` | Invoice with line items (admin) |
| GET | `/api/customers` · POST `/api/customers` | Customer directory / admin intake (auto-populated by signup and bookings) |
| GET | `/api/customers/preferences` | Preference options read from `preference_tags` |
| GET | `/api/customers/:id/history` | Customer order history |
| GET | `/api/reports/summary` · `/daily-sales` · `/popular-dishes` | Reports, all accept `branch_id` (admin) |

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

The editable Mermaid source is embedded in [docs/ERD.md](docs/ERD.md).

API responses, trigger errors, branch end-to-end trace, advanced query outputs and `EXPLAIN` plans are in [docs/output-traces.md](docs/output-traces.md). A feature-by-feature presentation flow with likely teacher questions is in [docs/viva-guide.md](docs/viva-guide.md).

A short explanation of where this system is used in practice is in [docs/real-world-report.md](docs/real-world-report.md).

The formal submission report is available as [PDF](docs/project-report.pdf). It covers the problem statement, database design, all four lab areas, verification results and evidence links.

---

## 8. Known scope limits

- `bills` amounts and `order_items.unit_price` are deliberate financial snapshots; branch IDs on orders/bills are a controlled denormalization for fast chain-wide reporting.
- Reports support branch filtering but not arbitrary date ranges; export is print-to-PDF via the browser.
- Authentication works at both levels: database roles (`waiter_role`, `manager_role`, `rest_app`) and the web app (scrypt-hashed customer passwords, signed bearer tokens, admin/customer route guards). The admin account is configured through `ADMIN_USERNAME` / `ADMIN_PASSWORD`; customer accounts are created from the login screen. Customer login can fall back to the API's startup schema check for `customer_accounts`, but full SQL migrations are still required for a complete install.


	
Deployment Link : https://dbms-capstone-rho.vercel.app/