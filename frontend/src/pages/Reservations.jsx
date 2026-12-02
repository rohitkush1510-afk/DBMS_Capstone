import { useCallback, useEffect, useState } from 'react';
import {
  CalendarDays, CalendarPlus, UsersRound, Armchair, Ban,
  CircleCheck, House, TreePine, Wine, Inbox, Clock3, Mail, Phone, Check,
  UserPlus,
} from 'lucide-react';
import { api } from '../api.js';
import { useBranch } from '../BranchContext.jsx';
import {
  Empty, ErrorBox, formatDateTime, PageHeader, StatusPill, tableLabel, useShowMore,
} from '../components/ui.jsx';

const FALLBACK_PREFERENCES = [
  'none', 'vegetarian', 'non-vegetarian', 'vegan',
  'window seat', 'no peanuts', 'extra spicy', 'quiet corner',
];
const sqlTime = v => (v && v.length === 16 ? `${v}:00` : v);
const locationIcon = { indoor: House, outdoor: TreePine, bar: Wine };
const statusWord = status => (
  { booked: 'approved', cancelled: 'declined', seated: 'seated', completed: 'completed' }[status] || status
);

const blankForm = {
  full_name: '', phone: '', email: '', preferences: 'none',
  table_id: '', res_start: '', res_end: '', party_size: 2,
};

