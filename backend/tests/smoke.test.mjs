import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';

const PORT = 5055;
const BASE = `http://localhost:${PORT}/api`;
let server;

const request = async (method, path, body) => {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data;
  try { data = await res.json(); } catch { data = null; }
  return { status: res.status, data };
};

before(async () => {
  server = spawn(process.execPath, ['src/server.js'], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: String(PORT) },
    stdio: 'ignore',
  });
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(BASE + '/health');
      if (res.ok) return;
    } catch { /* not up yet */ }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error('API did not start on test port');
});

after(() => server?.kill());

test('health check is live', async () => {
  const { status, data } = await request('GET', '/health');
  assert.equal(status, 200);
  assert.equal(data.ok, true);
});

test('core list endpoints respond', async () => {
  for (const path of ['/tables', '/reservations', '/orders', '/menu',
    '/customers', '/billing/bills', '/branches',
    '/reports/summary', '/reports/daily-sales', '/reports/popular-dishes']) {
    const { status } = await request('GET', path);
    assert.equal(status, 200, `${path} should return 200`);
  }
});

test('branch filters return only that outlet', async () => {
  const { status, data } = await request('GET', '/tables?branch_id=2');
  assert.equal(status, 200);
  assert.ok(data.length > 0);
  assert.ok(data.every(t => t.branch_id === 2));
});

test('customer phone validation rejects wrong lengths', async () => {
  for (const phone of ['12345', '12345678901']) {
    const { status } = await request('POST', '/customers', {
      full_name: 'Test User', phone, email: 'test@mail.com', preferences: 'none',
    });
    assert.equal(status, 400);
  }
});

test('menu category and order items are validated', async () => {
  const menu = await request('POST', '/menu', { name: 'X', category: 'soup', price: 10 });
  assert.equal(menu.status, 400);

  const order = await request('POST', '/orders', { reservation_id: 1, items: [] });
  assert.equal(order.status, 400);
});

test('bill tax range is validated', async () => {
  const { status } = await request('POST', '/billing/generate',
    { order_id: 1, discount_pct: 0, tax_pct: 200 });
  assert.equal(status, 400);
});

test('missing invoice returns 404', async () => {
  const { status } = await request('GET', '/billing/invoice/999999');
  assert.equal(status, 404);
});
