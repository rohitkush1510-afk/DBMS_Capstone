import { useCallback, useEffect, useState } from 'react';
import {
  ChartNoAxesCombined, Wallet, ReceiptText, Award,
  TrendingUp, CalendarDays, Inbox,
} from 'lucide-react';
import { api } from '../api.js';
import { useBranch } from '../BranchContext.jsx';
import { Empty, ErrorBox, money, PageHeader, useShowMore } from '../components/ui.jsx';

export default function Reports() {
  const [daily, setDaily] = useState([]);
  const [popular, setPopular] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const { branchId } = useBranch();

  const load = useCallback(() => {
    setError(''); setLoading(true);
    const params = { params: { branch_id: branchId || undefined } };
    Promise.all([api.get('/reports/daily-sales', params), api.get('/reports/popular-dishes', params)])
      .then(([d, p]) => { setDaily(d.data); setPopular(p.data); })
      .catch(() => setError('Could not load reports. Check the backend connection.'))
      .finally(() => setLoading(false));
  }, [branchId]);

  useEffect(() => { load(); }, [load]);

  // sale_date arrives as a plain 'YYYY-MM-DD' string from the API, so no Date
  // conversion (and no timezone shift) is needed here.
  const prettyDate = s => {
    const [y, m, d] = String(s).slice(0, 10).split('-');
    const month = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(m) - 1] || m;
    return `${d} ${month} ${y}`;
  };

  const revenue = daily.reduce((s, d) => s + Number(d.net_revenue), 0);
  const bills = daily.reduce((s, d) => s + Number(d.bills_count), 0);
  const max = Math.max(1, ...daily.map(d => Number(d.net_revenue)));
  const axisLabel = n => `₹${Math.round(n).toLocaleString('en-IN')}`;
  const ticks = [1, 0.75, 0.5, 0.25, 0];
  const [shownDaily, moreDaily] = useShowMore(daily, 6);
  const [shownPopular, morePopular] = useShowMore(popular, 6);

  return (
    <>
      <PageHeader icon={<ChartNoAxesCombined size={23} strokeWidth={2} />} title="Reports" />

      {error && <ErrorBox message={error} onRetry={load} />}

      <div className="stats">
        <div className="stat"><div className="stat-icon"><Wallet size={21} /></div><div><b>{money(revenue)}</b><span>Total revenue</span></div></div>
        <div className="stat"><div className="stat-icon"><ReceiptText size={21} /></div><div><b>{bills}</b><span>Bills paid</span></div></div>
        <div className="stat"><div className="stat-icon"><Award size={21} /></div><div><b>{popular.length}</b><span>Popular dishes</span></div></div>
      </div>

      <div className="card">
        <div className="card-title"><h3>Revenue by day</h3><small><TrendingUp size={14} /> Net revenue</small></div>
        {daily.length === 0 ? <Empty icon={<Inbox size={28} />} text={loading ? 'Loading…' : 'No paid bills yet'} /> : (
          <div className="chart-panel">
            <div className="chart-grid" aria-hidden="true">
              {ticks.map(t => (
                <div className={`grid-line ${t === 0 ? 'base' : ''}`} key={t} style={{ bottom: `${t * 100}%` }}>
                  <span>{axisLabel(max * t)}</span>
                </div>
              ))}
            </div>
            <div className="chart">
              {daily.map(d => {
                const value = Number(d.net_revenue);
                return (
                  <div className="bar-group" key={d.sale_date}>
                    <span className="bar-value">{money(value)}</span>
                    <div className="bar" style={{ height: `${Math.max(4, value / max * 130)}px` }}
                      title={`${prettyDate(d.sale_date)} — ${money(value)} net revenue`} />
                    <span className="bar-label">{prettyDate(d.sale_date).replace(/ \d{4}$/, '')}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-title"><h3>Daily sales</h3><small><CalendarDays size={14} /> Paid bills</small></div>
        {shownDaily.length === 0 ? <Empty icon={<Inbox size={28} />} text="No sales recorded yet" /> : (
          <>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Date</th><th>Bills</th><th>Gross</th><th>Discounts</th><th>Tax</th><th>Net</th></tr></thead>
                <tbody>
                  {shownDaily.map(d => (
                    <tr key={d.sale_date}>
                      <td>{prettyDate(d.sale_date)}</td><td>{d.bills_count}</td>
                      <td>{money(d.gross)}</td><td>{money(d.discounts)}</td>
                      <td>{money(d.taxes)}</td><td><b>{money(d.net_revenue)}</b></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {moreDaily}
          </>
        )}
      </div>

      <div className="card">
        <div className="card-title"><h3>Popular dishes</h3></div>
        {shownPopular.length === 0 ? <Empty icon={<Inbox size={28} />} text="No dishes sold yet" /> : (
          <>
            <div className="table-wrap">
              <table>
                <thead><tr><th>#</th><th>Dish</th><th>Category</th><th>Times ordered</th><th>Revenue</th></tr></thead>
                <tbody>
                  {shownPopular.map((p, i) => (
                    <tr key={p.item_id}>
                      <td><span className="rank">{String(i + 1).padStart(2, '0')}</span></td>
                      <td>{p.name}</td><td>{p.category}</td>
                      <td>{p.times_ordered}</td><td><b>{money(p.revenue)}</b></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {morePopular}
          </>
        )}
      </div>
    </>
  );
}
