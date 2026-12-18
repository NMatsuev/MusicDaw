import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../api/client.js';
import { useAuth } from './AuthContext.jsx';

const NotificationCtx = createContext(null);
export const useNotifications = () => useContext(NotificationCtx);

const wsUrl = () => `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/api/ws`;
const TOAST_MS = 6000;
const MAX_RETRY_MS = 30000;

// Уведомления: список из REST API + мгновенная доставка через WebSocket.
// Соединение открывается после входа, при обрыве переподключается с нарастающей задержкой.
// Событие «проект сохранён в другой вкладке» (не сохраняется в БД) пересылается окну как DOM-событие.
export function NotificationProvider({ children }) {
  const { token, signOut } = useAuth();
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [toasts, setToasts] = useState([]);
  const [connected, setConnected] = useState(false);

  const dismissToast = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  const pushToast = useCallback((n) => {
    setToasts((t) => [...t.slice(-3), { id: n.id, title: n.title, body: n.body }]);
    setTimeout(() => dismissToast(n.id), TOAST_MS);
  }, [dismissToast]);

  const reload = useCallback(async () => {
    try {
      const r = await api.listNotifications({ limit: 30 });
      setItems(r.items);
      setUnread(r.unread);
    } catch { /* список обновится при следующем событии */ }
  }, []);

  useEffect(() => {
    if (!token) { setItems([]); setUnread(0); setToasts([]); setConnected(false); return undefined; }
    let stopped = false; // локальный флаг: закрытие старого сокета не должно влиять на новое соединение
    let ws; let retry = 0; let timer;

    const connect = () => {
      ws = new WebSocket(wsUrl());
      ws.onopen = () => ws.send(JSON.stringify({ type: 'auth', token }));
      ws.onmessage = (ev) => {
        let msg;
        try { msg = JSON.parse(ev.data); } catch { return; }
        if (msg.type === 'ready') { retry = 0; setConnected(true); reload(); } // reload: догрузить пропущенное за время обрыва
        else if (msg.type === 'notification') {
          setItems((list) => [msg.notification, ...list.filter((x) => x.id !== msg.notification.id)].slice(0, 30));
          setUnread((n) => n + 1);
          pushToast(msg.notification);
        } else if (msg.type === 'project_saved') {
          window.dispatchEvent(new CustomEvent('daw:project-saved', { detail: msg }));
        }
      };
      ws.onclose = (ev) => {
        if (stopped) return;
        setConnected(false);
        if (ev.code === 4001) { signOut(); return; } // токен недействителен
        retry += 1;
        timer = setTimeout(connect, Math.min(1000 * 2 ** retry, MAX_RETRY_MS));
      };
      ws.onerror = () => ws.close();
    };

    reload();
    connect();
    return () => { stopped = true; clearTimeout(timer); ws?.close(); };
  }, [token, reload, pushToast, signOut]);

  const markRead = useCallback(async (id) => {
    const n = items.find((x) => x.id === id);
    if (!n || n.isRead) return;
    setItems((l) => l.map((x) => (x.id === id ? { ...x, isRead: true } : x)));
    setUnread((c) => Math.max(0, c - 1));
    try { await api.markNotificationRead(id); } catch { reload(); }
  }, [items, reload]);

  const markAllRead = useCallback(async () => {
    setItems((l) => l.map((x) => ({ ...x, isRead: true })));
    setUnread(0);
    try { await api.markAllNotificationsRead(); } catch { reload(); }
  }, [reload]);

  const remove = useCallback(async (id) => {
    const n = items.find((x) => x.id === id);
    setItems((l) => l.filter((x) => x.id !== id));
    if (n && !n.isRead) setUnread((c) => Math.max(0, c - 1));
    try { await api.deleteNotification(id); } catch { reload(); }
  }, [items, reload]);

  const clear = useCallback(async () => {
    setItems([]); setUnread(0);
    try { await api.clearNotifications(); } catch { reload(); }
  }, [reload]);

  const value = useMemo(
    () => ({ items, unread, toasts, connected, markRead, markAllRead, remove, clear, dismissToast }),
    [items, unread, toasts, connected, markRead, markAllRead, remove, clear, dismissToast],
  );
  return <NotificationCtx.Provider value={value}>{children}</NotificationCtx.Provider>;
}
