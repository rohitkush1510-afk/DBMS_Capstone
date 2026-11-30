import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  UsersRound, UserRound, Phone, Mail, Tag, Save, Search,
  History, X, ReceiptText, Inbox,
} from 'lucide-react';
import { api } from '../api.js';
import {
  Empty, ErrorBox, formatDateTime, money, PageHeader, useShowMore,
} from '../components/ui.jsx';

const blank = { full_name: '', phone: '', email: '', preferences: '' };
const PREFERENCES = ['vegetarian', 'non-vegetarian', 'vegan', 'window seat', 'no peanuts', 'extra spicy', 'quiet corner', 'none'];
const RULES = {
  full_name: v => /^[A-Za-z][A-Za-z .'-]{1,99}$/.test(v) ? '' : 'Use 2–100 letters (spaces, - and apostrophes are fine)',
  phone: v => /^\d{10}$/.test(v) ? '' : 'Enter exactly 10 digits — numbers only',
  email: v => /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(v) ? '' : 'Enter a valid email address',
  preferences: v => PREFERENCES.includes(v) ? '' : 'Choose a preference from the list',
};

export default function Customers() {
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  const [f, setF] = useState(blank);
  const [errors, setErrors] = useState({});
  const [history, setHistory] = useState(null);
  const [search, setSearch] = useState('');
  const [msg, setMsg] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setError('');
    api.get('/customers').then(r => setRows(r.data)).catch(() => setError('Could not load customers.'));
  }, []);
  useEffect(() => { load(); }, [load]);

  const change = (key, value) => {
    setF(prev => ({ ...prev, [key]: value }));
    setErrors(prev => ({ ...prev, [key]: '' }));
  };

  const add = async (e) => {
    e.preventDefault();
    setMsg(null);
    const clean = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim()]));
    const found = {};
    Object.entries(RULES).forEach(([key, rule]) => {
      const problem = rule(clean[key]);
      if (problem) found[key] = problem;
    });
    setErrors(found);
    if (Object.keys(found).length) {
      setMsg({ ok: false, text: 'Please fix the highlighted fields.' });
      return;
    }
    try {
      await api.post('/customers', clean);
      setMsg({ ok: true, text: 'Customer added.' });
      setF(blank); load();
    } catch (err) {
      setMsg({ ok: false, text: err.response?.data?.error || 'Could not add customer' });
    }
  };

  const showHistory = async (c) => {
    try {
      const { data } = await api.get(`/customers/${c.customer_id}/history`);
      setHistory({ customer: c, rows: data });
    } catch { setHistory({ customer: c, rows: [] }); }
  };

  const visible = rows.filter(c =>
    c.full_name.toLowerCase().includes(search.toLowerCase()) || c.phone.includes(search));
  const [shown, more] = useShowMore(visible, 6);
  const [shownHistory, moreHistory] = useShowMore(history?.rows || [], 6);

  return (
    <>
      <PageHeader icon={<UsersRound size={23} strokeWidth={2} />} title="Customers" />

      {error && <ErrorBox message={error} onRetry={load} />}

      <div className="card">
        <div className="card-title"><h3>Add a customer</h3></div>
        <form onSubmit={add}>
          <div className="form-grid">
            <div className="field">
              <label>Full name</label>
              <input placeholder="Asha Rao" value={f.full_name} onChange={e => change('full_name', e.target.value)}
                className={errors.full_name ? 'invalid' : ''} required />
              {errors.full_name && <small className="field-error">{errors.full_name}</small>}
            </div>
            <div className="field">
              <label>Phone</label>
              <input inputMode="numeric" maxLength={10} value={f.phone}
                onChange={e => change('phone', e.target.value.replace(/\D/g, '').slice(0, 10))}
                className={errors.phone ? 'invalid' : ''} required />
              {errors.phone && <small className="field-error">{errors.phone}</small>}
            </div>
            <div className="field">
              <label>Email</label>
              <input type="email" placeholder="name@example.com" value={f.email} onChange={e => change('email', e.target.value)}
                className={errors.email ? 'invalid' : ''} required />
              {errors.email && <small className="field-error">{errors.email}</small>}
            </div>
            <div className="field">
              <label>Preferences</label>
              <select value={f.preferences} onChange={e => change('preferences', e.target.value)}
                className={errors.preferences ? 'invalid' : ''} required>
                <option value="">Choose one…</option>
                {PREFERENCES.map(p => <option key={p} value={p}>{p}</option>)}
              </select>
              {errors.preferences && <small className="field-error">{errors.preferences}</small>}
            </div>
          </div>
          <div style={{ marginTop: 12 }}><button className="btn"><Save size={16} /> Save customer</button></div>
        </form>
        {msg && <div className={`receipt-msg ${msg.ok ? 'ok' : 'bad'}`}>{msg.text}</div>}
      </div>

      <div className="card">
        <div className="card-title">
          <h3>Customer directory</h3>
          <input className="search-inline" placeholder="Search name or phone" value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        {shown.length === 0 ? <Empty icon={<Inbox size={28} />} text="No customers found" /> : (
          <>
            <div className="table-wrap">
              <table>
                <thead><tr><th>ID</th><th>Name</th><th>Phone</th><th>Email</th><th>Preferences</th><th></th></tr></thead>
                <tbody>
                  {shown.map(c => (
                    <tr key={c.customer_id} style={{ cursor: 'pointer' }} onClick={() => showHistory(c)}>
                      <td>#{c.customer_id}</td>
                      <td><UserRound size={14} /> {c.full_name}</td>
                      <td><Phone size={14} /> {c.phone}</td>
                      <td><Mail size={14} /> {c.email || '—'}</td>
                      <td>{c.preferences ? <><Tag size={14} /> {c.preferences}</> : '—'}</td>
                      <td><button className="btn small ghost" onClick={e => { e.stopPropagation(); showHistory(c); }}><History size={14} /> History</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {more}
          </>
        )}
      </div>

      {history && (
        <div className="card">
          <div className="card-title">
            <h3>Order history — {history.customer.full_name}</h3>
            <button className="btn small ghost" onClick={() => setHistory(null)}><X size={14} /> Close</button>
          </div>
          {shownHistory.length === 0 ? <Empty icon={<ReceiptText size={28} />} text="No orders yet" /> : (
            <>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Order</th><th>When</th><th>Total</th><th></th></tr></thead>
                  <tbody>
                    {shownHistory.map(h => (
                      <tr key={h.order_id}>
                        <td>#{h.order_id}</td>
                        <td>{formatDateTime(h.order_time)}</td>
                        <td>{h.total == null ? 'Unbilled' : money(h.total)}</td>
                        <td>{h.total != null && <button className="btn small ghost" onClick={() => navigate(`/billing?order=${h.order_id}`)}><ReceiptText size={14} /> Get bill again</button>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {moreHistory}
            </>
          )}
        </div>
      )}
    </>
  );
}
