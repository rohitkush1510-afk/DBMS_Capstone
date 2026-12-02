# Short report — real-world use cases

## Context

Amber Cutlery is a restaurant chain with three outlets (Central, Riverside and Airport), five to ten dining tables per outlet (indoor, outdoor and bar), a shared nine-dish menu, and a web dashboard used by staff, with a separate customer portal for self-service booking. Before this system, bookings were written in a notebook and bills were calculated by hand. The application replaces that with one database-backed workflow.

## Primary users and workflows

**Host / receptionist.** Searches free tables for a time window and party size, creates a reservation, and records customer preferences such as `window seat` or `no peanuts`. If two staff members try to book the same table for overlapping times, the database trigger rejects the second booking with a clear message — no manual cross-checking of the diary. Customer self-service requests arrive as `pending` and are approved or declined by staff.

**Waiter.** Marks a reservation as `seated`, creates an order from the menu, and moves it from `open` to `served`. Menu prices are copied into `order_items.unit_price` at order time, so a later price change never rewrites a customer's bill. Item selection and order creation happen in one transaction: if any dish is missing, nothing is partially saved.

**Cashier / manager.** Generates a bill with a discount and tax. The stored procedure recalculates the subtotal from the order lines, protects against duplicate bills, marks the order paid, and writes an audit entry. The invoice can be reopened and printed again if the customer loses a copy.

**Manager (reporting).** Uses the Reports page to see today's revenue, bills count, discount and tax totals, plus a ranking of popular dishes. The top-bar outlet filter (or a `?branch=2` link) narrows every report to one location, so the manager can compare Central with Riverside without exporting anything. That ranking drives purchasing decisions — for example, `Cold Coffee` sold 14 times in the captured sample and is clearly a high-volume item — while daily sales show whether discounting is eroding margin.

**Returning customer.** Staff can pull up contact details, stored preferences and past orders from the Customers page, which supports personalized service without a separate CRM.

## Why the DBMS concepts matter here

| Concept | Real-world value |
|---|---|
| PK/FK constraints | Prevents orphan orders and duplicate bills even if two applications write to the database. |
| CHECK constraints | Blocks invalid phone numbers, negative prices, zero quantities, and end times before start times at the data layer. |
| Triggers | Reservation conflicts are impossible to introduce through *any* client — not just this UI. |
| Stored procedure | Billing math is defined once, executed atomically, and audited consistently. |
| Transactions | An order and all its line items succeed or fail together; payment never half-completes. |
| Roles / least privilege | A waiter can edit reservations and orders but cannot touch bills or drop tables; the manager role keeps full control. |
| Views | Complex daily-sales and popularity queries are exposed as simple, stable report interfaces. |
| Indexes + `EXPLAIN` | Free-table searches and report aggregations stay fast as reservation and order history grows. |
| Branch keys | Table `T1` in two outlets is two physical tables: bookings and bills cannot leak across branches, and reports can be compared by outlet. |

## Scope and next steps

The delivered system covers a three-outlet chain with a shared menu and a working admin/customer login. Other worthwhile additions are password reset/email verification, date-range report filters, CSV export, and deployment hardening around environment-managed credentials. Preference tags are already fully normalized with a lookup table, a bridge table and a display view. These choices do not change the core workflows described above.
