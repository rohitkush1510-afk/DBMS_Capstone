import { useEffect, useState } from 'react';
import {
  ArrowRight, BadgeCheck, CheckCircle2, LockKeyhole, LogIn, Mail, Phone,
  ShieldCheck, UserPlus, UserRound,
} from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import RestaurantIcon from '../components/RestaurantIcon.jsx';

const FALLBACK_PREFERENCES = [
  'none', 'vegetarian', 'non-vegetarian', 'vegan',
  'window seat', 'no peanuts', 'extra spicy', 'quiet corner',
];

const blank = {
  username: '', phone: '', password: '', confirm: '',
  full_name: '', email: '', preferences: 'none',
};

export default function Login() {
  const { login, signup } = useAuth();
  const [role, setRole] = useState('customer');
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState(blank);
  const [preferences, setPreferences] = useState(FALLBACK_PREFERENCES);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get('/customers/preferences')
      .then(r => setPreferences(r.data))
      .catch(() => {});
  }, []);

  const change = (key, value) => {
    setForm(prev => ({ ...prev, [key]: value }));
    setError('');
  };

  const pickRole = next => {
    setRole(next);
    setMode('login');
    setError('');
    setForm(blank);
  };

  const pickMode = next => {
    setMode(next);
    setError('');
  };

  const submit = async e => {
    e.preventDefault();
    setError('');

    if (role === 'customer' && mode === 'signup' && form.password !== form.confirm) {
      setError('Passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      if (role === 'admin') {
        await login('admin', { username: form.username, password: form.password });
      } else if (mode === 'signup') {
        await signup({
          full_name: form.full_name,
          phone: form.phone,
          email: form.email,
          preferences: form.preferences,
          password: form.password,
        });
      } else {
        await login('customer', { phone: form.phone, password: form.password });
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Could not sign in. Check the backend connection.');
    } finally {
      setBusy(false);
    }
  };

  const heading = role === 'admin'
    ? 'Manager sign in'
    : mode === 'signup' ? 'Create your account' : 'Welcome back';

  const subheading = role === 'admin'
    ? 'Manage reservations, orders, tables and reports.'
    : mode === 'signup'
      ? 'Your details are saved to the customer directory automatically.'
      : 'Sign in with the phone number you booked with.';

  return (
    <div className="login-page">
      <section className="login-brand-panel">
        <div className="login-brand">
          <span className="login-brand-icon"><RestaurantIcon width={30} height={30} /></span>
          <div>
            <b>Amber Cutlery</b>
            <small>Restaurant manager</small>
          </div>
        </div>

        <div className="login-copy">
          <span className="login-pill">Dine · Reserve · Relax</span>
          <h1>Your table,<br />ready when you are.</h1>
          <p>Book a table, track your reservations and keep your dining preferences in one place.</p>
          <ul className="login-points">
            <li><CheckCircle2 size={17} /> Book a table in seconds</li>
            <li><CheckCircle2 size={17} /> See your reservation status live</li>
            <li><CheckCircle2 size={17} /> Cancel a pending booking yourself</li>
          </ul>
        </div>

        <div className="login-photo" role="img" aria-label="Biryani served at Amber Cutlery" />
      </section>

      <section className="login-form-panel">
        <div className="login-card">
          <div className="login-tabs" role="tablist" aria-label="Account type">
            <button type="button" role="tab" aria-selected={role === 'customer'}
              className={role === 'customer' ? 'active' : ''} onClick={() => pickRole('customer')}>
              <UserRound size={17} /> Customer
            </button>
            <button type="button" role="tab" aria-selected={role === 'admin'}
              className={role === 'admin' ? 'active' : ''} onClick={() => pickRole('admin')}>
              <ShieldCheck size={17} /> Admin
            </button>
          </div>

          <header className="login-heading">
            <h2>{heading}</h2>
            <p>{subheading}</p>
          </header>

          <form onSubmit={submit}>
            {role === 'admin' ? (
              <div className="login-fields">
                <label className="field">
                  <span>Username</span>
                  <input autoComplete="username" placeholder="admin" value={form.username}
                    onChange={e => change('username', e.target.value)} required />
                </label>
                <label className="field">
                  <span>Password</span>
                  <input type="password" autoComplete="current-password" placeholder="••••••••"
                    value={form.password} onChange={e => change('password', e.target.value)} required />
                </label>
              </div>
            ) : mode === 'login' ? (
              <div className="login-fields">
                <label className="field">
                  <span>Phone number</span>
                  <input inputMode="numeric" maxLength={10} autoComplete="tel" placeholder="10-digit phone"
                    value={form.phone}
                    onChange={e => change('phone', e.target.value.replace(/\D/g, '').slice(0, 10))} required />
                </label>
                <label className="field">
                  <span>Password</span>
                  <input type="password" autoComplete="current-password" placeholder="••••••••"
                    value={form.password} onChange={e => change('password', e.target.value)} required />
                </label>
              </div>
            ) : (
              <div className="login-fields two-col">
                <label className="field">
                  <span>Full name</span>
                  <input autoComplete="name" placeholder="Asha Rao" value={form.full_name}
                    onChange={e => change('full_name', e.target.value)} required />
                </label>
                <label className="field">
                  <span>Phone number</span>
                  <input inputMode="numeric" maxLength={10} autoComplete="tel" placeholder="10-digit phone"
                    value={form.phone}
                    onChange={e => change('phone', e.target.value.replace(/\D/g, '').slice(0, 10))} required />
                </label>
                <label className="field">
                  <span>Email</span>
                  <input type="email" autoComplete="email" placeholder="name@example.com" value={form.email}
                    onChange={e => change('email', e.target.value)} required />
                </label>
                <label className="field">
                  <span>Preference</span>
                  <select value={form.preferences} onChange={e => change('preferences', e.target.value)} required>
                    {preferences.map(p => <option key={p} value={p}>{p}</option>)}
                  </select>
                </label>
                <label className="field">
                  <span>Password</span>
                  <input type="password" autoComplete="new-password" placeholder="At least 6 characters"
                    value={form.password} onChange={e => change('password', e.target.value)} required />
                </label>
                <label className="field">
                  <span>Confirm password</span>
                  <input type="password" autoComplete="new-password" placeholder="Repeat password"
                    value={form.confirm} onChange={e => change('confirm', e.target.value)} required />
                </label>
              </div>
            )}

            {error && <div className="receipt-msg bad" role="alert">{error}</div>}

            <button className="btn block login-submit" disabled={busy}>
              {role === 'admin'
                ? <><LockKeyhole size={16} /> {busy ? 'Signing in…' : 'Sign in as admin'}</>
                : mode === 'login'
                  ? <><LogIn size={16} /> {busy ? 'Signing in…' : 'Sign in'}</>
                  : <><UserPlus size={16} /> {busy ? 'Creating account…' : 'Create account'}</>}
              {!busy && <ArrowRight size={16} />}
            </button>
          </form>

          {role === 'customer' && (
            <p className="login-switch">
              {mode === 'login' ? 'New here?' : 'Already have an account?'}{' '}
              <button type="button" onClick={() => pickMode(mode === 'login' ? 'signup' : 'login')}>
                {mode === 'login' ? 'Create an account' : 'Sign in instead'}
              </button>
            </p>
          )}

          {role === 'admin' && (
            <div className="login-hint">
              <BadgeCheck size={17} />
              <span>Default demo login: <b>admin</b> / <b>admin123</b></span>
            </div>
          )}

          <div className="login-footnote">
            <Mail size={13} /> <Phone size={13} />
            <span>We only use your contact details for reservations.</span>
          </div>
        </div>
      </section>
    </div>
  );
}
