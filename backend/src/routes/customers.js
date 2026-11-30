import { Router } from 'express';
import { pool } from '../db.js';
const r = Router();

r.get('/', async (req, res, next) => {
  try { const [rows] = await pool.query('SELECT * FROM customers ORDER BY customer_id ASC'); res.json(rows); }
  catch (e) { next(e); }
});

const ALLOWED_PREFERENCES = [
  'vegetarian', 'non-vegetarian', 'vegan', 'window seat',
  'no peanuts', 'extra spicy', 'quiet corner', 'none',
];

r.post('/', async (req, res, next) => {
  try {
    const clean = Object.fromEntries(
      Object.entries(req.body || {}).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]));
    const { full_name, phone, email, preferences } = clean;

    if (!/^[A-Za-z][A-Za-z .'-]{1,99}$/.test(full_name || '')) {
      return res.status(400).json({ error: 'Name must be 2–100 letters (spaces, - and apostrophes allowed)' });
    }
    if (!/^\d{10}$/.test(phone || '')) {
      return res.status(400).json({ error: 'Phone must contain exactly 10 digits' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(email || '')) {
      return res.status(400).json({ error: 'Enter a valid email address' });
    }
    if (!ALLOWED_PREFERENCES.includes(preferences)) {
      return res.status(400).json({ error: 'Choose a preference from the allowed list' });
    }

    const [r2] = await pool.query(
      'INSERT INTO customers (full_name,phone,email,preferences) VALUES (?,?,?,?)',
      [full_name, phone, email, preferences]);
    res.status(201).json({ customer_id: r2.insertId });
  } catch (e) { next(e); }
});

// Order history per customer
r.get('/:id/history', async (req, res, next) => {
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