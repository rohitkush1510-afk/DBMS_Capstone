import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ReceiptText, FileText, History, Printer, UtensilsCrossed,
  BadgeCheck, Inbox,
} from 'lucide-react';
import { api } from '../api.js';
import { useBranch } from '../BranchContext.jsx';
import { Empty, formatDateTime, money, PageHeader, useShowMore } from '../components/ui.jsx';

export default function Billing() {
  const [params, setParams] = useSearchParams();
  const [orderId, setOrderId] = useState(params.get('order') || '');
  const [orders, setOrders] = useState([]);
  const [bills, setBills] = useState([]);
  const [billCustomer, setBillCustomer] = useState('');
  const [discount, setDiscount] = useState(0);
  const [tax, setTax] = useState(5);
  const [invoice, setInvoice] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const { branchId } = useBranch();

  const load = useCallback(() => {
    const params = { params: { branch_id: branchId || undefined } };
    Promise.all([api.get('/orders', params), api.get('/billing/bills', params)])
      .then(([o, b]) => { setOrders(o.data); setBills(b.data); })
      .catch(() => setMsg({ ok: false, text: 'Could not load orders and bills.' }));
  }, [branchId]);

  useEffect(() => { load(); }, [load]);

  const openInvoice = async (id, note) => {
    setBusy(true); setMsg(null);
    try {
      const { data } = await api.get(`/billing/invoice/${id}`);
      setInvoice(data);
      if (note) setMsg({ ok: true, text: note });
    } catch (e) {
      setInvoice(null);
      setMsg({ ok: false, text: e.response?.data?.error || 'No bill found for this order' });
    } finally { setBusy(false); }
  };

  // A link such as /billing?order=3 re-opens an existing bill instead of making a new one.
  useEffect(() => {
    const id = params.get('order');
    if (!id) return;
    setOrderId(id);
    openInvoice(id, 'Existing invoice opened — you can print it again any time.');
  }, [params]);

  const generate = async () => {
    setBusy(true); setMsg(null); setInvoice(null);
    try {
      await api.post('/billing/generate', {
        order_id: Number(orderId),
        discount_pct: Number(discount),
        tax_pct: Number(tax),
      });
      const { data } = await api.get(`/billing/invoice/${orderId}`);
      setInvoice(data);
      setMsg({ ok: true, text: 'Bill generated and marked as paid.' });
      setParams({});
      load();
    } catch (e) {
      setMsg({ ok: false, text: e.response?.data?.error || 'Could not generate bill' });
    } finally { setBusy(false); }
  };

  const customers = [...new Map(bills.map(b => [b.customer_id, b.full_name])).entries()];
  const visibleBills = billCustomer ? bills.filter(b => String(b.customer_id) === billCustomer) : bills;
  const [shownBills, moreBills] = useShowMore(visibleBills, 6);

  return (
    <>
      <PageHeader icon={<ReceiptText size={23} strokeWidth={2} />} title="Billing" />

      <div className="card no-print">
        <div className="card-title"><h3>Generate a new bill</h3></div>
        <div className="form-grid">
          <div className="field">
            <label>Order</label>
            <select value={orderId} onChange={e => setOrderId(e.target.value)}>
              <option value="">Choose an order…</option>
              {orders.map(o => <option key={o.order_id} value={o.order_id}>#{o.order_id} · {o.full_name} · {o.status}</option>)}
            </select>
          </div>
          <div className="field"><label>Discount %</label><input type="number" min="0" max="100" value={discount} onChange={e => setDiscount(e.target.value)} /></div>
          <div className="field"><label>Tax %</label><input type="number" min="0" value={tax} onChange={e => setTax(e.target.value)} /></div>
        </div>
        <div style={{ marginTop: 14 }}>
          <button className="btn" disabled={!orderId || busy} onClick={generate}>
            <FileText size={16} /> {busy ? 'Working…' : 'Generate invoice'}
          </button>
        </div>
        {msg && <div className={`receipt-msg ${msg.ok ? 'ok' : 'bad'}`}>{msg.text}</div>}
      </div>

      <div className="card no-print">
        <div className="card-title">
          <h3>Past bills</h3>
          <select value={billCustomer} onChange={e => setBillCustomer(e.target.value)}>
            <option value="">All customers</option>
            {customers.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </div>
        {shownBills.length === 0 ? <Empty icon={<Inbox size={28} />} text="No bills yet" /> : (
          <>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Bill</th><th>Order</th><th>Customer</th><th>Table</th><th>Total</th><th>Paid</th><th></th></tr></thead>
                <tbody>
                  {shownBills.map(b => (
                    <tr key={b.bill_id}>
                      <td>#{b.bill_id}</td><td>#{b.order_id}</td>
                      <td>{b.full_name}</td><td>{b.table_number}</td>
                      <td><b>{money(b.total)}</b></td>
                      <td>{formatDateTime(b.paid_at)}</td>
                      <td><button className="btn small ghost" onClick={() => { setOrderId(String(b.order_id)); openInvoice(b.order_id, `Bill #${b.bill_id} re-opened for ${b.full_name}.`); }}>
                        <History size={14} /> Open bill
                      </button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {moreBills}
          </>
        )}
      </div>

      {invoice && (
        <div className="invoice">
          <div className="invoice-head">
            <div>
              <h3><UtensilsCrossed size={19} /> ✦ Amber Cutlery Invoice ✦</h3>
              <p><b>#{invoice.bill_id}</b> · Order #{invoice.order_id}</p>
              <p>{invoice.full_name} · Table {invoice.table_number} · {invoice.phone}</p>
              <small>Paid: {formatDateTime(invoice.paid_at)}</small>
            </div>
            <div className="invoice-mark">
              <BadgeCheck size={34} strokeWidth={1.7} />
              <span className="pill accent">Paid</span>
            </div>
          </div>
          <div className="table-wrap" style={{ marginBottom: 16 }}>
            <table>
              <thead><tr><th>Item</th><th>Qty</th><th>Unit price</th><th>Line total</th></tr></thead>
              <tbody>
                {(invoice.lines || []).map((l, i) => (
                  <tr key={i}><td>{l.name}</td><td>{l.quantity}</td><td>{money(l.unit_price)}</td><td>{money(l.line_total)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="totals">
            <div><span>Subtotal</span><span>{money(invoice.subtotal)}</span></div>
            <div><span>Discount ({invoice.discount_pct}%)</span><span>− {money(invoice.discount_amt)}</span></div>
            <div><span>Tax ({invoice.tax_pct}%)</span><span>{money(invoice.tax_amt)}</span></div>
            <div className="grand"><span>Grand total</span><span>{money(invoice.total)}</span></div>
          </div>
          <p style={{ marginTop: 18, textAlign: 'center' }}>Thank you for dining with us!</p>
          <div className="no-print" style={{ textAlign: 'center', marginTop: 14 }}>
            <button className="btn ghost" onClick={() => window.print()}><Printer size={16} /> Print invoice</button>
          </div>
        </div>
      )}
    </>
  );
}
