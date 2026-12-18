// Тесты интерфейса (jsdom): поиск и сортировка проектов и файлов, уведомления по WebSocket, панель Freesound.
// Запуск: npm test. Сервер и аудио-движок подменены заглушками.
import React, { useEffect } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, act, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../src/api/client.js', () => {
  const api = {
    listProjects: vi.fn(), listNotifications: vi.fn(), markNotificationRead: vi.fn(), markAllNotificationsRead: vi.fn(),
    deleteNotification: vi.fn(), clearNotifications: vi.fn(), integrationsStatus: vi.fn(), searchFreesound: vi.fn(),
    importFreesound: vi.fn(), fetchSample: vi.fn(), createProject: vi.fn(), deleteProject: vi.fn(),
  };
  return { api, CLIENT_ID: 'tab-test-0001', ApiError: class extends Error {} };
});
vi.mock('../src/audio/AudioEngine.js', () => ({
  engine: { buffers: new Map(), decode: vi.fn(async () => ({ duration: 1.5 })), getTick: () => 0 },
}));

import { api } from '../src/api/client.js';
import { AuthProvider } from '../src/context/AuthContext.jsx';
import { NotificationProvider } from '../src/context/NotificationContext.jsx';
import { LiveToasts } from '../src/components/NotificationBell.jsx';
import ProjectsPage from '../src/pages/ProjectsPage.jsx';

class FakeWS {
  static instances = [];
  constructor(url) { this.url = url; this.sent = []; FakeWS.instances.push(this); setTimeout(() => this.onopen?.(), 0); }
  send(d) { this.sent.push(JSON.parse(d)); }
  close() { this.onclose?.({ code: 1000 }); }
  emit(obj) { this.onmessage?.({ data: JSON.stringify(obj) }); }
}

const wrap = (ui) => render(
  <MemoryRouter><AuthProvider><NotificationProvider><LiveToasts />{ui}</NotificationProvider></AuthProvider></MemoryRouter>,
);

