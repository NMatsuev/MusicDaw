import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

const passwordError = (p) => {
  if (p.length < 8) return 'Пароль должен содержать не менее 8 символов';
  if (!/[a-zа-яё]/.test(p) || !/[A-ZА-ЯЁ]/.test(p)) return 'Добавьте строчные и заглавные буквы';
  return '';
};

// Формы регистрации и входа (ФТ-1, ФТ-2)
export default function AuthPage({ mode }) {
  const isRegister = mode === 'register';
  const { token, signIn } = useAuth();
  const nav = useNavigate();
  const [form, setForm] = useState({ login: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (token) return <Navigate to="/projects" replace />;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (isRegister) {
      const pe = passwordError(form.password);
      if (pe) { setError(pe); return; }
    }
    setBusy(true);
    try {
      const data = isRegister ? await api.register(form) : await api.login({ login: form.login, password: form.password });
      signIn(data); // после регистрации пользователь сразу авторизован
      nav('/projects', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally { setBusy(false); }
  }

  return (
    <main className="auth">
      <form className="auth-card" onSubmit={submit}>
        <h1>{isRegister ? 'Создать аккаунт' : 'Вход в студию'}</h1>
        <p className="muted">Музыкальные проекты хранятся в вашем аккаунте и доступны с любого устройства.</p>
        <label className="field">{isRegister ? 'Логин' : 'Логин или e-mail'}
          <input value={form.login} onChange={set('login')} required minLength={isRegister ? 3 : 1} maxLength={255} autoComplete="username" autoFocus />
        </label>
        {isRegister && (
          <label className="field">E-mail
            <input type="email" value={form.email} onChange={set('email')} required autoComplete="email" />
          </label>
        )}
        <label className="field">Пароль
          <input type="password" value={form.password} onChange={set('password')} required autoComplete={isRegister ? 'new-password' : 'current-password'} />
        </label>
        {isRegister && <p className="hint">Не менее 8 символов, строчные и заглавные буквы.</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="btn primary wide" disabled={busy}>{busy ? 'Подождите…' : isRegister ? 'Зарегистрироваться' : 'Войти'}</button>
        <p className="auth-switch">
          {isRegister ? <>Уже есть аккаунт? <Link to="/login">Войти</Link></> : <>Нет аккаунта? <Link to="/register">Зарегистрироваться</Link></>}
        </p>
      </form>
    </main>
  );
}
