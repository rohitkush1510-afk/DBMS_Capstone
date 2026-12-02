import { Router } from 'express';
import { pool } from '../db.js';
const r = Router();

const branchFilter = value => {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
};

// Tables free at a given time (uses the reservation index)
r.get('/available', async (req, res, next) => {
  try {
    const { start, end, party, branch_id } = req.query;
    const validTime = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(v);
    if (!validTime(start) || !validTime(end)) {
      return res.status(400).json({ error: 'Provide valid start and end date-times' });
    }
    if (new Date(end) <= new Date(start)) {
      return res.status(400).json({ error: 'End time must be after start time' });
    }
    if (!Number.isInteger(Number(party)) || Number(party) <= 0) {
      return res.status(400).json({ error: 'Party size must be a positive whole number' });
    }
    const branch = branchFilter(branch_id);
    const [rows] = await pool.query(`
      SELECT t.*, br.name AS branch_name FROM restaurant_tables t
      JOIN branches br ON br.branch_id = t.branch_id
      WHERE t.is_active = TRUE AND t.capacity >= ?
        AND (? IS NULL OR t.branch_id = ?)
        AND t.table_id NOT IN (
          SELECT table_id FROM reservations
          WHERE (? IS NULL OR branch_id = ?)
            AND status IN ('pending','booked','seated')
            AND ? < res_end AND ? > res_start)`,
      [party, branch, branch, branch, branch, start, end]);
    res.json(rows);
  } catch (e) { next(e); }
});

r.get('/', async (req, res, next) => {
  try {
    const branch = branchFilter(req.query.branch_id);
    const [rows] = await pool.query(`
      SELECT t.*, br.name AS branch_name FROM restaurant_tables t
      JOIN branches br ON br.branch_id = t.branch_id
      WHERE (? IS NULL OR t.branch_id = ?)
      ORDER BY t.branch_id, t.table_number`, [branch, branch]);
    res.json(rows);
  } catch (e) { next(e); }
});

export default r;
