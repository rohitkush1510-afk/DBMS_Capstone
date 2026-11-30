import { Router } from 'express';
import { pool } from '../db.js';
const r = Router();

const STATUSES = ['booked', 'seated', 'cancelled', 'no_show', 'completed'];
const isPositiveInt = v => Number.isInteger(Number(v)) && Number(v) > 0;
const isDateTime = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(v);

r.get('/', async (req, res, next) => {
  try {
    const id = Number(req.query.branch_id);
    const branch = Number.isInteger(id) && id > 0 ? id : null;
    const [rows] = await pool.query(`
      SELECT r.*, c.full_name, t.table_number, t.location, t.capacity,
             br.name AS branch_name
      FROM reservations r
      JOIN customers c ON c.customer_id = r.customer_id
      JOIN restaurant_tables t ON t.table_id = r.table_id
      JOIN branches br ON br.branch_id = r.branch_id
      WHERE (? IS NULL OR r.branch_id = ?)
      ORDER BY r.reservation_id ASC`, [branch, branch]);
    res.json(rows);
  } catch (e) { next(e); }
});

// The trg_no_overlap trigger blocks conflicts; the error reaches the UI via the error handler
r.post('/', async (req, res, next) => {
  try {
    const { customer_id, table_id, res_start, res_end, party_size } = req.body;

    if (!isPositiveInt(customer_id)) return res.status(400).json({ error: 'Select a valid customer' });
    if (!isPositiveInt(table_id)) return res.status(400).json({ error: 'Select a valid table' });
    if (!isPositiveInt(party_size)) return res.status(400).json({ error: 'Party size must be a positive whole number' });
    if (!isDateTime(res_start) || !isDateTime(res_end)) {
      return res.status(400).json({ error: 'Enter valid start and end date-times' });
    }
    const start = res_start.replace(' ', 'T');
    const end = res_end.replace(' ', 'T');
    if (new Date(end) <= new Date(start)) {
      return res.status(400).json({ error: 'End time must be after start time' });
    }

    // Party size must fit the chosen table — enforced here and documented as a DB gap.
    const [[table]] = await pool.query(
      'SELECT capacity, is_active, branch_id FROM restaurant_tables WHERE table_id=?', [table_id]);
    if (!table || !table.is_active) return res.status(400).json({ error: 'Table not found or inactive' });
    if (Number(party_size) > table.capacity) {
      return res.status(400).json({ error: `Party of ${party_size} exceeds this table's capacity of ${table.capacity}` });
    }
    const [[customer]] = await pool.query(
      'SELECT customer_id FROM customers WHERE customer_id=?', [customer_id]);
    if (!customer) return res.status(400).json({ error: 'Customer not found' });

    const [result] = await pool.query(
      `INSERT INTO reservations (customer_id, table_id, branch_id, res_start, res_end, party_size)
       VALUES (?,?,?,?,?,?)`,
      [customer_id, table_id, table.branch_id, start, end, party_size]);
    res.status(201).json({ reservation_id: result.insertId });
  } catch (e) { next(e); }
});

r.patch('/:id/status', async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!STATUSES.includes(status)) {
      return res.status(400).json({ error: `Status must be one of: ${STATUSES.join(', ')}` });
    }
    if (!isPositiveInt(req.params.id)) return res.status(400).json({ error: 'Invalid reservation id' });
    await pool.query('UPDATE reservations SET status=? WHERE reservation_id=?',
      [status, req.params.id]);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

export default r;
