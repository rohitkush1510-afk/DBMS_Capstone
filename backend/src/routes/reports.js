import { Router } from 'express';
import { pool } from '../db.js';
const r = Router();

const branchParam = req => {
  const id = Number(req.query.branch_id);
  return Number.isInteger(id) && id > 0 ? id : null;
};

r.get('/daily-sales', async (req, res, next) => {
  // DATE_FORMAT keeps the calendar date as a string. A raw DATE is converted by the
  // driver into a UTC Date, which can appear as the previous day in the browser.
  try {
    const branch = branchParam(req);
    const source = branch ? 'v_branch_daily_sales' : 'v_daily_sales';
    const [rows] = await pool.query(`
      SELECT DATE_FORMAT(sale_date, '%Y-%m-%d') AS sale_date,
             bills_count, gross, discounts, taxes, net_revenue
      FROM ${source}
      ${branch ? 'WHERE branch_id = ?' : ''}
      ORDER BY sale_date DESC`, branch ? [branch] : []);
    res.json(rows);
  } catch (e) { next(e); }
});

r.get('/popular-dishes', async (req, res, next) => {
  try {
    const branch = branchParam(req);
    const source = branch ? 'v_branch_popular_dishes' : 'v_popular_dishes';
    const [rows] = await pool.query(`
      SELECT * FROM ${source}
      ${branch ? 'WHERE branch_id = ?' : ''}
      ORDER BY times_ordered DESC LIMIT 10`, branch ? [branch] : []);
    res.json(rows);
  } catch (e) { next(e); }
});

r.get('/summary', async (req, res, next) => {
  try {
    const branch = branchParam(req);
    const [[s]] = await pool.query(`
      SELECT (SELECT COUNT(*) FROM reservations
              WHERE status IN ('booked','seated') AND (? IS NULL OR branch_id = ?)) AS active_reservations,
             (SELECT COUNT(*) FROM orders
              WHERE status='open' AND (? IS NULL OR branch_id = ?)) AS open_orders,
             (SELECT IFNULL(SUM(total),0) FROM bills
              WHERE DATE(paid_at)=CURDATE() AND (? IS NULL OR branch_id = ?)) AS today_revenue`,
      [branch, branch, branch, branch, branch, branch]);
    res.json(s);
  } catch (e) { next(e); }
});

export default r;
