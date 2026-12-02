import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { requireAuth } from './auth.js';
import auth, { ensureAuthSchema } from './routes/auth.js';
import customer from './routes/customer.js';
import tables from './routes/tables.js';
import reservations from './routes/reservations.js';
import menu from './routes/menu.js';
import orders from './routes/orders.js';
import billing from './routes/billing.js';
import customers from './routes/customers.js';
import reports from './routes/reports.js';
import branches from './routes/branches.js';

dotenv.config();
const app = express();
app.use(cors());
app.use(express.json());

app.get('/api/health', (req, res) => res.json({ ok: true }));

// Public: login/signup, branch picker, menu browsing and table availability.
app.use('/api/auth', auth);
app.use('/api/branches', branches);
app.use('/api/tables', tables);
app.use('/api/menu', menu);
app.use('/api/customers', customers);

// Customer portal (authenticated customer only).
app.use('/api/customer', requireAuth(['customer']), customer);

// Admin dashboard data and operations.
app.use('/api/reservations', requireAuth(['admin']), reservations);
app.use('/api/orders', requireAuth(['admin']), orders);
app.use('/api/billing', requireAuth(['admin']), billing);
app.use('/api/reports', requireAuth(['admin']), reports);

app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 400).json({ error: err.sqlMessage || err.message });
});

const PORT = Number(process.env.PORT) || 5001;

// Make login work on an existing database even if the SQL migration was not run.
ensureAuthSchema()
  .catch(err => console.error('Auth schema check failed:', err.message))
  .finally(() => {
    app.listen(PORT, () =>
      console.log(`API running on http://localhost:${PORT}`));
  });
