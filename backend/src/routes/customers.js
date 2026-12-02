import { Router } from 'express';
import { pool } from '../db.js';
import { requireAuth } from '../auth.js';
import {
  allowedPreferences, validateCustomerDetails, findOrCreateCustomer,
} from '../services/customerService.js';

const r = Router();
const adminOnly = requireAuth(['admin']);

// Public: the signup screen needs the allowed preference list.
r.get('/preferences', async (req, res, next) => {
  try { res.json(await allowedPreferences()); }
  catch (e) { next(e); }
});

// Admin directory. Customers are created automatically by signup/booking,
// so this is read-only.
r.get('/', adminOnly, async (req, res, next) => {
  try {
    const [rows] = await pool.query(`
      SELECT v.customer_id, v.full_name, v.phone, v.email, v.preferences, v.created_at,
             (a.account_id IS NOT NULL) AS has_login
      FROM v_customers v
      LEFT JOIN customer_accounts a ON a.customer_id = v.customer_id
      ORDER BY v.customer_id ASC`);
    res.json(rows);
  } catch (e) { next(e); }
});

// Kept for administrative/intake use outside the main UI. New bookings use the
// same findOrCreateCustomer helper, so the directory stays in sync.
r.post('/', adminOnly, async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const clean = Object.fromEntries(
      Object.entries(req.body || {}).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]));
    const detailsError = validateCustomerDetails(clean);
    if (detailsError) return res.status(400).json({ error: detailsError });
    if (!(await allowedPreferences(conn)).includes(clean.preferences)) {
      return res.status(400).json({ error: 'Choose a preference from the allowed list' });
    }

    await conn.beginTransaction();
    const customerId = await findOrCreateCustomer(conn, clean);
    await conn.commit();
    res.status(201).json({ customer_id: customerId });
  } catch (e) {
    await conn.rollback().catch(() => {});
    next(e);
  } finally {
    conn.release();
  }
});

// Order history per customer
r.get('/:id/history', adminOnly, async (req, res, next) => {
  try {
    const [rows] = await pool.query(`
      SELECT o.order_id, o.order_time, b.total FROM orders o
      JOIN reservations r ON r.reservation_id=o.reservation_id
      LEFT JOIN bills b ON b.order_id=o.order_id
      WHERE r.customer_id=? ORDER BY o.order_time DESC`, [req.params.id]);
    res.json(rows);
  } catch (e) { next(e); }
});

export default r;
