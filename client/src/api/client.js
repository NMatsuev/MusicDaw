const BASE = '/api';

// Идентификатор вкладки: сервер возвращает его в событиях, чтобы вкладка отличала свои сохранения от чужих
export const CLIENT_ID = (() => {
  try {
    let id = sessionStorage.getItem('clientId');
    if (!id) { id = crypto.randomUUID(); sessionStorage.setItem('clientId', id); }
    return id;
  } catch { return `tab-${Math.random().toString(36).slice(2, 12)}`; }
})();

const qs = (params) => {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params || {})) if (v !== undefined && v !== null && v !== '') sp.set(k, String(v));
  const s = sp.toString();
  return s ? `?${s}` : '';
};

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request(path, { method = 'GET', body, form, raw } = {}) {
  const headers = { 'X-Client-Id': CLIENT_ID };
  const token = localStorage.getItem('token');
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }

  let res;
  try {
    res = await fetch(BASE + path, { method, headers, body: payload });
  } catch {
    throw new ApiError(0, 'network', 'Нет связи с сервером');
  }
  if (res.status === 401 && token) window.dispatchEvent(new Event('auth:expired'));
  if (!res.ok) {
    let e;
    try { e = (await res.json()).error; } catch { /* тело не JSON */ }
    throw new ApiError(res.status, e?.code, e?.message || res.statusText);
  }
  if (raw) return res;
  return res.status === 204 ? null : res.json();
}

export const api = {
  register: (data) => request('/auth/register', { method: 'POST', body: data }),
  login: (data) => request('/auth/login', { method: 'POST', body: data }),
  listProjects: (params) => request(`/projects${qs(params)}`), // { q, sort, order }
  createProject: (name) => request('/projects', { method: 'POST', body: { name } }),
  getProject: (id) => request(`/projects/${id}`),
  saveProject: (id, doc) => request(`/projects/${id}`, { method: 'PUT', body: doc }),
  deleteProject: (id) => request(`/projects/${id}`, { method: 'DELETE' }),
  uploadSample(projectId, blob, { name, source, durationSec, sampleRate }) {
    const form = new FormData();
    form.append('source', source);
    form.append('durationSec', String(durationSec));
    if (sampleRate) form.append('sampleRate', String(sampleRate));
    form.append('file', blob, name); // поля данных — до файла
    return request(`/projects/${projectId}/samples`, { method: 'POST', form });
  },
  // ---- уведомления ----
  listNotifications: (params) => request(`/notifications${qs(params)}`),
  markNotificationRead: (id) => request(`/notifications/${id}/read`, { method: 'PATCH' }),
  markAllNotificationsRead: () => request('/notifications/read-all', { method: 'POST' }),
  deleteNotification: (id) => request(`/notifications/${id}`, { method: 'DELETE' }),
  clearNotifications: () => request('/notifications', { method: 'DELETE' }),
  // ---- внешние сервисы ----
  integrationsStatus: () => request('/integrations/status'),
  searchFreesound: (params) => request(`/integrations/freesound/search${qs(params)}`),
  importFreesound: (projectId, soundId) =>
    request(`/projects/${projectId}/samples/import`, { method: 'POST', body: { soundId } }),
  async fetchSample(id) {
    const res = await request(`/samples/${id}`, { raw: true });
    return res.arrayBuffer();
  },
};
