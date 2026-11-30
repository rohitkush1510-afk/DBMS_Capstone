import { Router } from 'express';
import { pool } from '../db.js';
const r = Router();

// All paid bills, so a customer's invoice can be opened again instead of regenerated.
r.get('/bills', async (req, res, next) => {
  try {
    const id = Number(req.query.branch_id);
    const branch = Number.isInteger(id) && id > 0 ? id : null;
    const [rows] = await pool.query(`
      SELECT b.bill_id, b.order_id, b.total, b.paid_at, b.branch_id,
             c.customer_id, c.full_name, t.table_number, br.name AS branch_name
      FROM bills b
      JOIN orders o ON o.order_id = b.order_id
      JOIN reservations r ON r.reservation_id = o.reservation_id
      JOIN customers c ON c.customer_id = r.customer_id
      JOIN restaurant_tables t ON t.table_id = r.table_id
      JOIN branches br ON br.branch_id = b.branch_id
      WHERE (? IS NULL OR b.branch_id = ?)
      ORDER BY b.paid_at DESC`, [branch, branch]);
    res.json(rows);
  } catch (e) { next(e); }
});

// Calls the stored procedure (transactional, atomic)
r.post('/generate', async (req, res, next) => {
  try {
    const { order_id, discount_pct = 0, tax_pct = 5 } = req.body;
    const validId = Number.isInteger(Number(order_id)) && Number(order_id) > 0;
    const validDiscount = Number.isFinite(Number(discount_pct)) && Number(discount_pct) >= 0 && Number(discount_pct) <= 100;
    const validTax = Number.isFinite(Number(tax_pct)) && Number(tax_pct) >= 0 && Number(tax_pct) <= 100;
    if (!validId) return res.status(400).json({ error: 'Select a valid order' });
    if (!validDiscount) return res.status(400).json({ error: 'Discount must be between 0 and 100 percent' });
    if (!validTax) return res.status(400).json({ error: 'Tax must be between 0 and 100 percent' });

    const [[existing]] = await pool.query('SELECT bill_id FROM bills WHERE order_id=?', [order_id]);
    if (existing) {
      return res.status(409).json({ error: `Bill #${existing.bill_id} already exists — open it again from "Past bills".` });
    }
    await pool.query('CALL sp_generate_bill(?,?,?)', [order_id, discount_pct, tax_pct]);
    const [[bill]] = await pool.query('SELECT * FROM bills WHERE order_id=?', [order_id]);
    res.status(201).json(bill);
  } catch (e) { next(e); }
});

// Invoice = bill + line items + customer
r.get('/invoice/:orderId', async (req, res, next) => {
  try {
    const [[bill]] = await pool.query(`
      SELECT b.*, c.full_name, c.phone, t.table_number, br.name AS branch_name
      FROM bills b
      JOIN orders o ON o.order_id = b.order_id
      JOIN reservations r ON r.reservation_id = o.reservation_id
      JOIN customers c ON c.customer_id = r.customer_id
      JOIN restaurant_tables t ON t.table_id = r.table_id
      JOIN branches br ON br.branch_id = b.branch_id
      WHERE b.order_id = ?`, [req.params.orderId]);
    if (!bill) return res.status(404).json({ error: 'No bill for this order yet — generate one first.' });
    const [lines] = await pool.query(`
      SELECT m.name, oi.quantity, oi.unit_price,
             oi.quantity*oi.unit_price AS line_total
      FROM order_items oi JOIN menu_items m ON m.item_id=oi.item_id
      WHERE oi.order_id=?`, [req.params.orderId]);
    res.json({ ...bill, lines });
  } catch (e) { next(e); }
});

export default r;