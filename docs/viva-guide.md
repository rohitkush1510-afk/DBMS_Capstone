# Teacher showcase / viva guide

Use this when presenting **Amber Cutlery**. Keep the story simple:

> This is a branch-aware restaurant management system with one shared login for staff and customers. Staff use the dashboard to manage tables, bookings, orders, billing and reports. Customers sign in to book a table; the request appears in the admin list and an admin approves or declines it. The database enforces the important rules with constraints, triggers, a stored procedure, views and indexes.

---

## 1. Feature structure at a glance

| Feature | UI | API | Database / concept | Why it is built this way |
|---|---|---|---|---|
| Branches | Top-bar outlet filter | `GET /api/branches`, every list accepts `branch_id` | `branches` table, branch FKs, branch views and indexes | Shows lab 1 modeling and chain support; one filter scopes the whole app |
| Tables | Table map + availability chips | `GET /api/tables`, `GET /api/tables/available` | `restaurant_tables`, capacity, `is_active` | Staff can see outlets; customers only get tables that fit and are free |
| Customer booking | `CustomerPortal.jsx` at login | `POST /api/customer/bookings` | Transaction: customer-owned pending reservation | Signed-in customer submits request; staff still controls confirmation |
| Admin reservations | `Reservations.jsx` at `/reservations` | `GET /api/reservations`, `PATCH /api/reservations/:id/status` | `reservations.status` = `pending → booked / cancelled` | Approval step prevents unconfirmed bookings from becoming active |
| Auto-updating list | Pending requests panel | List re-fetched every 8 seconds | — | Simple polling, no extra dependency; new requests appear without reload |
| Customer master | `Customers.jsx` | `GET/POST /api/customers`, `/:id/history`, `/preferences` | `customers`, `preference_tags`, `customer_preferences`, `v_customers` | Walk-ins and online requesters live in one table; tags are atomic rows, not a text list |
| Orders | `Orders.jsx` | `POST /api/orders`, `PATCH /:id/status` | Explicit transaction + rollback; `unit_price` snapshot | Cart is atomic; old bills do not change when menu prices change |
| Billing | `Billing.jsx` | `POST /api/billing/generate`, invoice endpoint | `sp_generate_bill`, duplicate guard, 409 response | Money logic stays inside the DB and is committed atomically |
| Reports | `Reports.jsx`, dashboard cards | `GET /api/reports/*` | `v_daily_sales`, `v_popular_dishes`, branch views | Lab 2/4 evidence: aggregates, joins, views, `EXPLAIN` |
| Security | Shared login, role guards | Parameterized queries everywhere | `waiter_role`, `manager_role`, `rest_app` | Lab 3: least privilege at DB level; scrypt passwords + signed tokens at the app level |
| Normalization | Same forms, fewer repeated values | `GET /api/customers/preferences` | Lookup table + bridge table + `v_customers` | Fixes the 1NF repeating group and gives the dropdown one DB source of truth |

---

## 2. Five-minute demo flow

1. **Start the app**
   - Backend: `cd backend && npm start` → `http://localhost:5001/api/health`
   - Frontend: `cd frontend && npm run dev` → `http://localhost:5173`

2. **Dashboard** — show live active reservations, open orders and today’s revenue. Mention branch filter at the top.

3. **Customer booking** — log in as a customer (or create an account) and open **Book a table**.
   - Enter date/time and guests. The account’s saved contact details and preference are used.
   - Submit. Show the confirmation: reservation ID + **pending approval**.

4. **Admin approval** — open `/reservations`.
   - The pending request appears in **Pending requests** with phone, email and preference.
   - Click **Approve** → status becomes `booked`; click **Decline** on another request → `cancelled`.
   - Point out the list refreshes automatically.

5. **Customer details** — open `/customers`.
   - The same phone is now in the customer list. If the phone already existed, its name/email were updated and its preference links were replaced instead of duplicated.
   - Point to `preference_tags` and `customer_preferences` in the SQL folder to show the 1NF design.

6. **Order → bill → invoice** — create an order from an approved reservation, add items, generate a bill, then reprint the invoice.

7. **Reports + evidence** — show daily sales, popular dishes, branch filter, then `docs/ERD.md` and `docs/output-traces.md`.

