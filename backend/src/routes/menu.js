import { Router } from 'express';
import { pool } from '../db.js';
import { requireAuth } from '../auth.js';
const r = Router();
const adminOnly = requireAuth(['admin']);

const CATEGORIES = ['starter', 'main', 'dessert', 'drink'];

r.get('/', async (req, res, next) => {
  try { const [rows] = await pool.query('SELECT * FROM menu_items WHERE is_available=TRUE ORDER BY category, name'); res.json(rows); }
  catch (e) { next(e); }
});

r.post('/', adminOnly, async (req, res, next) => {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    const { category, price } = req.body;

    if (name.length < 2 || name.length > 100) {
      return res.status(400).json({ error: 'Dish name must be 2–100 characters' });
    }
    if (!CATEGORIES.includes(category)) {
      return res.status(400).json({ error: `Category must be one of: ${CATEGORIES.join(', ')}` });
    }
    if (!Number.isFinite(Number(price)) || Number(price) < 0) {
      return res.status(400).json({ error: 'Price must be a non-negative number' });
    }

    const [result] = await pool.query('INSERT INTO menu_items (name,category,price) VALUES (?,?,?)',
      [name, category, Number(price)]);
    res.status(201).json({ item_id: result.insertId });
  } catch (e) { next(e); }
});

export default r;
