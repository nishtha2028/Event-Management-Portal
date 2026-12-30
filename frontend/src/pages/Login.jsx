import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../api';

export default function Login() {
  const { login, notice } = useAuth();
  const [form, setForm] = useState({ username: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(form.username.trim(), form.password);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-wrap">
      <form className="card login-card" onSubmit={submit}>
        <h1>Event Portal</h1>
        <p className="muted">Sign in to continue</p>

        {notice && <div className="alert alert-warn" role="alert">{notice}</div>}
        {error && <div className="alert alert-error" role="alert">{error}</div>}

        <label>
          Username
          <input value={form.username} onChange={set('username')} autoComplete="username" required minLength={3} autoFocus />
        </label>
        <label>
          Password
          <input type="password" value={form.password} onChange={set('password')} autoComplete="current-password" required minLength={6} />
        </label>
        <button className="btn btn-primary block" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>

        <div className="hint">
          Demo: <code>admin / Admin@123</code> · <code>alice / Alice@123</code> · <code>bob / Bob@1234</code>
        </div>
      </form>
    </div>
  );
}
