import { Router } from 'express';
import { pool } from '../db.js';
import {
  allowedPreferences, validateCustomerDetails, findOrCreateCustomer,
} from '../services/customerService.js';
import {
  findTableForSlot, validateSlot, slotRange, branchId, cleanText,
  isPositiveInt, STATUSES,
} from '../services/reservationService.js';

const r = Router();

// Admin list: customer contact details are included so requests can be reviewed
// without opening the Customers page.
r.get('/', async (req, res, next) => {
  try {
    const branch = branchId(req.query.branch_id);
    const [rows] = await pool.query(`
      SELECT r.*, c.full_name, c.phone, c.email, c.preferences,
             t.table_number, t.location, t.capacity,
             br.name AS branch_name
      FROM reservations r
      JOIN v_customers c ON c.customer_id = r.customer_id
      JOIN restaurant_tables t ON t.table_id = r.table_id
      JOIN branches br ON br.branch_id = r.branch_id
      WHERE (? IS NULL OR r.branch_id = ?)
      ORDER BY FIELD(r.status, 'pending', 'booked', 'seated', 'completed', 'cancelled', 'no_show'),
               r.reservation_id ASC`, [branch, branch]);
    res.json(rows);
  } catch (e) { next(e); }
});

// Admin direct booking. The admin enters the guest's details inline; the
// backend finds or creates the customer in the directory, then books the table.
r.post('/', async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const clean = Object.fromEntries(
      Object.entries(req.body || {}).map(([k, v]) => [k, cleanText(v)]));
    const { full_name, phone, email, preferences, res_start, res_end, party_size } = clean;

    const detailsError = validateCustomerDetails(clean);
    if (detailsError) return res.status(400).json({ error: detailsError });
    if (!(await allowedPreferences(conn)).includes(preferences)) {
      return res.status(400).json({ error: 'Choose a preference from the allowed list' });
    }

    const slotError = validateSlot(res_start, res_end, party_size);
    if (slotError) return res.status(400).json({ error: slotError });

    if (clean.table_id && !isPositiveInt(clean.table_id)) {
      return res.status(400).json({ error: 'Select a valid table' });
    }

    const party = Number(party_size);
    const branch = branchId(clean.branch_id);
    const { start, end } = slotRange(res_start, res_end);

    await conn.beginTransaction();

    const customerId = await findOrCreateCustomer(conn, clean);
    const table = await findTableForSlot(conn, {
      party, branch, start, end,
      tableId: clean.table_id ? Number(clean.table_id) : null,
    });

    if (!table) {
      await conn.rollback();
      return res.status(409).json({ error: 'No suitable table is free for that time. Try another slot.' });
    }

    const [result] = await conn.query(
      `INSERT INTO reservations
         (customer_id, table_id, branch_id, res_start, res_end, party_size, status)
       VALUES (?,?,?,?,?,?,'booked')`,
      [customerId, table.table_id, table.branch_id, start, end, party]);

    await conn.commit();
    res.status(201).json({
      reservation_id: result.insertId,
      customer_id: customerId,
      table_id: table.table_id,
      table_number: table.table_number,
      branch_id: table.branch_id,
    });
  } catch (e) {
    await conn.rollback().catch(() => {});
    next(e);
  } finally {
    conn.release();
  }
});

// Admin approve (booked) / decline (cancelled) and the status lifecycle.
r.patch('/:id/status', async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!STATUSES.includes(status)) {
      return res.status(400).json({ error: `Status must be one of: ${STATUSES.join(', ')}` });
    }
    if (!isPositiveInt(req.params.id)) return res.status(400).json({ error: 'Invalid reservation id' });

    const [[row]] = await pool.query(
      'SELECT reservation_id FROM reservations WHERE reservation_id=?', [req.params.id]);
    if (!row) return res.status(404).json({ error: 'Reservation not found' });

    await pool.query('UPDATE reservations SET status=? WHERE reservation_id=?',
      [status, req.params.id]);
    res.json({ ok: true, status });
  } catch (e) { next(e); }
});

export default r;
