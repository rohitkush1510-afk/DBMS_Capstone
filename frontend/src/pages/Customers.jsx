import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  UsersRound, UserRound, Phone, Mail, Tag, History, X, ReceiptText, Inbox,
  BadgeCheck,
} from 'lucide-react';
import { api } from '../api.js';
import {
  Empty, ErrorBox, formatDateTime, money, PageHeader, useShowMore,
} from '../components/ui.jsx';

export default function Customers() {
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  const [history, setHistory] = useState(null);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setError('');
    api.get('/customers').then(r => setRows(r.data)).catch(() => setError('Could not load customers.'));
  }, []);

  useEffect(() => { load(); }, [load]);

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
      <PageHeader icon={<UsersRound size={23} strokeWidth={2} />}
        title="Customers"
        subtitle="Populated automatically when a customer signs up or books a table." />

      {error && <ErrorBox message={error} onRetry={load} />}

      <div className="card">
        <div className="card-title">
          <h3>Customer directory</h3>
          <input className="search-inline" placeholder="Search name or phone" value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        {shown.length === 0 ? <Empty icon={<Inbox size={28} />} text="No customers found" /> : (
          <>
            <div className="table-wrap">
              <table>
                <thead><tr><th>ID</th><th>Name</th><th>Phone</th><th>Email</th><th>Preferences</th><th>Account</th><th></th></tr></thead>
                <tbody>
                  {shown.map(c => (
                    <tr key={c.customer_id} style={{ cursor: 'pointer' }} onClick={() => showHistory(c)}>
                      <td>#{c.customer_id}</td>
                      <td><UserRound size={14} /> {c.full_name}</td>
                      <td><Phone size={14} /> {c.phone}</td>
                      <td><Mail size={14} /> {c.email || '—'}</td>
                      <td>{c.preferences ? <><Tag size={14} /> {c.preferences}</> : '—'}</td>
                      <td>{c.has_login
                        ? <span className="pill accent"><BadgeCheck size={13} /> Login</span>
                        : <span className="pill">Walk-in</span>}</td>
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
