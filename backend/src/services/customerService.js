import { pool } from '../db.js';

export async function allowedPreferences(conn = pool) {
  const [rows] = await conn.query('SELECT name FROM preference_tags ORDER BY preference_id');
  return rows.map(row => row.name);
}

export async function setCustomerPreferences(conn, customerId, preference) {
  await conn.query('DELETE FROM customer_preferences WHERE customer_id=?', [customerId]);
  if (!preference || preference === 'none') return;

  const [[tag]] = await conn.query(
    'SELECT preference_id FROM preference_tags WHERE name=?', [preference]);
  if (!tag) {
    const error = new Error('Unknown preference');
    error.status = 400;
    throw error;
  }
  await conn.query(
    'INSERT INTO customer_preferences (customer_id, preference_id) VALUES (?,?)',
    [customerId, tag.preference_id]);
}

export const validName = v => /^[A-Za-z][A-Za-z .'-]{1,99}$/.test(v || '');
export const validPhone = v => /^\d{10}$/.test(v || '');
export const validEmail = v => /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(v || '');

export function validateCustomerDetails({ full_name, phone, email }) {
  if (!validName(full_name)) {
    return 'Name must be 2–100 letters (spaces, - and apostrophes allowed)';
  }
  if (!validPhone(phone)) return 'Phone must contain exactly 10 digits';
  if (!validEmail(email)) return 'Enter a valid email address';
  return null;
}

export async function findOrCreateCustomer(conn, { full_name, phone, email, preferences }) {
  const [found] = await conn.query(
    'SELECT customer_id FROM customers WHERE phone=? FOR UPDATE', [phone]);

  let customerId;
  if (found.length) {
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
  return customerId;
}