---

## 3. Questions the teacher is most likely to ask

### “Why do you have an admin add customer and book table if customers can book online?”

Because a restaurant does not receive every booking through the website. Walk-ins and phone bookings are entered by staff. The online form creates a **pending request**, while the admin form creates a **confirmed booking** immediately. Both write to the same `customers` and `reservations` tables, so there is no duplicate data model — just two entry points for the same business process.

### “Why is there no separate ‘add customer’ form?”

`customers` is master data, but the UI no longer asks staff to type it twice. A customer account signup creates the row, and every booking (customer portal or admin) runs `findOrCreateCustomer`: look up the phone with `FOR UPDATE`, update name/email if found, insert otherwise. Centralising customers means reservations, orders, bills and history all reference one `customer_id` and the directory stays current automatically.

### “Why are there two booking flows?”

| Flow | Actor | Result | Table choice |
|---|---|---|---|
| Customer portal → Book a table | Signed-in customer | `pending`, needs approval | Auto-assigned smallest suitable free table |
| `/reservations` → Admin direct booking | Staff | `booked`, confirmed now | Staff chooses a table or lets the system auto-assign |

Different actors, different trust level, same database tables and validation rules. Both flows call the same `findOrCreateCustomer` helper, so the guest appears in the customer directory either way.

### “How does customer login work?”

One shared login screen has Admin and Customer tabs. Customers sign up with name, phone, email, preference and password; the password is hashed with Node's built-in `scrypt` and stored in `customer_accounts`, separate from the customer profile so a walk-in booking can exist without a login. Successful login returns a signed HMAC bearer token. Admin routes require the `admin` role; `/api/customer/*` requires the `customer` role. Database roles (`waiter_role`, `manager_role`, `rest_app`) still demonstrate least privilege at the SQL layer.

### “Why add a `pending` status?”

A customer request is not a confirmed reservation until staff checks the slot. `pending` makes that explicit. Triggers only treat `booked`/`seated` as active, so pending rows do not block the database, while `/tables/available` still holds pending slots to prevent two customers requesting the same table/time.

### “What redundancy did you remove, and why?”

The old `customers.preferences` column stored values like `vegetarian, window seat` as one string. That is a repeating group and breaks 1NF. It is now split into `preference_tags(name)` and `customer_preferences(customer_id, preference_id)`. The API writes only bridge rows and reads `v_customers`, which joins them into one display string. The dropdown options come from `GET /api/customers/preferences`, so adding a tag in the database changes the UI without editing frontend code.

### “Why do customer details update automatically?”

Both `POST /api/customer/bookings` and the admin `POST /api/reservations` run in a transaction. Admin bookings look up the phone with `FOR UPDATE`; if found, they update name/email, otherwise they insert a new customer, replace the preference bridge rows, and insert the reservation. The customer portal uses the signed-in `customer_id`. One transaction, so a half-saved booking is impossible and the customer list stays current.

### “Why does the admin list update by itself?”

It re-fetches `/api/reservations` every 8 seconds. This is simple polling — reliable, no WebSocket dependency, and enough for a demo. The whole list, not just a counter, is refreshed so customer details and statuses stay consistent.

### “Why approve/decline instead of directly booking?”

Approval is the business rule. It converts `pending → booked`, and at that moment the database overlap trigger runs. If another booking took the table, approval fails with a clear error. Declining sets `cancelled` and frees the slot.

### “Why do you check capacity in both API and database?”

API validation gives a friendly 400 message. Triggers protect the rule even if someone bypasses the UI and writes directly to MySQL. This is defence in depth and is a Lab 3 requirement.

### “Why use a stored procedure for billing?”

Discount, tax and insert happen inside `sp_generate_bill` with `START TRANSACTION`, `READ COMMITTED`, an exception handler and `ROLLBACK`. The duplicate-bill check is also inside the procedure, so two simultaneous attempts cannot create two bills.

### “Why store `unit_price` in `order_items`?”

It is a price snapshot. An old order and its bill must not change if the menu price is edited later. This is a common real-world accounting rule and demonstrates good normalization/decision-making.

### “Why are bill totals and branch IDs stored if they can be derived?”

