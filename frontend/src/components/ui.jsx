import { useState } from 'react';
import {
  CalendarDays, Armchair, Ban, UserX, CircleCheck, CircleDot,
  CheckCheck, BadgeCheck, TriangleAlert, RotateCw, Inbox, Clock3,
} from 'lucide-react';

export function PageHeader({ icon, title, subtitle, action }) {
  return (
    <header className="page-header">
      <div className="page-title">
        <span className="page-icon">{icon}</span>
        <div>
          <h1>{title}</h1>
          {subtitle && <p>{subtitle}</p>}
        </div>
      </div>
      {action}
    </header>
  );
}

export function ErrorBox({ message, onRetry }) {
  return (
    <div className="error-box" role="alert">
      <TriangleAlert size={22} strokeWidth={2} />
      <div>
        <strong>Something went wrong</strong>
        <p>{message}</p>
      </div>
      {onRetry && <button className="btn ghost" onClick={onRetry}><RotateCw size={15} /> Retry</button>}
    </div>
  );
}

export function Empty({ icon, text = 'Nothing here yet' }) {
  return (
    <div className="empty">
      <span className="empty-icon">{icon || <Inbox size={30} strokeWidth={1.6} />}</span>
      <p>{text}</p>
    </div>
  );
}

const statusMap = {
  pending: [Clock3, 'warn'],
  booked: [CalendarDays, 'neutral'],
  seated: [Armchair, 'neutral'],
  cancelled: [Ban, 'neutral'],
  no_show: [UserX, 'neutral'],
  completed: [CircleCheck, 'accent'],
  open: [CircleDot, 'neutral'],
  served: [CheckCheck, 'neutral'],
  paid: [BadgeCheck, 'accent'],
  void: [Ban, 'neutral'],
};

export function StatusPill({ status }) {
  const [Icon, tone] = statusMap[status] || [CircleDot, 'neutral'];
  return <span className={`pill ${tone}`}><Icon size={14} strokeWidth={2} /> {status}</span>;
}

// Long lists stay scannable: show a short first page, then reveal the rest.
export function useShowMore(items, initial = 6) {
  const [expanded, setExpanded] = useState(false);
  const all = Array.isArray(items) ? items : [];
  const hidden = all.length - initial;
  const control = hidden > 0 ? (
    <div className="show-more-wrap">
      <button className="show-more" onClick={() => setExpanded(v => !v)}>
        {expanded ? 'Show less' : `Show ${hidden} more`}
      </button>
    </div>
  ) : null;
  return [expanded ? all : all.slice(0, initial), control];
}

export function money(value) {
  const n = Number(value || 0);
  return `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

// MySQL DATE/TIMESTAMP values arrive as UTC Date objects. Format them in the
// visitor's local time so a 00:00 IST date doesn't appear as the previous day.
export function formatDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).replace('T', ' ').slice(0, 19);
  return d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

export function formatDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  return d.toLocaleDateString('en-IN', { dateStyle: 'medium' });
}

const locationEmoji = { indoor: '🏠', outdoor: '🌿', bar: '🍸' };
export function tableLabel(t) {
  if (!t) return '—';
  return `${locationEmoji[t.location] || '🪑'} ${t.table_number || `#${t.table_id || ''}`} · ${t.capacity ?? '?'} seats${t.location ? ` · ${t.location}` : ''}`;
}
