import { useEffect, useRef, useState } from 'react';
import { useNotifications } from '../context/NotificationContext.jsx';

const ICONS = { welcome: '👋', project_created: '🎼', project_deleted: '🗑', sample_imported: '🎧', system: 'ℹ️' };
const fmt = (s) => new Date(s).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

// Колокольчик со счётчиком непрочитанных и выпадающим списком уведомлений
export function NotificationBell() {
  const { items, unread, connected, markRead, markAllRead, remove, clear } = useNotifications();
  const [open, setOpen] = useState(false);
  const box = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <div className="bell" ref={box}>
      <button className="btn icon ghost bell-btn" onClick={() => setOpen(!open)} aria-haspopup="true" aria-expanded={open}
        aria-label={unread ? `Уведомления, непрочитанных: ${unread}` : 'Уведомления'} title={connected ? 'Уведомления' : 'Уведомления (нет связи, переподключение…)'}>
        🔔
        {unread > 0 && <span className="bell-badge">{unread > 99 ? '99+' : unread}</span>}
        <span className={`bell-dot ${connected ? 'on' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <div className="bell-menu" role="dialog" aria-label="Список уведомлений">
          <div className="bell-head">
            <strong>Уведомления</strong>
            <span className="row">
              <button className="chip ghost" onClick={markAllRead} disabled={!unread}>Прочитать все</button>
              <button className="chip ghost" onClick={clear} disabled={!items.length}>Очистить</button>
            </span>
          </div>
          {!items.length && <p className="muted bell-empty">Пока ничего нового.</p>}
          <ul className="bell-list">
            {items.map((n) => (
              <li key={n.id} className={n.isRead ? '' : 'is-unread'}>
                <button className="bell-item" onClick={() => markRead(n.id)}>
                  <span className="bell-ico" aria-hidden="true">{ICONS[n.type] || 'ℹ️'}</span>
                  <span className="bell-text">
                    <b>{n.title}</b>
                    {n.body && <span className="muted">{n.body}</span>}
                    <span className="muted">{fmt(n.createdAt)}</span>
                  </span>
                </button>
                <button className="chip ghost" onClick={() => remove(n.id)} aria-label="Удалить уведомление" title="Удалить">✕</button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// Всплывающие уведомления, пришедшие по WebSocket
export function LiveToasts() {
  const { toasts, dismissToast } = useNotifications();
  if (!toasts.length) return null;
  return (
    <div className="live-toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="live-toast" onClick={() => dismissToast(t.id)}>
          <b>{t.title}</b>
          {t.body && <span>{t.body}</span>}
        </div>
      ))}
    </div>
  );
}
