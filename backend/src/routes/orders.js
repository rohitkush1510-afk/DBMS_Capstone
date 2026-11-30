import { Router } from 'express';
import { pool } from '../db.js';
const r = Router();

const isPositiveInt = v => Number.isInteger(Number(v)) && Number(v) > 0;

r.get('/', async (req, res, next) => {
  try {
    const id = Number(req.query.branch_id);
    const branch = Number.isInteger(id) && id > 0 ? id : null;
    const [rows] = await pool.query(`
      SELECT o.*, r.table_id, t.table_number, t.location, t.capacity, c.full_name,
             br.name AS branch_name
      FROM orders o
      JOIN reservations r ON r.reservation_id = o.reservation_id
      JOIN restaurant_tables t ON t.table_id = r.table_id
      JOIN customers c ON c.customer_id = r.customer_id
      JOIN branches br ON br.branch_id = o.branch_id
      WHERE (? IS NULL OR o.branch_id = ?)
      ORDER BY o.order_time DESC`, [branch, branch]);
    res.json(rows);
  } catch (e) { next(e); }
});

// Move an order through its lifecycle: open -> served -> paid (billing sets paid).
r.patch('/:id/status', async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!['open', 'served', 'void'].includes(status)) {
      return res.status(400).json({ error: 'Status must be open, served or void' });
    }
    if (!isPositiveInt(req.params.id)) return res.status(400).json({ error: 'Invalid order id' });
    await pool.query('UPDATE orders SET status=? WHERE order_id=?', [status, req.params.id]);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// Create an order and its items in ONE transaction (all-or-nothing)
r.post('/', async (req, res, next) => {
  const conn = await pool.getConnection();
  let inTransaction = false;
  try {
    const { reservation_id, items } = req.body; // items: [{item_id, quantity}]

    if (!isPositiveInt(reservation_id)) {
      return res.status(400).json({ error: 'Select a valid reservation' });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'An order needs at least one item' });
    }
    if (items.some(it => !isPositiveInt(it?.item_id) || !isPositiveInt(it?.quantity))) {
      return res.status(400).json({ error: 'Each item needs a valid dish and a positive quantity' });
    }

    const [[reservation]] = await conn.query(
      'SELECT reservation_id, status, branch_id FROM reservations WHERE reservation_id=?', [reservation_id]);
    if (!reservation) {
      return res.status(400).json({ error: 'Reservation not found' });
    }
    if (['cancelled', 'no_show', 'completed'].includes(reservation.status)) {
      return res.status(400).json({ error: 'Cannot order against a closed reservation' });
    }

    await conn.beginTransaction();
    inTransaction = true;
    const [o] = await conn.query(
      'INSERT INTO orders (reservation_id, branch_id) VALUES (?,?)',
      [reservation_id, reservation.branch_id]);
    for (const it of items) {
      const [[m]] = await conn.query('SELECT price FROM menu_items WHERE item_id=?', [it.item_id]);
      if (!m) throw new Error(`Menu item ${it.item_id} not found`);
      await conn.query(
        'INSERT INTO order_items (order_id,item_id,quantity,unit_price) VALUES (?,?,?,?)',
        [o.insertId, it.item_id, it.quantity, m.price]);  // price snapshot
    }
    await conn.commit();
    inTransaction = false;
    res.status(201).json({ order_id: o.insertId });
  } catch (e) {
    if (inTransaction) {
      try { await conn.rollback(); } catch { /* connection already closed */ }
    }
    next(e);
  } finally {
    conn.release();
  }
});

export default r;
