import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BookOpen, LayoutGrid, Soup, Utensils, IceCreamBowl, CupSoda,
  Plus, X, Save, Search,
} from 'lucide-react';
import { api } from '../api.js';
import { Empty, ErrorBox, money, PageHeader, useShowMore } from '../components/ui.jsx';

const categories = [
  ['all', LayoutGrid, 'All dishes'],
  ['starter', Soup, 'Starters'],
  ['main', Utensils, 'Mains'],
  ['dessert', IceCreamBowl, 'Desserts'],
  ['drink', CupSoda, 'Drinks'],
];
const iconFor = { starter: Soup, main: Utensils, dessert: IceCreamBowl, drink: CupSoda };

export default function Menu() {
  const [params] = useSearchParams();
  const [items, setItems] = useState([]);
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState(params.get('q') || '');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: '', category: 'starter', price: '' });
  const [msg, setMsg] = useState(null);
  const [error, setError] = useState('');

  const load = () => { setError(''); api.get('/menu').then(r => setItems(r.data)).catch(() => setError('Could not load the menu.')); };
  useEffect(() => { load(); }, []);

  const visible = useMemo(() => items.filter(i =>
    (category === 'all' || i.category === category) &&
    i.name.toLowerCase().includes(search.toLowerCase())
  ), [items, category, search]);
  const [shown, more] = useShowMore(visible, 6);

  const add = async (e) => {
    e.preventDefault();
    setMsg(null);
    try {
      await api.post('/menu', { ...form, price: Number(form.price) });
      setMsg({ ok: true, text: `${form.name} added to the menu.` });
      setForm({ name: '', category: 'starter', price: '' });
      setShowForm(false);
      load();
    } catch (err) {
      setMsg({ ok: false, text: err.response?.data?.error || 'Could not add dish' });
    }
  };

  const FormIcon = iconFor[form.category] || LayoutGrid;

  return (
    <>
      <PageHeader icon={<BookOpen size={23} strokeWidth={2} />} title="Our Menu"
        subtitle="Fresh, delicious and always up to date."
        action={<button className="btn" onClick={() => setShowForm(v => !v)}>
          {showForm ? <X size={16} /> : <Plus size={16} />} {showForm ? 'Close' : 'Add dish'}
        </button>} />

      {error && <ErrorBox message={error} onRetry={load} />}

      {showForm && (
        <div className="card">
          <div className="card-title"><h3>New dish</h3><small><FormIcon size={14} /> {form.category}</small></div>
          <form onSubmit={add}>
            <div className="form-grid">
              <input placeholder="Dish name" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required />
              <select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}>
                {categories.slice(1).map(([c, , label]) => <option key={c} value={c}>{label}</option>)}
              </select>
              <input type="number" min="0" step="0.01" placeholder="Price" value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} required />
            </div>
            <div style={{ marginTop: 12 }}><button className="btn"><Save size={16} /> Save dish</button></div>
          </form>
          {msg && <div className={`receipt-msg ${msg.ok ? 'ok' : 'bad'}`}>{msg.text}</div>}
        </div>
      )}

      <div className="tabs">
        {categories.map(([c, Icon, label]) => (
          <button key={c} className={`tab ${category === c ? 'active' : ''}`} onClick={() => setCategory(c)}>
            <Icon size={15} /> {label}
          </button>
        ))}
        <input className="search-inline" placeholder="Search dishes" value={search} onChange={e => setSearch(e.target.value)} />
      </div>

      {shown.length === 0 ? <Empty icon={<Search size={28} />} text="No dishes match your search" /> : (
        <>
          <div className="menu-grid">
            {shown.map(i => {
              const Icon = iconFor[i.category] || Utensils;
              return (
                <article className="dish-card" key={i.item_id}>
                  <div className="dish-top">
                    <span className="dish-icon"><Icon size={20} strokeWidth={2} /></span>
                    <span className="chip">#{i.item_id}</span>
                  </div>
                  <h4 className="dish-name">{i.name}</h4>
                  <p className="dish-meta">{i.category}</p>
                  <span className="dish-price">{money(i.price)}</span>
                </article>
              );
            })}
          </div>
          {more}
        </>
      )}
    </>
  );
}
