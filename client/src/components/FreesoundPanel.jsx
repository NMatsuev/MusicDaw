import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { engine } from '../audio/AudioEngine.js';
import { useProjectDispatch, useProjectState } from '../context/ProjectContext.jsx';
import { useUi } from '../context/UiContext.jsx';
import { fmtTime } from '../utils/ticks.js';

const SORTS = [
  ['score', 'Релевантность'], ['downloads_desc', 'Популярные'], ['rating_desc', 'Лучшие по оценкам'],
  ['created_desc', 'Новые'], ['duration_asc', 'Короткие'], ['duration_desc', 'Длинные'],
];

// «https://creativecommons.org/licenses/by-nc/4.0/» -> «CC BY-NC 4.0»
function licenseLabel(url = '') {
  if (/publicdomain\/zero/.test(url)) return 'CC0';
  const m = url.match(/licenses\/([\w-]+)\/([\d.]+)/);
  return m ? `CC ${m[1].toUpperCase()} ${m[2]}` : 'Лицензия';
}

// Поиск звуков во внешнем каталоге Freesound и импорт найденного в библиотеку проекта
export function FreesoundPanel() {
  const { project } = useProjectState();
  const dispatch = useProjectDispatch();
  const { notify } = useUi();
  const [enabled, setEnabled] = useState(null); // null — проверяется
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('score');
  const [res, setRes] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(null);

  useEffect(() => { api.integrationsStatus().then((s) => setEnabled(s.freesound)).catch(() => setEnabled(false)); }, []);

  async function search(nextPage = 1, nextSort = sort) {
    if (!q.trim()) return;
    setLoading(true);
    try {
      const r = await api.searchFreesound({ q: q.trim(), page: nextPage, sort: nextSort });
      setRes(r);
      setPage(nextPage);
    } catch (err) { notify(`Поиск не выполнен: ${err.message}`); }
    finally { setLoading(false); }
  }

  async function addToProject(item) {
    setImporting(item.id);
    try {
      const meta = await api.importFreesound(project.id, item.id);
      const buf = await engine.decode(await api.fetchSample(meta.id));
      engine.buffers.set(meta.id, buf);
      dispatch({ type: 'ADD_FILE', file: { id: meta.id, name: meta.name, durationSec: buf.duration, source: meta.source } });
      notify(`«${item.name}» добавлен во вкладку «Файлы»`, 'info');
    } catch (err) { notify(`Не удалось импортировать звук: ${err.message}`); }
    finally { setImporting(null); }
  }

  const onlyOnePlays = (e) => document.querySelectorAll('.fs-results audio').forEach((a) => { if (a !== e.target) a.pause(); });

  if (enabled === null) return <div className="panel-body"><p className="muted">Проверка подключения…</p></div>;
  if (!enabled) {
    return (
      <div className="panel-body">
        <p>Поиск звуков Freesound не подключён.</p>
        <p className="muted">Администратору нужно задать ключ API в переменной окружения FREESOUND_API_KEY и перезапустить сервер.</p>
      </div>
    );
  }

  return (
    <div className="panel-body">
      <form className="fs-form" onSubmit={(e) => { e.preventDefault(); search(1); }} role="search">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Например: kick, rain, vocal…"
          maxLength={100} aria-label="Поиск звуков на Freesound" />
        <button className="btn small primary" disabled={loading || !q.trim()}>{loading ? '…' : 'Найти'}</button>
      </form>
      <label className="field inline fs-sort">Сортировка
        <select value={sort} onChange={(e) => { setSort(e.target.value); if (res) search(1, e.target.value); }}>
          {SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </label>

      {res && !res.items.length && <p className="muted">Ничего не найдено (ищутся звуки до 30 секунд).</p>}
      <ul className="files fs-results">
        {res?.items.map((it) => (
          <li key={it.id} className="fs-item" draggable={false}>
            <div className="fs-head">
              <span className="file-name" title={it.name}>{it.name}</span>
              <span className="muted">{fmtTime(it.durationSec)}</span>
              <button className="chip" onClick={() => addToProject(it)} disabled={importing !== null}
                title="Добавить в библиотеку проекта" aria-label={`Добавить «${it.name}» в проект`}>
                {importing === it.id ? '…' : '+'}
              </button>
            </div>
            <audio controls preload="none" src={it.previewUrl} onPlay={onlyOnePlays} />
            <span className="muted">{it.author} · {licenseLabel(it.license)} · <a href={it.pageUrl} target="_blank" rel="noreferrer noopener">Freesound ↗</a></span>
          </li>
        ))}
      </ul>
      {res && (page > 1 || res.hasNext) && (
        <div className="row fs-pager">
          <button className="btn small" disabled={loading || page <= 1} onClick={() => search(page - 1)}>‹ Назад</button>
          <span className="muted">стр. {page}</span>
          <button className="btn small" disabled={loading || !res.hasNext} onClick={() => search(page + 1)}>Далее ›</button>
        </div>
      )}
      <p className="muted">Звуки предоставлены сервисом Freesound под лицензиями Creative Commons; автор и источник сохраняются в названии файла.</p>
    </div>
  );
}
