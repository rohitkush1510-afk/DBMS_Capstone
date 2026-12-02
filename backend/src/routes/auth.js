import { Router } from 'express';
import { pool } from '../db.js';
import {
  signToken, hashPassword, verifyPassword, checkAdminCredentials,
  requireAuth, ADMIN_USERNAME, ADMIN_NAME,
} from '../auth.js';
import {
  allowedPreferences, setCustomerPreferences, validateCustomerDetails,
} from '../services/customerService.js';

const r = Router();

// One-time bootstrap so the login feature works on an existing database
// without a manual migration. sql/11_customer_login.sql does the same thing.
export async function ensureAuthSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS customer_accounts (
      account_id    INT AUTO_INCREMENT PRIMARY KEY,
      customer_id   INT NOT NULL UNIQUE,
      password_hash VARCHAR(255) NOT NULL,
      created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_accounts_customer FOREIGN KEY (customer_id)
        REFERENCES customers(customer_id) ON DELETE CASCADE
    )`);
}

const customerUser = row => ({
  role: 'customer',
  customerId: row.customer_id,
  name: row.full_name,
  phone: row.phone,
  email: row.email,
  preferences: row.preferences,
});

const tokenFor = user => signToken({
  role: user.role,
  name: user.name,
  customerId: user.customerId,
  phone: user.phone,
});

r.post('/login', async (req, res, next) => {
  try {
    const { role, username, phone, password } = req.body || {};

    if (role === 'admin') {
      if (!checkAdminCredentials(username, password)) {
        return res.status(401).json({ error: 'Invalid admin username or password' });
      }
      const user = { role: 'admin', name: ADMIN_NAME, username: ADMIN_USERNAME };
      return res.json({ token: tokenFor(user), user });
    }

    if (role !== 'customer') {
      return res.status(400).json({ error: 'Choose admin or customer login' });
    }
    if (!/^\d{10}$/.test(phone || '')) {
      return res.status(400).json({ error: 'Enter the 10-digit phone number for your account' });
    }
    if (typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ error: 'Enter your password (at least 6 characters)' });
    }

    const [rows] = await pool.query(`
      SELECT c.customer_id, c.full_name, c.phone, c.email, a.password_hash,
             v.preferences
      FROM customers c
      JOIN customer_accounts a ON a.customer_id = c.customer_id
      JOIN v_customers v ON v.customer_id = c.customer_id
      WHERE c.phone = ?`, [phone]);

    const row = rows[0];
    if (!row || !verifyPassword(password, row.password_hash)) {
      return res.status(401).json({ error: 'Invalid phone number or password' });
    }

    const user = customerUser(row);
    res.json({ token: tokenFor(user), user });
  } catch (e) { next(e); }
});

r.post('/signup', async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const clean = Object.fromEntries(
      Object.entries(req.body || {}).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]));
    const { full_name, phone, email, preferences, password } = clean;

    const detailsError = validateCustomerDetails(clean);
    if (detailsError) return res.status(400).json({ error: detailsError });
    if (typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }
    if (!(await allowedPreferences(conn)).includes(preferences)) {
      return res.status(400).json({ error: 'Choose a preference from the allowed list' });
    }

    await conn.beginTransaction();

    const [existing] = await conn.query(`
      SELECT a.account_id FROM customer_accounts a
      JOIN customers c ON c.customer_id = a.customer_id
      WHERE c.phone = ?`, [phone]);
    if (existing.length) {
      await conn.rollback();
      return res.status(409).json({ error: 'An account already exists for this phone number. Please log in.' });
    }

    const [found] = await conn.query(
      'SELECT customer_id FROM customers WHERE phone=? FOR UPDATE', [phone]);

    let customerId;
    if (found.length) {
      // The person may already be in the directory from a previous booking.
      customerId = found[0].customer_id;
      await conn.query(
        'UPDATE customers SET full_name=?, email=? WHERE customer_id=?',
        [full_name, email, customerId]);
    } else {
      const [created] = await conn.query(
        'INSERT INTO customers (full_name, phone, email) VALUES (?,?,?)',
        [full_name, phone, email]);
      customerId = created.insertId;
    }

    await setCustomerPreferences(conn, customerId, preferences);
    await conn.query(
      'INSERT INTO customer_accounts (customer_id, password_hash) VALUES (?,?)',
      [customerId, hashPassword(password)]);

    await conn.commit();

    const [[row]] = await conn.query(`
      SELECT customer_id, full_name, phone, email, preferences
      FROM v_customers WHERE customer_id=?`, [customerId]);
    const user = customerUser(row);
    res.status(201).json({ token: tokenFor(user), user });
  } catch (e) {
    await conn.rollback().catch(() => {});
    if (e.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'An account already exists for this phone number. Please log in.' });
    }
    next(e);
  } finally {
    conn.release();
  }
});

r.get('/me', requireAuth(), (req, res) => {
  res.json({ user: req.auth });
});

export default r;
