import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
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
app.use('/api/tables', tables);
app.use('/api/reservations', reservations);
app.use('/api/menu', menu);
app.use('/api/orders', orders);
app.use('/api/billing', billing);
app.use('/api/customers', customers);
app.use('/api/reports', reports);
app.use('/api/branches', branches);


app.use((err, req, res, next) => {
  console.error(err);
  res.status(400).json({ error: err.sqlMessage || err.message });
});

app.listen(process.env.PORT, () =>
  console.log(`API running on http://localhost:${process.env.PORT}`));