beforeEach(() => {
  localStorage.setItem('token', 'tok'); localStorage.setItem('user', JSON.stringify({ id: 1, login: 'u' }));
  FakeWS.instances = []; globalThis.WebSocket = FakeWS;
  api.listNotifications.mockResolvedValue({ items: [], unread: 0 });
  api.listProjects.mockResolvedValue([{ id: 1, name: 'Demo', bpm: 120, timeSignature: '4/4', tracksCount: 1, notesCount: 0, updatedAt: new Date().toISOString() }]);
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('ProjectsPage: поиск и сортировка', () => {
  it('отправляет q/sort/order на сервер и показывает пустую выдачу', async () => {
    wrap(<ProjectsPage />);
    await waitFor(() => expect(api.listProjects).toHaveBeenCalledWith({ q: '', sort: 'updated', order: 'desc' }));
    expect(await screen.findByText('Demo')).toBeTruthy();

    api.listProjects.mockResolvedValue([]);
    fireEvent.change(screen.getByPlaceholderText('Поиск по названию…'), { target: { value: ' zzz ' } });
    await waitFor(() => expect(api.listProjects).toHaveBeenLastCalledWith({ q: 'zzz', sort: 'updated', order: 'desc' }), { timeout: 2000 });
    expect(await screen.findByText(/ничего не найдено/)).toBeTruthy();

    fireEvent.change(screen.getByDisplayValue('Дате изменения'), { target: { value: 'name' } });
    await waitFor(() => expect(api.listProjects).toHaveBeenLastCalledWith({ q: 'zzz', sort: 'name', order: 'asc' }));
    fireEvent.click(screen.getByLabelText('Порядок: по возрастанию'));
    await waitFor(() => expect(api.listProjects).toHaveBeenLastCalledWith({ q: 'zzz', sort: 'name', order: 'desc' }));
  });
});

describe('Уведомления по WebSocket', () => {
  it('авторизация сокета, бейдж, всплывающее уведомление и событие project_saved', async () => {
    wrap(<ProjectsPage />);
    await waitFor(() => expect(FakeWS.instances.length).toBe(1));
    const ws = FakeWS.instances[0];
    expect(ws.url).toMatch(/^ws:\/\/.*\/api\/ws$/);
    await waitFor(() => expect(ws.sent[0]).toEqual({ type: 'auth', token: 'tok' }));

    const saved = vi.fn(); window.addEventListener('daw:project-saved', saved);
    api.listNotifications.mockResolvedValue({ items: [{ id: 5, type: 'welcome', title: 'Привет', body: 'b', isRead: false, createdAt: new Date().toISOString() }], unread: 1 });
    act(() => ws.emit({ type: 'ready' }));
    await waitFor(() => expect(screen.getByLabelText(/непрочитанных: 1/)).toBeTruthy());

    act(() => ws.emit({ type: 'notification', notification: { id: 6, type: 'project_created', title: 'Проект создан', body: '«X»', isRead: false, createdAt: new Date().toISOString() } }));
    expect(await screen.findByText('Проект создан')).toBeTruthy(); // всплывающее
    expect(screen.getByLabelText(/непрочитанных: 2/)).toBeTruthy();

    act(() => ws.emit({ type: 'project_saved', projectId: 3, clientId: 'other' }));
    expect(saved).toHaveBeenCalledTimes(1);

    // прочитать всё
    fireEvent.click(screen.getByLabelText(/непрочитанных: 2/));
    api.markAllNotificationsRead.mockResolvedValue(null);
    fireEvent.click(screen.getByText('Прочитать все'));
    await waitFor(() => expect(screen.queryByLabelText(/непрочитанных/)).toBeNull());
    expect(api.markAllNotificationsRead).toHaveBeenCalled();
  });

  it('переподключается после обрыва', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    wrap(<ProjectsPage />);
    await waitFor(() => expect(FakeWS.instances.length).toBe(1));
    act(() => FakeWS.instances[0].onclose({ code: 1006 }));
    await act(async () => { await vi.advanceTimersByTimeAsync(2500); });
    expect(FakeWS.instances.length).toBe(2);
    vi.useRealTimers();
  });
});

import { ProjectProvider, useProjectDispatch, useProjectState } from '../src/context/ProjectContext.jsx';
import { UiProvider } from '../src/context/UiContext.jsx';
import { FreesoundPanel } from '../src/components/FreesoundPanel.jsx';
import { SamplesLibrary } from '../src/components/SamplesLibrary.jsx';

function Boot({ children, files = [] }) {
  const d = useProjectDispatch(); const { project } = useProjectState();
  useEffect(() => { d({ type: 'LOAD_PROJECT', project: { id: 7, name: 'P', bpm: 120, timeSignature: { numerator: 4, denominator: 4 }, lengthBars: 8, audioFiles: files, tracks: [] } }); }, [d]);
  return project ? children : null;
}
const wrapWs = (ui, files) => render(<ProjectProvider><UiProvider><Boot files={files}>{ui}</Boot></UiProvider></ProjectProvider>);

describe('FreesoundPanel', () => {
  it('без ключа показывает подсказку', async () => {
    api.integrationsStatus.mockResolvedValue({ freesound: false });
    wrapWs(<FreesoundPanel />);
    expect(await screen.findByText(/не подключён/)).toBeTruthy();
  });
  it('поиск, сортировка, импорт в библиотеку', async () => {
    api.integrationsStatus.mockResolvedValue({ freesound: true });
    api.searchFreesound.mockResolvedValue({ total: 1, page: 1, hasNext: true, items: [{ id: 11, name: 'kick', author: 'dj', durationSec: 1.5, license: 'https://creativecommons.org/licenses/by/4.0/', previewUrl: 'https://cdn.freesound.org/p.mp3', pageUrl: 'https://freesound.org/s/11/' }] });
    api.importFreesound.mockResolvedValue({ id: 99, name: 'kick — dj (Freesound)', durationSec: 1.5, source: 'upload' });
    api.fetchSample.mockResolvedValue(new ArrayBuffer(4));
    wrapWs(<><FreesoundPanel /><SamplesLibrary /></>);
    const input = await screen.findByLabelText('Поиск звуков на Freesound');
    fireEvent.change(input, { target: { value: 'kick' } });
    fireEvent.click(screen.getByText('Найти'));
    await waitFor(() => expect(api.searchFreesound).toHaveBeenCalledWith({ q: 'kick', page: 1, sort: 'score' }));
    expect(await screen.findByText(/CC BY 4.0/)).toBeTruthy();
    fireEvent.change(screen.getByDisplayValue('Релевантность'), { target: { value: 'downloads_desc' } });
    await waitFor(() => expect(api.searchFreesound).toHaveBeenLastCalledWith({ q: 'kick', page: 1, sort: 'downloads_desc' }));
    fireEvent.click(screen.getByLabelText('Добавить «kick» в проект'));
    await waitFor(() => expect(api.importFreesound).toHaveBeenCalledWith(7, 11));
    expect(await screen.findByText('kick — dj (Freesound)')).toBeTruthy(); // появился в библиотеке файлов
  });
});

describe('SamplesLibrary: поиск и сортировка файлов', () => {
  it('фильтрует по названию и сортирует', async () => {
    const files = [{ id: 1, name: 'snare.wav', durationSec: 2, source: 'upload' }, { id: 2, name: 'Kick.wav', durationSec: 9, source: 'upload' }, { id: 3, name: 'hat.wav', durationSec: 1, source: 'upload' }];
    const { container } = wrapWs(<SamplesLibrary />, files);
    const names = () => [...container.querySelectorAll('.files .file-name')].map((e) => e.textContent);
    await screen.findByLabelText('Поиск среди файлов проекта');
    expect(names()).toEqual(['snare.wav', 'Kick.wav', 'hat.wav']);
    fireEvent.change(screen.getByLabelText('Сортировка файлов'), { target: { value: 'name' } });
    expect(names()).toEqual(['hat.wav', 'Kick.wav', 'snare.wav']);
    fireEvent.change(screen.getByLabelText('Сортировка файлов'), { target: { value: 'duration' } });
    fireEvent.click(screen.getByLabelText('По возрастанию'));
    expect(names()).toEqual(['Kick.wav', 'snare.wav', 'hat.wav']);
    fireEvent.change(screen.getByLabelText('Поиск среди файлов проекта'), { target: { value: 'KICK' } });
    expect(names()).toEqual(['Kick.wav']);
    fireEvent.change(screen.getByLabelText('Поиск среди файлов проекта'), { target: { value: 'zzz' } });
    expect(await screen.findByText(/нет подходящих/)).toBeTruthy();
  });
});