export default function Reservations() {
  const [rows, setRows] = useState([]);
  const [tables, setTables] = useState([]);
  const [available, setAvailable] = useState([]);
  const [preferences, setPreferences] = useState(FALLBACK_PREFERENCES);
  const [filter, setFilter] = useState('all');
  const [form, setForm] = useState(blankForm);
  const [msg, setMsg] = useState(null);
  const [error, setError] = useState('');
  const { branchId } = useBranch();

  const load = useCallback(async (silent = false) => {
    if (!silent) setError('');
    try {
      const params = { params: { branch_id: branchId || undefined } };
      const [r, t, p] = await Promise.all([
        api.get('/reservations', params),
        api.get('/tables', params),
        api.get('/customers/preferences'),
      ]);
      setRows(r.data);
      setTables(t.data);
      setPreferences(p.data);
    } catch {
      if (!silent) setError('Could not load reservations. Check the backend connection.');
    }
  }, [branchId]);

  useEffect(() => { load(); }, [load]);

  // New customer requests appear without a page refresh.
  useEffect(() => {
    const timer = setInterval(() => load(true), 8000);
    return () => clearInterval(timer);
  }, [load]);

  useEffect(() => {
    if (!form.res_start || !form.res_end || !form.party_size) return;
    let active = true;
    api.get('/tables/available', {
      params: {
        start: sqlTime(form.res_start), end: sqlTime(form.res_end),
        party: form.party_size, branch_id: branchId || undefined,
      },
    }).then(r => { if (active) setAvailable(r.data); })
      .catch(() => { if (active) setAvailable([]); });
    return () => { active = false; };
  }, [form.res_start, form.res_end, form.party_size, branchId]);

  const change = (key, value) => setForm(f => ({ ...f, [key]: value }));

  const submit = async (e) => {
    e.preventDefault();
    setMsg(null);
    try {
      await api.post('/reservations', {
        ...form,
        table_id: form.table_id ? Number(form.table_id) : undefined,
        res_start: sqlTime(form.res_start),
        res_end: sqlTime(form.res_end),
        party_size: Number(form.party_size),
        branch_id: branchId || undefined,
      });
      setMsg({ ok: true, text: 'Table booked and guest saved to the customer directory.' });
      setForm(blankForm);
      load();
    } catch (err) {
      setMsg({ ok: false, text: err.response?.data?.error || 'Could not book the table' });
    }
  };

  const updateStatus = async (id, status) => {
    setMsg(null);
    try {
      await api.patch(`/reservations/${id}/status`, { status });
      setMsg({ ok: true, text: `Reservation #${id} ${statusWord(status)}.` });
      load();
    } catch (err) {
      setMsg({ ok: false, text: err.response?.data?.error || 'Update failed' });
    }
  };

  const pending = rows.filter(r => r.status === 'pending');
  const visible = filter === 'all' ? rows : rows.filter(r => r.status === filter);
  const [shown, more] = useShowMore(visible, 6);

  return (
    <>
      <PageHeader icon={<CalendarDays size={23} strokeWidth={2} />}
        title="Reservations"
        subtitle="Customer requests appear here automatically for approval." />

      {error && <ErrorBox message={error} onRetry={() => load()} />}
      {msg && <div className={`receipt-msg ${msg.ok ? 'ok' : 'bad'}`}>{msg.text}</div>}

      <div className="card">
        <div className="card-title">
          <h3>Pending requests</h3>
          <small className="live-label"><span className="live-dot" /> Live · {pending.length} waiting</small>
        </div>
        {pending.length === 0 ? (
          <Empty icon={<Inbox size={28} />} text="No requests waiting for approval" />
        ) : (
          <div className="request-list">
            {pending.map(r => (
              <div className="request-row" key={r.reservation_id}>
                <div className="request-info">
                  <div className="request-heading">
                    <b>#{r.reservation_id} · {r.full_name}</b>
                    <StatusPill status={r.status} />
                  </div>
                  <div className="request-meta">
                    <span><Phone size={13} /> {r.phone}</span>
                    <span><Mail size={13} /> {r.email}</span>
                    <span>{r.preferences}</span>
                  </div>
                  <small>{tableLabel(r)} · {formatDateTime(r.res_start)} → {formatDateTime(r.res_end)} · {r.party_size} guests</small>
                </div>
                <div className="request-actions">
                  <button className="btn small success" onClick={() => updateStatus(r.reservation_id, 'booked')}>
                    <Check size={14} /> Approve
                  </button>
                  <button className="btn small danger" onClick={() => updateStatus(r.reservation_id, 'cancelled')}>
                    <Ban size={14} /> Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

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
        <div className="card-title"><h3>Admin direct booking</h3><small>Confirmed immediately</small></div>
        <div className="admin-note">
          <UserPlus size={16} />
          <span>Enter the guest’s details — a new person is added to the customer directory automatically.</span>
        </div>
        <form onSubmit={submit}>
          <div className="form-grid">
            <div className="field">
              <label>Guest name</label>
              <input placeholder="Asha Rao" value={form.full_name}
                onChange={e => change('full_name', e.target.value)} required />
            </div>
            <div className="field">
              <label>Phone</label>
              <input inputMode="numeric" maxLength={10} placeholder="10-digit phone" value={form.phone}
                onChange={e => change('phone', e.target.value.replace(/\D/g, '').slice(0, 10))} required />
            </div>
            <div className="field">
              <label>Email</label>
              <input type="email" placeholder="name@example.com" value={form.email}
                onChange={e => change('email', e.target.value)} required />
            </div>
            <div className="field">
              <label>Preference</label>
              <select value={form.preferences} onChange={e => change('preferences', e.target.value)} required>
                {preferences.map(p => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Table</label>
              <select value={form.table_id} onChange={e => change('table_id', e.target.value)}>
                <option value="">Auto-assign best fit</option>
                {tables.map(t => <option key={t.table_id} value={t.table_id}>{tableLabel(t)} · {t.branch_name?.replace('Amber Cutlery - ', '')}</option>)}
              </select>
            </div>
            <div className="field">
              <label>From</label>
              <input type="datetime-local" value={form.res_start} onChange={e => change('res_start', e.target.value)} required />
            </div>
            <div className="field">
              <label>To</label>
              <input type="datetime-local" value={form.res_end} onChange={e => change('res_end', e.target.value)} required />
            </div>
            <div className="field">
              <label>Guests</label>
              <input type="number" min="1" placeholder="Guests" value={form.party_size}
                onChange={e => change('party_size', e.target.value)} required />
            </div>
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
      </div>

      <div className="card">
        <div className="card-title">
          <h3>All reservations</h3>
          <select value={filter} onChange={e => setFilter(e.target.value)}>
            <option value="all">All statuses</option>
            <option value="pending">Pending</option>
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
                      <td>
                        <div className="guest-cell">
                          <b><UsersRound size={14} /> {r.full_name}</b>
                          <small>{r.phone} · {r.email}</small>
                          {r.preferences && <small>{r.preferences}</small>}
                        </div>
                      </td>
                      <td>{tableLabel(r)}</td>
                      <td>{formatDateTime(r.res_start)}</td>
                      <td>{formatDateTime(r.res_end)}</td>
                      <td>{r.party_size}</td>
                      <td><StatusPill status={r.status} /></td>
                      <td>
                        {r.status === 'pending' && <>
                          <button className="btn small success" onClick={() => updateStatus(r.reservation_id, 'booked')}><Check size={14} /> Approve</button>{' '}
                          <button className="btn small danger" onClick={() => updateStatus(r.reservation_id, 'cancelled')}><Ban size={14} /> Decline</button>
                        </>}
                        {r.status === 'booked' && <>
                          <button className="btn small" onClick={() => updateStatus(r.reservation_id, 'seated')}><Armchair size={14} /> Seat</button>{' '}
                          <button className="btn small danger" onClick={() => updateStatus(r.reservation_id, 'cancelled')}><Ban size={14} /> Cancel</button>
                        </>}
                        {r.status === 'seated' && <button className="btn small" onClick={() => updateStatus(r.reservation_id, 'completed')}><CircleCheck size={14} /> Complete</button>}
                        {!['pending', 'booked', 'seated'].includes(r.status) && <small><Clock3 size={13} /> —</small>}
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
