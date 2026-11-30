import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  UtensilsCrossed, ShoppingCart, Plus, Minus, Flame,
  ReceiptText, Printer, Soup, Utensils, IceCreamBowl, CupSoda, Inbox,
} from 'lucide-react';
import { api } from '../api.js';
import { useBranch } from '../BranchContext.jsx';
import {
  Empty, ErrorBox, formatDateTime, money, PageHeader, StatusPill, tableLabel, useShowMore,
} from '../components/ui.jsx';

const categoryIcon = {
  starter: Soup, main: Utensils, dessert: IceCreamBowl, drink: CupSoda,
};

export default function Orders() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [menu, setMenu] = useState([]);
  const [popular, setPopular] = useState([]);
  const [resId, setResId] = useState('');
  const [cart, setCart] = useState([]);
  const [filter, setFilter] = useState('all');
  const [msg, setMsg] = useState(null);
  const [error, setError] = useState('');
  const { branchId } = useBranch();

  const load = useCallback(() => {
    const params = { params: { branch_id: branchId || undefined } };
    Promise.all([
      api.get('/orders', params), api.get('/reservations', params),
      api.get('/menu'), api.get('/reports/popular-dishes', params),
    ])
      .then(([o, r, m, p]) => {
        setOrders(o.data);
        setReservations(r.data.filter(x => x.status !== 'cancelled'));
        setMenu(m.data);
        setPopular(p.data);
      })
      .catch(() => setError('Could not load orders. Check the backend connection.'));
  }, [branchId]);

  useEffect(() => { load(); }, [load]);

  const total = useMemo(() => cart.reduce((sum, c) => sum + Number(c.price) * c.quantity, 0), [cart]);
  const popularDishes = useMemo(() => popular
    .map(p => {
      const dish = menu.find(m => m.item_id === p.item_id);
      return dish ? { ...dish, times_ordered: Number(p.times_ordered), revenue: p.revenue } : null;
    })
    .filter(Boolean), [popular, menu]);
  const visibleOrders = filter === 'all' ? orders : orders.filter(o => o.status === filter);
  const [shownOrders, moreOrders] = useShowMore(visibleOrders, 6);
  const [shownMenu, moreMenu] = useShowMore(menu, 6);
  const [shownPopular, morePopular] = useShowMore(popularDishes, 6);

  const add = item => {
    setCart(prev => {
      const found = prev.find(c => c.item_id === item.item_id);
      return found
        ? prev.map(c => c.item_id === item.item_id ? { ...c, quantity: c.quantity + 1 } : c)
        : [...prev, { ...item, quantity: 1 }];
    });
    setMsg(null);
  };

  const changeQty = (id, delta) => setCart(prev => prev
    .map(c => c.item_id === id ? { ...c, quantity: c.quantity + delta } : c)
    .filter(c => c.quantity > 0));

  const place = async () => {
    setMsg(null);
    try {
      const { data } = await api.post('/orders', {
        reservation_id: Number(resId),
        items: cart.map(({ item_id, quantity }) => ({ item_id, quantity })),
      });
      setMsg({ ok: true, text: `Order #${data.order_id} is open — serve it or generate a bill below.` });
      setCart([]);
      load();
    } catch (e) {
      setMsg({ ok: false, text: e.response?.data?.error || 'Could not place order' });
    }
  };

  const setStatus = async (id, status) => {
    try {
      await api.patch(`/orders/${id}/status`, { status });
      setMsg({ ok: true, text: `Order #${id} → ${status}.` });
      load();
    } catch (e) {
      setMsg({ ok: false, text: e.response?.data?.error || 'Update failed' });
    }
  };

  return (
    <>
      <PageHeader icon={<UtensilsCrossed size={23} strokeWidth={2} />} title="Orders" />

      {error && <ErrorBox message={error} onRetry={load} />}

      <div className="order-layout">
        <div>
          <div className="card">
            <div className="card-title"><h3>Menu</h3><small>Tap a dish to add it</small></div>
            <div className="pick-grid">
              {shownMenu.map(m => {
                const Icon = categoryIcon[m.category] || Utensils;
                return (
                  <button className="pick-item" key={m.item_id} onClick={() => add(m)}>
                    <span className="pick-icon"><Icon size={17} strokeWidth={2} /></span>
                    <span className="pick-name">{m.name}</span>
                    <span className="pick-price">{money(m.price)}</span>
                    <span className="pick-add"><Plus size={16} strokeWidth={2} /></span>
                  </button>
                );
              })}
            </div>
            {moreMenu}
          </div>

          <div className="card">
            <div className="card-title"><h3>Popular dishes</h3><small><Flame size={14} /> Most ordered</small></div>
            {shownPopular.length === 0 ? <Empty icon={<Flame size={28} />} text="No popular dishes yet" /> : (
              <>
                <div className="popular-grid">
                  {shownPopular.map((p, i) => {
                    const Icon = categoryIcon[p.category] || Utensils;
                    return (
                      <button className="popular-card" key={p.item_id} onClick={() => add(p)} title={`Add ${p.name} to cart`}>
                        <span className="popular-rank">{String(i + 1).padStart(2, '0')}</span>
                        <span className="popular-icon"><Icon size={16} strokeWidth={2} /></span>
                        <span className="popular-body">
                          <b className="popular-name">{p.name}</b>
                          <small className="popular-meta">{p.times_ordered} orders · {money(p.price)}</small>
                        </span>
                        <span className="popular-add"><Plus size={15} strokeWidth={2} /></span>
                      </button>
                    );
                  })}
                </div>
                {morePopular}
              </>
            )}
          </div>

          <div className="card">
            <div className="card-title">
              <h3>Orders</h3>
              <div className="tabs" style={{ margin: 0 }}>
                {['all', 'open', 'served', 'paid'].map(f => (
                  <button key={f} className={`tab ${filter === f ? 'active' : ''}`} onClick={() => setFilter(f)}>
                    {f === 'all' ? 'All' : f.charAt(0).toUpperCase() + f.slice(1)}
                  </button>
                ))}
              </div>
            </div>
            {shownOrders.length === 0 ? <Empty icon={<Inbox size={28} />} text="No orders in this view" /> : (
              <>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Order</th><th>Guest</th><th>Table</th><th>Time</th><th>Status</th><th>Action</th></tr></thead>
                    <tbody>
                      {shownOrders.map(o => (
                        <tr key={o.order_id}>
                          <td>#{o.order_id}</td>
                          <td>{o.full_name}</td>
                          <td>{tableLabel(o)}</td>
                          <td>{formatDateTime(o.order_time)}</td>
                          <td><StatusPill status={o.status} /></td>
                          <td>
                            {o.status === 'open' && <>
                              <button className="btn small" onClick={() => setStatus(o.order_id, 'served')}><UtensilsCrossed size={14} /> Serve</button>{' '}
                              <button className="btn small ghost" onClick={() => navigate(`/billing?order=${o.order_id}`)}><ReceiptText size={14} /> Bill</button>
                            </>}
                            {o.status === 'served' && <button className="btn small" onClick={() => navigate(`/billing?order=${o.order_id}`)}><ReceiptText size={14} /> Bill it</button>}
                            {o.status === 'paid' && <button className="btn small ghost" onClick={() => navigate(`/billing?order=${o.order_id}`)}><Printer size={14} /> Bill</button>}
                            {o.status === 'void' && <small>—</small>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {moreOrders}
              </>
            )}
          </div>
        </div>

        <div className="card sticky">
          <div className="card-title"><h3>Your cart</h3><small>{cart.length} items</small></div>
          <label>Reservation</label>
          <select value={resId} onChange={e => setResId(e.target.value)} style={{ width: '100%' }}>
            <option value="">Choose a reservation…</option>
            {reservations.map(r => (
              <option key={r.reservation_id} value={r.reservation_id}>
                #{r.reservation_id} · {r.full_name} · {tableLabel(r)}
              </option>
            ))}
          </select>
          <div style={{ marginTop: 12 }}>
            {cart.length === 0 ? <Empty icon={<ShoppingCart size={28} />} text="Add dishes from the menu" /> : cart.map(c => {
              const Icon = categoryIcon[c.category] || Utensils;
              return (
                <div className="cart-row" key={c.item_id}>
                  <b><Icon size={15} /> {c.name}</b>
                  <div className="qty">
                    <button onClick={() => changeQty(c.item_id, -1)} aria-label={`Remove one ${c.name}`}><Minus size={14} /></button>
                    <span>{c.quantity}</span>
                    <button onClick={() => changeQty(c.item_id, 1)} aria-label={`Add one ${c.name}`}><Plus size={14} /></button>
                  </div>
                  <small>{money(Number(c.price) * c.quantity)}</small>
                </div>
              );
            })}
          </div>
          <div className="cart-total"><span>Total</span><span>{money(total)}</span></div>
          <button className="btn block" disabled={!resId || cart.length === 0} onClick={place}>
            <ShoppingCart size={16} /> Place order
          </button>
          {msg && <div className={`receipt-msg ${msg.ok ? 'ok' : 'bad'}`}>{msg.text}</div>}
        </div>
      </div>
    </>
  );
}
