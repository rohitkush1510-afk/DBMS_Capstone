import { useCallback, useEffect, useState } from 'react';
import {
  CalendarDays, CalendarPlus, UsersRound, Armchair, Ban,
  CircleCheck, House, TreePine, Wine, Inbox,
} from 'lucide-react';
import { api } from '../api.js';
import { useBranch } from '../BranchContext.jsx';
import {
  Empty, ErrorBox, formatDateTime, PageHeader, StatusPill, tableLabel, useShowMore,
} from '../components/ui.jsx';

const sqlTime = v => (v && v.length === 16 ? `${v}:00` : v);
const locationIcon = { indoor: House, outdoor: TreePine, bar: Wine };

export default function Reservations() {
  const [rows, setRows] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [tables, setTables] = useState([]);
  const [available, setAvailable] = useState([]);
  const [filter, setFilter] = useState('all');
  const [form, setForm] = useState({ customer_id: '', table_id: '', res_start: '', res_end: '', party_size: 2 });
  const [msg, setMsg] = useState(null);
  const [error, setError] = useState('');
  const { branchId } = useBranch();

  const load = useCallback(() => {
    setError('');
    const params = { params: { branch_id: branchId || undefined } };
    Promise.all([api.get('/reservations', params), api.get('/customers'), api.get('/tables', params)])
      .then(([r, c, t]) => {
        setRows([...r.data].sort((a, b) => a.reservation_id - b.reservation_id));
        setCustomers([...c.data].sort((a, b) => a.customer_id - b.customer_id));
        setTables(t.data);
      })
      .catch(() => setError('Could not load reservations. Check the backend connection.'));
  }, [branchId]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!form.res_start || !form.res_end || !form.party_size) return;
    api.get('/tables/available', {
      params: {
        start: sqlTime(form.res_start), end: sqlTime(form.res_end),
        party: form.party_size, branch_id: branchId || undefined,
      },
    }).then(r => setAvailable(r.data)).catch(() => setAvailable([]));
  }, [form.res_start, form.res_end, form.party_size, branchId]);

  const change = (key, value) => setForm(f => ({ ...f, [key]: value }));

  const submit = async (e) => {
    e.preventDefault();
    setMsg(null);
    try {
      await api.post('/reservations', {
        ...form,
        customer_id: Number(form.customer_id),
        table_id: Number(form.table_id),
        res_start: sqlTime(form.res_start),
        res_end: sqlTime(form.res_end),
        party_size: Number(form.party_size),
      });
      setMsg({ ok: true, text: 'Table booked successfully.' });
      setForm({ customer_id: '', table_id: '', res_start: '', res_end: '', party_size: 2 });
      load();
    } catch (err) {
      setMsg({ ok: false, text: err.response?.data?.error || 'Could not book the table' });
    }
  };

  const updateStatus = async (id, status) => {
    try {
      await api.patch(`/reservations/${id}/status`, { status });
      setMsg({ ok: true, text: `Reservation #${id} marked ${status}.` });
      load();
    } catch (err) {
      setMsg({ ok: false, text: err.response?.data?.error || 'Update failed' });
    }
  };

  const visible = filter === 'all' ? rows : rows.filter(r => r.status === filter);
  const [shown, more] = useShowMore(visible, 6);

  return (
    <>
      <PageHeader icon={<CalendarDays size={23} strokeWidth={2} />} title="Reservations" />

      {error && <ErrorBox message={error} onRetry={load} />}

      <div className="card">
        <div className="card-title"><h3>Table map</h3><small>{tables.length} tables</small></div>
        <div className="table-map">
          {tables.map(t => {
            const Icon = locationIcon[t.location] || Armchair;
            return (
              <button type="button" key={t.table_id}
                className={`table-tile loc-${t.location} ${Number(form.table_id) === t.table_id ? 'selected' : ''}`}
                onClick={() => change('table_id', t.table_id)}>
                <span className="table-num">{t.table_number}</span>
                <span className="table-meta"><Icon size={14} /> {t.branch_name?.replace('Amber Cutlery - ', '') || 'Central'} · {t.location} · {t.capacity} seats</span>
                <span className="table-status">{t.is_active ? 'Ready' : 'Inactive'}</span>
              </button>
            );
          })}
        </div>
        <div className="legend table-legend">
          <House size={14} /> indoor &nbsp;·&nbsp; <TreePine size={14} /> outdoor &nbsp;·&nbsp; <Wine size={14} /> bar
          &nbsp;— border style tells them apart.
        </div>
      </div>

      <div className="card">
        <div className="card-title"><h3>New reservation</h3></div>
        <form onSubmit={submit}>
          <div className="form-grid">
            <select value={form.customer_id} onChange={e => change('customer_id', e.target.value)} required>
              <option value="">Choose customer</option>
              {customers.map(c => <option key={c.customer_id} value={c.customer_id}>#{c.customer_id} · {c.full_name}</option>)}
            </select>
            <select value={form.table_id} onChange={e => change('table_id', e.target.value)} required>
              <option value="">Choose table</option>
              {tables.map(t => <option key={t.table_id} value={t.table_id}>{tableLabel(t)} · {t.branch_name}</option>)}
            </select>
            <input type="datetime-local" value={form.res_start} onChange={e => change('res_start', e.target.value)} required />
            <input type="datetime-local" value={form.res_end} onChange={e => change('res_end', e.target.value)} required />
            <input type="number" min="1" placeholder="Guests" value={form.party_size} onChange={e => change('party_size', e.target.value)} required />
          </div>
          {available.length > 0 && (
            <div className="form-row" style={{ marginTop: 12 }}>
              <small>Free at this time:</small>
              <div className="available-list">
                {available.map(t => (
                  <button type="button" key={t.table_id}
                    className={`chip ${Number(form.table_id) === t.table_id ? 'active' : ''}`}
                    onClick={() => change('table_id', t.table_id)}>
                    <Armchair size={13} /> {tableLabel(t)}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div style={{ marginTop: 14 }}><button className="btn"><CalendarPlus size={16} /> Book table</button></div>
        </form>
        {msg && <div className={`receipt-msg ${msg.ok ? 'ok' : 'bad'}`}>{msg.text}</div>}
      </div>

      <div className="card">
        <div className="card-title">
          <h3>All reservations</h3>
          <select value={filter} onChange={e => setFilter(e.target.value)}>
            <option value="all">All statuses</option>
            <option value="booked">Booked</option>
            <option value="seated">Seated</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
        {shown.length === 0 ? <Empty icon={<Inbox size={28} />} text="No reservations found" /> : (
          <>
            <div className="table-wrap">
              <table>
                <thead><tr><th>ID</th><th>Guest</th><th>Table</th><th>From</th><th>To</th><th>Party</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {shown.map(r => (
                    <tr key={r.reservation_id}>
                      <td>#{r.reservation_id}</td>
                      <td><UsersRound size={14} /> {r.full_name}</td>
                      <td>{tableLabel(r)}</td>
                      <td>{formatDateTime(r.res_start)}</td>
                      <td>{formatDateTime(r.res_end)}</td>
                      <td>{r.party_size}</td>
                      <td><StatusPill status={r.status} /></td>
                      <td>
                        {r.status === 'booked' && <>
                          <button className="btn small" onClick={() => updateStatus(r.reservation_id, 'seated')}><Armchair size={14} /> Seat</button>{' '}
                          <button className="btn small danger" onClick={() => updateStatus(r.reservation_id, 'cancelled')}><Ban size={14} /> Cancel</button>
                        </>}
                        {r.status === 'seated' && <button className="btn small" onClick={() => updateStatus(r.reservation_id, 'completed')}><CircleCheck size={14} /> Complete</button>}
                        {!['booked', 'seated'].includes(r.status) && <small>—</small>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {more}
          </>
        )}
      </div>
    </>
  );
}
