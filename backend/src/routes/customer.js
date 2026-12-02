import { Router } from 'express';
import { pool } from '../db.js';
import {
  allowedPreferences, setCustomerPreferences,
} from '../services/customerService.js';
import {
  findTableForSlot, validateSlot, slotRange, branchId, cleanText, isPositiveInt,
} from '../services/reservationService.js';

const r = Router();

r.get('/profile', async (req, res, next) => {
  try {
    const [rows] = await pool.query(`
      SELECT customer_id, full_name, phone, email, preferences, created_at
      FROM v_customers WHERE customer_id=?`, [req.auth.customerId]);
    if (!rows.length) return res.status(404).json({ error: 'Customer account not found' });
    res.json(rows[0]);
  } catch (e) { next(e); }
});

r.get('/reservations', async (req, res, next) => {
  try {
    const [rows] = await pool.query(`
      SELECT r.*, t.table_number, t.location, t.capacity, br.name AS branch_name
      FROM reservations r
      JOIN restaurant_tables t ON t.table_id = r.table_id
      JOIN branches br ON br.branch_id = r.branch_id
      WHERE r.customer_id = ?
      ORDER BY r.res_start DESC, r.reservation_id DESC`, [req.auth.customerId]);
    res.json(rows);
  } catch (e) { next(e); }
});

// Logged-in customers book for themselves; the customer row already exists.
r.post('/bookings', async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const clean = Object.fromEntries(
      Object.entries(req.body || {}).map(([k, v]) => [k, cleanText(v)]));
    const { res_start, res_end, party_size, branch_id, table_id, preferences } = clean;

    const slotError = validateSlot(res_start, res_end, party_size);
    if (slotError) return res.status(400).json({ error: slotError });

    const branch = branchId(branch_id);
    const party = Number(party_size);
    const { start, end } = slotRange(res_start, res_end);

    await conn.beginTransaction();

    const [[customer]] = await conn.query(
      'SELECT customer_id FROM customers WHERE customer_id=?', [req.auth.customerId]);
    if (!customer) {
      await conn.rollback();
      return res.status(404).json({ error: 'Customer account not found' });
    }

    if (preferences) {
      if (!(await allowedPreferences(conn)).includes(preferences)) {
        await conn.rollback();
        return res.status(400).json({ error: 'Choose a preference from the allowed list' });
      }
      await setCustomerPreferences(conn, customer.customer_id, preferences);
    }

    const table = await findTableForSlot(conn, {
      party, branch, start, end,
      tableId: table_id ? Number(table_id) : null,
    });
    if (!table) {
      await conn.rollback();
      return res.status(409).json({ error: 'No suitable table is free for that time. Try another slot.' });
    }

    const [result] = await conn.query(
      `INSERT INTO reservations
         (customer_id, table_id, branch_id, res_start, res_end, party_size, status)
       VALUES (?,?,?,?,?,?,'pending')`,
      [customer.customer_id, table.table_id, table.branch_id, start, end, party]);

    await conn.commit();
    res.status(201).json({
      reservation_id: result.insertId,
      table_id: table.table_id,
      table_number: table.table_number,
      branch_id: table.branch_id,
      status: 'pending',
    });
  } catch (e) {
    await conn.rollback().catch(() => {});
    next(e);
  } finally {
    conn.release();
  }
});

r.patch('/reservations/:id/cancel', async (req, res, next) => {
  try {
    if (!isPositiveInt(req.params.id)) {
      return res.status(400).json({ error: 'Invalid reservation id' });
    }
    const [result] = await pool.query(`
      UPDATE reservations SET status='cancelled'
      WHERE reservation_id=? AND customer_id=? AND status IN ('pending','booked')`,
      [req.params.id, req.auth.customerId]);
    if (!result.affectedRows) {
      return res.status(409).json({ error: 'This reservation can no longer be cancelled' });
    }
    res.json({ ok: true, status: 'cancelled' });
  } catch (e) { next(e); }
});

export default r;
