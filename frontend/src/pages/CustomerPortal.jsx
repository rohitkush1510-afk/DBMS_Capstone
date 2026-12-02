import { useCallback, useEffect, useState } from 'react';
import {
  Armchair, Ban, CalendarDays, CalendarPlus, CheckCircle2, Clock3, House,
  Inbox, LogOut, Mail, Menu as MenuIcon, Moon, Phone, Store, Sun,
  UserRound, UsersRound, UtensilsCrossed,
} from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { useBranch } from '../BranchContext.jsx';
import {
  Empty, ErrorBox, formatDateTime, PageHeader, StatusPill, tableLabel, useShowMore,
} from '../components/ui.jsx';
import RestaurantIcon from '../components/RestaurantIcon.jsx';

const sqlTime = v => (v && v.length === 16 ? `${v}:00` : v);
const localNow = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
  .toISOString().slice(0, 16);
const emptyForm = { res_start: '', res_end: '', party_size: 2 };

const initials = name => (name || 'Guest')
  .split(/\s+/).filter(Boolean).map(part => part[0]).join('').slice(0, 2).toUpperCase();

export default function CustomerPortal() {
  const { user, logout } = useAuth();
  const { branchId, branches, setBranchId } = useBranch();
  const [tab, setTab] = useState('overview');
  const [profile, setProfile] = useState(null);
  const [reservations, setReservations] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [available, setAvailable] = useState([]);
  const [msg, setMsg] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [dark, setDark] = useState(() => localStorage.getItem('amber-cutlery-theme') === 'dark');
  const [now, setNow] = useState(() => Date.now());

  const branch = branches.find(b => String(b.branch_id) === String(branchId));

  const load = useCallback(async (silent = false) => {
    if (!silent) setError('');
    try {
      const [p, r] = await Promise.all([
        api.get('/customer/profile'),
        api.get('/customer/reservations'),
      ]);
      setProfile(p.data);
      setReservations(r.data);
    } catch {
      if (!silent) setError('Could not load your account. Please try again.');
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Keep approval status fresh without a manual refresh.
  useEffect(() => {
    const id = setInterval(() => load(true), 8000);
    return () => clearInterval(id);
  }, [load]);

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    localStorage.setItem('amber-cutlery-theme', dark ? 'dark' : 'light');
  }, [dark]);

  // Refresh "upcoming" once a minute without reading the clock during render.
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!form.res_start || !form.res_end || !form.party_size) {
      setAvailable([]);
      return;
    }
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

  const go = next => {
    setTab(next);
    setMenuOpen(false);
    setMsg(null);
  };

  const change = (key, value) => setForm(prev => ({ ...prev, [key]: value }));

  const submit = async e => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const { data } = await api.post('/customer/bookings', {
        res_start: sqlTime(form.res_start),
        res_end: sqlTime(form.res_end),
        party_size: Number(form.party_size),
        branch_id: branchId || undefined,
      });
      setMsg({
        ok: true,
        text: `Request #${data.reservation_id} received for table ${data.table_number}. Waiting for the restaurant to approve it.`,
      });
      setForm(emptyForm);
      setTab('reservations');
      load();
    } catch (err) {
      setMsg({ ok: false, text: err.response?.data?.error || 'Could not book the table' });
    } finally {
      setBusy(false);
    }
  };

  const cancel = async id => {
    setMsg(null);
    try {
      await api.patch(`/customer/reservations/${id}/cancel`);
      setMsg({ ok: true, text: `Reservation #${id} cancelled.` });
      load();
    } catch (err) {
      setMsg({ ok: false, text: err.response?.data?.error || 'Could not cancel the reservation' });
    }
  };

  const activeReservations = reservations
    .filter(r => ['pending', 'booked', 'seated'].includes(r.status)
      && new Date(r.res_end).getTime() >= now)
    .sort((a, b) => new Date(a.res_start) - new Date(b.res_start));
  const next = activeReservations[0];
  const [shown, more] = useShowMore(reservations, 6);
  const name = profile?.full_name || user.name;

  return (
    <div className="layout">
      <aside className={`sidebar ${menuOpen ? 'open' : ''}`}>
        <div className="brand">
          <span className="brand-icon"><RestaurantIcon width={28} height={28} /></span>
          <b>Amber Cutlery</b>
        </div>
        <p className="brand-sub">Customer portal</p>
        <div className="nav-divider" />
        <nav>
          <button type="button" className={tab === 'overview' ? 'active' : ''} onClick={() => go('overview')}>
            <span className="nav-icon"><House size={18} strokeWidth={2} /></span>
            <span className="nav-text">Overview</span>
            <span className="nav-dot" />
          </button>
          <button type="button" className={tab === 'book' ? 'active' : ''} onClick={() => go('book')}>
            <span className="nav-icon"><CalendarPlus size={18} strokeWidth={2} /></span>
            <span className="nav-text">Book a table</span>
            <span className="nav-dot" />
          </button>
          <button type="button" className={tab === 'reservations' ? 'active' : ''} onClick={() => go('reservations')}>
            <span className="nav-icon"><CalendarDays size={18} strokeWidth={2} /></span>
            <span className="nav-text">My reservations</span>
            <span className="nav-dot" />
          </button>
        </nav>
      </aside>

      <main className="content">
        <div className="topbar">
          <button className="icon-btn menu-toggle" onClick={() => setMenuOpen(v => !v)} aria-label="Toggle menu">
            <MenuIcon size={20} />
          </button>
          <div className="portal-welcome">
            <b>Welcome, {name?.split(' ')[0] || 'Guest'}</b>
            <small>Book and manage your tables here.</small>
          </div>
          <label className="branch-picker" title="Filter by restaurant branch">
            <Store size={16} />
            <select className="branch-select" value={branchId}
              onChange={e => setBranchId(e.target.value)} aria-label="Branch">
              <option value="">All branches</option>
              {branches.map(b => <option key={b.branch_id} value={b.branch_id}>{b.name}</option>)}
            </select>
          </label>
          <button className="theme-btn" onClick={() => setDark(v => !v)} title="Toggle theme">
            {dark ? <Sun size={19} /> : <Moon size={19} />}
          </button>
          <div className="admin-profile">
            <div className="avatar">{initials(name)}</div>
            <div className="admin-meta"><b>{name}</b><small>Customer</small></div>
          </div>
          <button className="theme-btn logout-btn" onClick={logout} title="Log out">
            <LogOut size={19} />
          </button>
        </div>

        {error && <ErrorBox message={error} onRetry={load} />}

        {tab === 'overview' && (
          <>
            <PageHeader icon={<UserRound size={23} strokeWidth={2} />}
              title={`Hello, ${name?.split(' ')[0] || 'Guest'}`}
              subtitle="Your bookings and dining details in one place." />

            <div className="stats">
              <div className="stat">
                <div className="stat-icon"><CalendarDays size={21} strokeWidth={2} /></div>
                <div className="stat-text"><b>{activeReservations.length}</b><span>Active reservations</span></div>
              </div>
              <div className="stat">
                <div className="stat-icon"><UtensilsCrossed size={21} strokeWidth={2} /></div>
                <div className="stat-text"><b>{reservations.length}</b><span>Total bookings</span></div>
              </div>
              <div className="stat">
                <div className="stat-icon"><Store size={21} strokeWidth={2} /></div>
                <div className="stat-text"><b>{branches.length}</b><span>Outlets</span></div>
              </div>
            </div>

            <div className="card">
              <div className="card-title">
                <h3>Next reservation</h3>
                <button className="btn small" onClick={() => go('book')}>
                  <CalendarPlus size={14} /> Book another
                </button>
              </div>
              {next ? (
                <div className="request-row">
                  <div className="request-info">
                    <div className="request-heading">
                      <b>#{next.reservation_id} · {tableLabel(next)}</b>
                      <StatusPill status={next.status} />
                    </div>
                    <div className="request-meta">
                      <span><CalendarDays size={13} /> {formatDateTime(next.res_start)} → {formatDateTime(next.res_end)}</span>
                      <span><UsersRound size={13} /> {next.party_size} guests</span>
                      <span><Store size={13} /> {next.branch_name}</span>
                    </div>
                    <small><Clock3 size={13} /> {next.status === 'pending' ? 'Waiting for restaurant approval' : 'Confirmed — see you soon'}</small>
                  </div>
                </div>
              ) : (
                <Empty icon={<CalendarDays size={28} />} text="No active reservations — book a table to get started" />
              )}
            </div>

            <div className="card">
              <div className="card-title"><h3>Your details</h3></div>
              <div className="profile-grid">
                <div className="profile-item"><UserRound size={16} /><span>Name</span><b>{profile?.full_name || '—'}</b></div>
                <div className="profile-item"><Phone size={16} /><span>Phone</span><b>{profile?.phone || '—'}</b></div>
                <div className="profile-item"><Mail size={16} /><span>Email</span><b>{profile?.email || '—'}</b></div>
                <div className="profile-item"><UtensilsCrossed size={16} /><span>Preference</span><b>{profile?.preferences || 'none'}</b></div>
              </div>
            </div>
          </>
        )}

        {tab === 'book' && (
          <>
            <PageHeader icon={<CalendarPlus size={23} strokeWidth={2} />}
              title="Book a table"
              subtitle="Send a request — the restaurant will confirm it shortly." />

            <div className="card booking-card">
              <div className="card-title">
                <h3>Choose a slot</h3>
                <small><Store size={13} /> {branch ? branch.name : 'All outlets'}</small>
              </div>
              <form onSubmit={submit}>
                <div className="form-grid">
                  <div className="field">
                    <label>Guests</label>
                    <input type="number" min="1" max="20" value={form.party_size}
                      onChange={e => change('party_size', e.target.value)} required />
                  </div>
                  <div className="field">
                    <label>From</label>
                    <input type="datetime-local" min={localNow()} value={form.res_start}
                      onChange={e => change('res_start', e.target.value)} required />
                  </div>
                  <div className="field">
                    <label>To</label>
                    <input type="datetime-local" min={form.res_start || localNow()} value={form.res_end}
                      onChange={e => change('res_end', e.target.value)} required />
                  </div>
                </div>

                {form.res_start && form.res_end && form.party_size && (
                  <div className="availability-hint">
                    <UsersRound size={15} />
                    {available.length
                      ? `${available.length} table${available.length > 1 ? 's' : ''} available — we’ll assign the best fit automatically.`
                      : 'No free table for that slot. Try another time or a smaller party.'}
                  </div>
                )}

                <div className="booking-actions">
                  <button className="btn" disabled={busy}>
                    <CalendarPlus size={16} /> {busy ? 'Sending request…' : 'Request a table'}
                  </button>
                  <small>We’ll use the contact details saved on your account.</small>
                </div>
              </form>

              {msg && <div className={`receipt-msg ${msg.ok ? 'ok' : 'bad'}`}>{msg.text}</div>}
            </div>

            <div className="card">
              <div className="card-title"><h3>How it works</h3></div>
              <ol className="steps">
                <li>Choose a time and party size — free tables are checked instantly.</li>
                <li>Send your request; it is linked to your customer account.</li>
                <li>An admin approves or declines it. You can track it under “My reservations”.</li>
              </ol>
              {available.length > 0 && (
                <div className="available-list">
                  {available.slice(0, 6).map(t => (
                    <span className="chip active" key={t.table_id}>{tableLabel(t)}</span>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {tab === 'reservations' && (
          <>
            <PageHeader icon={<CalendarDays size={23} strokeWidth={2} />}
              title="My reservations"
              subtitle="Track approval status and cancel a pending booking." />

            {msg && <div className={`receipt-msg ${msg.ok ? 'ok' : 'bad'}`}>{msg.text}</div>}

            <div className="card">
              <div className="card-title">
                <h3>All bookings</h3>
                <small>{reservations.length} total</small>
              </div>
              {reservations.length === 0 ? (
                <Empty icon={<Inbox size={28} />} text="No reservations yet" />
              ) : (
                <>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr><th>ID</th><th>Table</th><th>From</th><th>To</th><th>Guests</th><th>Status</th><th>Action</th></tr>
                      </thead>
                      <tbody>
                        {shown.map(r => (
                          <tr key={r.reservation_id}>
                            <td>#{r.reservation_id}</td>
                            <td>{tableLabel(r)}</td>
                            <td>{formatDateTime(r.res_start)}</td>
                            <td>{formatDateTime(r.res_end)}</td>
                            <td>{r.party_size}</td>
                            <td><StatusPill status={r.status} /></td>
                            <td>
                              {['pending', 'booked'].includes(r.status) ? (
                                <button className="btn small danger" onClick={() => cancel(r.reservation_id)}>
                                  <Ban size={14} /> Cancel
                                </button>
                              ) : (
                                <small><Armchair size={13} /> —</small>
                              )}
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

            {next && (
              <div className="card confirmation">
                <CheckCircle2 size={26} />
                <div>
                  <h3>You’re all set</h3>
                  <p>Your next visit is <b>{formatDateTime(next.res_start)}</b> at <b>{next.branch_name}</b>.</p>
                  <small><Clock3 size={13} /> {next.status === 'pending' ? 'Waiting for approval' : 'Confirmed'}</small>
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
