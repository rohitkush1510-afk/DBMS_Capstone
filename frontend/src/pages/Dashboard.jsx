import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  House, UtensilsCrossed, CalendarDays, Wallet,
  CalendarPlus, ClipboardList, BookOpen, ReceiptText, ArrowRight,
} from 'lucide-react';
import { api } from '../api.js';
import { useBranch } from '../BranchContext.jsx';
import { ErrorBox, money, PageHeader } from '../components/ui.jsx';

const quickLinks = [
  ['/reservations', CalendarPlus, 'New reservation'],
  ['/orders', ClipboardList, 'New order'],
  ['/menu', BookOpen, 'Explore menu'],
  ['/billing', ReceiptText, 'Create bill'],
];

export default function Dashboard() {
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState('');
  const { branchId } = useBranch();

  const load = useCallback(() => {
    setError('');
    api.get('/reports/summary', { params: { branch_id: branchId || undefined } })
      .then(r => setSummary(r.data))
      .catch(() => setError('Could not reach the API. Make sure the backend is running on port 5001.'));
  }, [branchId]);

  useEffect(() => { load(); }, [load]);

  const stats = [
    { icon: CalendarDays, label: 'Active reservations', value: summary?.active_reservations ?? '—' },
    { icon: UtensilsCrossed, label: 'Open orders', value: summary?.open_orders ?? '—' },
    { icon: Wallet, label: "Today's revenue", value: summary ? money(summary.today_revenue) : '—' },
  ];

  return (
    <>
      <PageHeader icon={<House size={23} strokeWidth={2} />} title="Dashboard" />

      <section className="hero-banner">
        <div className="hero-copy">
          <span className="hero-pill"><UtensilsCrossed size={13} strokeWidth={2} /> ✦ Amber Cutlery ✦</span>
          <h2>Good Food, Good Mood!</h2>
          <p>Delicious meals, delivered with love,</p>
          <Link className="btn hero-btn" to="/menu">View Menu <ArrowRight size={16} strokeWidth={2} /></Link>
        </div>
        <div className="hero-photo" role="img" aria-label="Chicken biryani served in a dark bowl" />
      </section>

      {error ? <ErrorBox message={error} onRetry={load} /> : (
        <div className="stats">
          {stats.map(s => (
            <div className="stat" key={s.label}>
              <div className="stat-icon"><s.icon size={21} strokeWidth={2} /></div>
              <div className="stat-text">
                {summary ? <b>{s.value}</b> : <div className="skeleton" />}
                <span>{s.label}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="card">
        <div className="card-title"><h3>Quick actions</h3></div>
        <div className="quick-grid">
          {quickLinks.map(([to, Icon, label]) => (
            <Link className="quick-card" to={to} key={to}>
              <span className="quick-icon"><Icon size={18} strokeWidth={2} /></span>
              <span className="quick-label">{label}</span>
              <span className="quick-arrow"><ArrowRight size={16} strokeWidth={2} /></span>
            </Link>
          ))}
        </div>
      </div>
    </>
  );
}
