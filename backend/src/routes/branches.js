import { Router } from 'express';
import { pool } from '../db.js';
const r = Router();

r.get('/', async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      'SELECT branch_id, name, city, address FROM branches WHERE is_active=TRUE ORDER BY branch_id');
    res.json(rows);
  } catch (e) { next(e); }
});

export default r;