`bills.subtotal`, `discount_amt`, `tax_amt` and `total`, plus `order_items.unit_price`, are financial snapshots. Recalculating them later would change old invoices if a price or tax rule changed. `branch_id` on orders and bills is a controlled denormalization for fast branch-filtered reports; the authoritative link is still the reservation/table FK chain. I removed the accidental redundancy (the preference text list), not the deliberate snapshot data.

### “Why use views?”

`v_daily_sales` and `v_popular_dishes` package repeated joins/aggregates into reusable reporting objects. `v_customers` formats normalized preference rows as one string for screens without storing that string. Branch-specific views add chain reporting without changing the original screens.

### “Why use indexes and EXPLAIN?”

Indexes on `(status, res_start, res_end)`, branch/table/time and order/bill columns speed up the exact searches the app performs. `docs/output-traces.md` contains `EXPLAIN` evidence, which is Lab 4 proof rather than a claim.

### “Why port 5001?”

It is the API service port. Vite proxies `/api` to `http://localhost:5001`, so the browser only talks to port 5173 and there are no CORS/URL issues. Backend `.env`, `.env.example`, server fallback, frontend `.env` defaults and docs all use 5001 consistently. The proxy target can be changed with `VITE_API_PROXY_TARGET`.

### “Why is `dist` not in the project?”

`dist` is generated by `npm run build`. It is not source and would go stale. Development uses Vite from `src`; static hosting would run the build command first.

### “Why are tests not in the project?”

The smoke-test harness was optional and not part of runtime. Verification evidence remains in `docs/output-traces.md`, and the app was checked end-to-end manually plus `npm run lint` / `npm run build` during development.

---

## 4. Lab-concept mapping

| Lab | Where to point | Say this |
|---|---|---|
| 1 — Modeling | `sql/01_schema.sql`, `sql/08_branches.sql`, `sql/09_normalization.sql`, `docs/ERD.md` | Eleven tables, lookup + bridge for 1NF preferences, PK/FK, CHECK constraints, unique phone, price snapshot |
| 2 — Querying | route SQL, `sql/10_queries.sql`, `docs/output-traces.md` | Joins, aggregates, subqueries, `EXISTS`, `UNION ALL`, window functions, `CASE` |
| 3 — Transactions / procedural / security | `sql/03`, `sql/07`, `sql/04`, `orders.js`, `customers.js`, `billing.js` | Atomic order/customer writes, stored procedure, triggers, roles, parameterized queries |
| 4 — Optimization / reporting | `sql/05`, `sql/07`, `sql/08`, `sql/09`, `Reports.jsx`, EXPLAIN traces | Named indexes, five views, daily sales and popularity dashboards |

---

## 5. Honest scope limits — say these before the teacher finds them

- The UI has **admin and customer login**, but there is no email verification, password reset or social login. Admin credentials come from environment variables; database roles still demonstrate security at the SQL layer.
- There is **no payment gateway**; billing is internal invoice generation.
- The list auto-refresh is **polling**, not real-time WebSocket delivery.
- The central error handler simplifies unexpected failures to HTTP 400 so MySQL trigger messages reach the UI. A production system would classify errors more precisely.
- Bill snapshots and branch IDs on orders/bills are deliberate denormalizations for accounting history and fast reporting, not accidental duplication.

---

## 6. One-line rapid-fire answers

- **Why React + Vite?** Component-based UI with a fast dev proxy.
- **Why Express?** Thin REST layer; business rules stay in MySQL.
- **Why MySQL?** Constraints, transactions, triggers, views and indexes are the point of the course.
- **Why axios?** One `api.js` instance with `baseURL: '/api'`.
- **Why `BranchContext`?** One selected outlet scopes every page and report.
- **Why use `pending`?** Customer request is not a booking until staff approves it.
- **Why upsert by phone?** Phone is the natural customer identity; avoids duplicates.
- **Why a preference bridge table?** One comma-separated varchar was a 1NF repeating group; atomic rows allow joins and constraints.
- **Why fetch preference options from the API?** The lookup table is one source of truth for both frontend dropdowns.
- **Why decline instead of delete?** Keeps an audit trail of the request.
- **Why validate dates twice?** Friendly UI errors + DB integrity.
- **Why views instead of raw queries in frontend?** Reuse, consistency and lab evidence.
