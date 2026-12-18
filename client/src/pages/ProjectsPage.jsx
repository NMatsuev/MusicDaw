import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

const fmtDate = (s) => new Date(s).toLocaleString('ru-RU', { dateStyle: 'medium', timeStyle: 'short' });

// Личный кабинет: список проектов, создание (ФТ-3), открытие (ФТ-5), удаление (ФТ-6)
export default function ProjectsPage() {
  const { user, signOut } = useAuth();
  const nav = useNavigate();
  const [projects, setProjects] = useState(null);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [toDelete, setToDelete] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api.listProjects().then(setProjects).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);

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
        <div className="row">
          <button className="btn primary" onClick={() => { setName(''); setCreating(true); }}>Создать проект</button>
          <button className="btn ghost" onClick={signOut}>Выйти</button>
        </div>
      </header>

      {error && <p className="form-error" role="alert">{error}</p>}
      {projects === null && !error && <p className="muted">Загрузка…</p>}
      {projects?.length === 0 && (
        <div className="empty">
          <p>Проектов пока нет.</p>
          <p className="muted">Создайте первый: пустая дорожка и синтезатор будут готовы сразу.</p>
        </div>
      )}
      {projects?.length > 0 && (
        <table className="project-table">
          <thead>
            <tr><th>Название</th><th>Темп</th><th>Размер</th><th>Дорожек</th><th>Нот</th><th>Изменён</th><th /></tr>
          </thead>
          <tbody>
            {projects.map((p) => (
              <tr key={p.id}>
                <td><Link to={`/projects/${p.id}`}>{p.name}</Link></td>
                <td>{p.bpm}</td><td>{p.timeSignature}</td><td>{p.tracksCount}</td><td>{p.notesCount}</td>
                <td>{fmtDate(p.updatedAt)}</td>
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
