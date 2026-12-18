import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { NotificationBell } from '../components/NotificationBell.jsx';

const SORTS = [
  ['updated', 'Дате изменения'], ['created', 'Дате создания'], ['name', 'Названию'],
  ['bpm', 'Темпу (BPM)'], ['tracks', 'Числу дорожек'], ['notes', 'Числу нот'],
];
const DEFAULT_ORDER = { updated: 'desc', created: 'desc', name: 'asc', bpm: 'desc', tracks: 'desc', notes: 'desc' };

const fmtDate = (s) => new Date(s).toLocaleString('ru-RU', { dateStyle: 'medium', timeStyle: 'short' });

// Личный кабинет: список проектов с поиском и сортировкой, создание (ФТ-3), открытие (ФТ-5), удаление (ФТ-6)
export default function ProjectsPage() {
  const { user, signOut } = useAuth();
  const nav = useNavigate();
  const [projects, setProjects] = useState(null);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [toDelete, setToDelete] = useState(null);
  const [busy, setBusy] = useState(false);

  const [search, setSearch] = useState('');   // то, что набрано в поле
  const [q, setQ] = useState('');               // то, что отправляется на сервер (после паузы в наборе)
  const [sort, setSort] = useState('updated');
  const [order, setOrder] = useState('desc');
  const reqId = useRef(0);

  useEffect(() => { const t = setTimeout(() => setQ(search.trim()), 300); return () => clearTimeout(t); }, [search]);

  // поиск и сортировка выполняются на сервере; устаревшие ответы отбрасываются
  const load = () => {
    const id = ++reqId.current;
    return api.listProjects({ q, sort, order })
      .then((list) => { if (id === reqId.current) { setProjects(list); setError(''); } })
      .catch((e) => { if (id === reqId.current) setError(e.message); });
  };
  useEffect(() => { load(); }, [q, sort, order]); // eslint-disable-line react-hooks/exhaustive-deps

  const changeSort = (value) => { setSort(value); setOrder(DEFAULT_ORDER[value]); };
  const filtered = q !== '';

  async function create(e) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      const doc = await api.createProject(name.trim());
      nav(`/projects/${doc.id}`);
    } catch (err) { setError(err.message); setBusy(false); }
  }

  async function remove() {
    setBusy(true);
    try { await api.deleteProject(toDelete.id); setToDelete(null); await load(); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return (
    <main className="projects">
      <header className="projects-head">
        <div>
          <h1>Мои проекты</h1>
          <p className="muted">{user?.login}</p>
        </div>
        <div className="row head-actions">
          <NotificationBell />
          <button className="btn primary" onClick={() => { setName(''); setCreating(true); }}>Создать проект</button>
          <button className="btn ghost" onClick={signOut}>Выйти</button>
        </div>
      </header>

      <div className="toolbar" role="search">
        <label className="search">
          <span className="sr-only">Поиск проектов по названию</span>
          <input type="search" placeholder="Поиск по названию…" value={search} maxLength={100}
            onChange={(e) => setSearch(e.target.value)} />
        </label>
        <label className="field inline">Сортировать по
          <select value={sort} onChange={(e) => changeSort(e.target.value)}>
            {SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        <button className="btn icon" onClick={() => setOrder(order === 'asc' ? 'desc' : 'asc')}
          title={order === 'asc' ? 'По возрастанию' : 'По убыванию'}
          aria-label={order === 'asc' ? 'Порядок: по возрастанию' : 'Порядок: по убыванию'}>
          {order === 'asc' ? '↑' : '↓'}
        </button>
      </div>

      {error && <p className="form-error" role="alert">{error}</p>}
      {projects === null && !error && <p className="muted">Загрузка…</p>}
      {projects?.length === 0 && (
        <div className="empty">
          {filtered ? (
            <>
              <p>По запросу «{q}» ничего не найдено.</p>
              <button className="btn small" onClick={() => setSearch('')}>Сбросить поиск</button>
            </>
          ) : (
            <>
              <p>Проектов пока нет.</p>
              <p className="muted">Создайте первый: пустая дорожка и синтезатор будут готовы сразу.</p>
            </>
          )}
        </div>
      )}
      {projects?.length > 0 && (
        <table className="project-table">
          <caption className="sr-only">Список проектов</caption>
          <thead>
            <tr><th>Название</th><th>Темп</th><th>Размер</th><th>Дорожек</th><th>Нот</th><th>Изменён</th><th /></tr>
          </thead>
          <tbody>
            {projects.map((p) => (
              <tr key={p.id}>
                <td data-label="Название" className="cell-name"><Link to={`/projects/${p.id}`}>{p.name}</Link></td>
                <td data-label="Темп">{p.bpm}</td><td data-label="Размер">{p.timeSignature}</td>
                <td data-label="Дорожек">{p.tracksCount}</td><td data-label="Нот">{p.notesCount}</td>
                <td data-label="Изменён">{fmtDate(p.updatedAt)}</td>
                <td className="right">
                  <button className="chip ghost" title="Удалить проект" aria-label={`Удалить проект ${p.name}`} onClick={() => setToDelete(p)}>🗑</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {creating && (
        <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && !busy && setCreating(false)}>
          <form className="modal" onSubmit={create} role="dialog" aria-modal="true" aria-label="Новый проект">
            <h2>Новый проект</h2>
            <label className="field">Название
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required autoFocus />
            </label>
            <div className="modal-actions">
              <button type="button" className="btn ghost" onClick={() => setCreating(false)} disabled={busy}>Отмена</button>
              <button className="btn primary" disabled={busy || !name.trim()}>Создать</button>
            </div>
          </form>
        </div>
      )}

      {toDelete && (
        <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && !busy && setToDelete(null)}>
          <div className="modal" role="alertdialog" aria-modal="true" aria-label="Удаление проекта">
            <h2>Удалить проект?</h2>
            <p>«{toDelete.name}» будет удалён вместе с дорожками, нотами и загруженными аудиофайлами. Это действие нельзя отменить.</p>
            <div className="modal-actions">
              <button className="btn ghost" onClick={() => setToDelete(null)} disabled={busy}>Отмена</button>
              <button className="btn danger" onClick={remove} disabled={busy}>Удалить</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
