import { useEffect, useState } from 'react';
import { Routes, Route, NavLink, useNavigate } from 'react-router-dom';
import {
  House, CalendarDays, UtensilsCrossed, BookOpen, ReceiptText,
  UsersRound, ChartNoAxesCombined, Search, Menu as MenuIcon, Sun, Moon, Store,
} from 'lucide-react';
import RestaurantIcon from './components/RestaurantIcon.jsx';
import { useBranch } from './BranchContext.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Reservations from './pages/Reservations.jsx';
import Orders from './pages/Orders.jsx';
import Menu from './pages/Menu.jsx';
import Billing from './pages/Billing.jsx';
import Customers from './pages/Customers.jsx';
import Reports from './pages/Reports.jsx';

const links = [
  ['/', 'Dashboard', House],
  ['/reservations', 'Reservations', CalendarDays],
  ['/orders', 'Orders', UtensilsCrossed],
  ['/menu', 'Menu', BookOpen],
  ['/billing', 'Billing', ReceiptText],
  ['/customers', 'Customers', UsersRound],
  ['/reports', 'Reports', ChartNoAxesCombined],
];

export default function App() {
  const navigate = useNavigate();
  const [dark, setDark] = useState(() => localStorage.getItem('dinedesk-theme') === 'dark');
  const [clock, setClock] = useState(new Date());
  const [menuOpen, setMenuOpen] = useState(false);
  const [search, setSearch] = useState('');
  const { branchId, branches, setBranchId } = useBranch();

  const submitSearch = e => {
    if (e.key !== 'Enter' || !search.trim()) return;
    navigate(`/menu?q=${encodeURIComponent(search.trim())}`);
    setSearch('');
  };

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    localStorage.setItem('dinedesk-theme', dark ? 'dark' : 'light');
  }, [dark]);

  useEffect(() => {
    const id = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="layout">
      <aside className={`sidebar ${menuOpen ? 'open' : ''}`}>
        <div className="brand">
          <span className="brand-icon"><RestaurantIcon width={28} height={28} /></span>
          <b>Amber Cutlery</b>
        </div>
        <p className="brand-sub">Restaurant manager</p>
        <div className="nav-divider" />
        <nav>
          {links.map(([to, label, Icon]) => (
            <NavLink key={to} to={to} end={to === '/'} onClick={() => setMenuOpen(false)}>
              <span className="nav-icon"><Icon size={18} strokeWidth={2} /></span>
              <span className="nav-text">{label}</span>
              <span className="nav-dot" />
            </NavLink>
          ))}
        </nav>
      </aside>

      <main className="content">
        <div className="topbar">
          <button className="icon-btn menu-toggle" onClick={() => setMenuOpen(v => !v)} aria-label="Toggle menu"><MenuIcon size={20} /></button>
          <div className="global-search">
            <span><Search size={18} /></span>
            <input value={search} onChange={e => setSearch(e.target.value)} onKeyDown={submitSearch}
              placeholder="Search for food, orders, or customers..." aria-label="Search" />
            <kbd>↵</kbd>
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
            <div className="avatar">TN</div>
            <div className="admin-meta"><b>Tarun Nehar</b><small>Admin · {clock.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</small></div>
          </div>
        </div>

        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/reservations" element={<Reservations />} />
          <Route path="/orders" element={<Orders />} />
          <Route path="/menu" element={<Menu />} />
          <Route path="/billing" element={<Billing />} />
          <Route path="/customers" element={<Customers />} />
          <Route path="/reports" element={<Reports />} />
        </Routes>
      </main>
    </div>
  );
}
