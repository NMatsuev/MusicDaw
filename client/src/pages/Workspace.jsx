import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, CLIENT_ID } from '../api/client.js';
import { engine } from '../audio/AudioEngine.js';
import { ProjectProvider, useProjectDispatch, useProjectRef, useProjectState } from '../context/ProjectContext.jsx';
import { LAYOUT_DEFAULTS, UiProvider, saveLayout, useUi } from '../context/UiContext.jsx';
import { usePlayback } from '../hooks/usePlayback.js';
import { useSave } from '../hooks/useSave.js';
import { TransportBar } from '../components/TransportBar.jsx';
import { Timeline } from '../components/Timeline.jsx';
import { PianoRoll } from '../components/PianoRoll.jsx';
import { NoteProperties } from '../components/NoteProperties.jsx';
import { SynthPanel } from '../components/SynthPanel.jsx';
import { EffectsPanel } from '../components/EffectsPanel.jsx';
import { SamplesLibrary } from '../components/SamplesLibrary.jsx';
import { FreesoundPanel } from '../components/FreesoundPanel.jsx';
import { Splitter } from '../components/Splitter.jsx';

const TABS = [['synth', 'Синтезатор'], ['effects', 'Эффекты'], ['samples', 'Файлы'], ['freesound', 'Freesound']];

function WorkspaceInner() {
  const { id } = useParams();
  const { project } = useProjectState();
  const dispatch = useProjectDispatch();
  const ref = useProjectRef();
  const { ui, setUi, uiRef, notify } = useUi();
  const { toggle } = usePlayback();
  const save = useSave();
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [error, setError] = useState('');
  const gridRef = useRef(null);

  useEffect(() => { saveLayout({ sideW: ui.sideW, pianoH: ui.pianoH, leftW: ui.leftW }); }, [ui.sideW, ui.pianoH, ui.leftW]);
  // связь аудио-движка с актуальной моделью и состоянием интерфейса
  useEffect(() => {
    engine.bind({
      getProject: () => ref.current.project,
      getLoop: () => (uiRef.current.loopOn ? uiRef.current.loopRange : null),
      isMetronome: () => uiRef.current.metronome,
      onStop: () => setUi({ playing: false }),
    });
    return () => engine.reset();
  }, [ref, uiRef, setUi]);

  // загрузка проекта (ФТ-5): модель в память, декодирование аудиофайлов, графы дорожек
  useEffect(() => {
    let alive = true;
    setStatus('loading');
    api.getProject(id)
      .then(async (doc) => {
        if (!alive) return;
        dispatch({ type: 'LOAD_PROJECT', project: doc });
        setUi({ selectedTrackId: doc.tracks[0]?.id ?? null, selectedNoteIds: [], selectedClipId: null });
        engine.syncProject(doc);
        setStatus('ready');
        await engine.ensureBuffers(doc);
        if (alive) setUi({ buffersRev: Date.now() }); // перерисовать формы волны
      })
      .catch((e) => { if (alive) { setError(e.message); setStatus('error'); } });
    return () => { alive = false; };
  }, [id, dispatch, setUi]);

  useEffect(() => { if (project) engine.syncProject(project); }, [project?.tracks]); // eslint-disable-line react-hooks/exhaustive-deps

  // горячие клавиши: Пробел — Play/Stop, Delete — удалить выделенные ноты или клип
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest?.('input, select, textarea, [contenteditable]')) return;
      if (e.code === 'Space') { e.preventDefault(); toggle(); return; }
      if (e.key !== 'Delete' && e.key !== 'Backspace') return;
      const u = uiRef.current;
      const p = ref.current.project;
      if (u.selectedNoteIds.length && u.selectedTrackId) {
        dispatch({ type: 'DELETE_NOTES', trackId: u.selectedTrackId, ids: u.selectedNoteIds });
        setUi({ selectedNoteIds: [] });
      } else if (u.selectedClipId && p.tracks.some((t) => t.clips.some((c) => c.id === u.selectedClipId))) {
        dispatch({ type: 'REMOVE_CLIP', clipId: u.selectedClipId });
        setUi({ selectedClipId: null });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggle, dispatch, ref, uiRef, setUi]);

  // WebSocket: тот же проект сохранён в другой вкладке или на другом устройстве
  useEffect(() => {
    const onSaved = (e) => {
      const m = e.detail;
      if (m.clientId === CLIENT_ID || String(m.projectId) !== String(ref.current.project?.id)) return;
      notify('Проект сохранён в другой вкладке или на другом устройстве. Если сохранить здесь, те изменения будут заменены.', 'warn');
    };
    window.addEventListener('daw:project-saved', onSaved);
    return () => window.removeEventListener('daw:project-saved', onSaved);
  }, [ref, notify]);

  // уведомления исчезают сами
  useEffect(() => {
    if (!ui.toast) return undefined;
    const t = setTimeout(() => setUi({ toast: null }), 5000);
    return () => clearTimeout(t);
  }, [ui.toast, setUi]);

  if (status === 'error') {
    return (
      <main className="auth"><div className="auth-card">
        <h1>Проект не открыт</h1>
        <p className="form-error">{error}</p>
        <Link className="btn primary wide" to="/projects">К списку проектов</Link>
      </div></main>
    );
  }
  if (status === 'loading' || !project) return <main className="auth"><p className="muted">Загрузка проекта…</p></main>;

  return (
    <div className="workspace">
      <TransportBar onSave={save} />
      <div className="ws-grid" ref={gridRef} style={{ '--side-w': `${ui.sideW}px`, '--piano-h': `${ui.pianoH}px` }}>
        <section className="ws-timeline" aria-label="Таймлайн"><Timeline /></section>
        <aside className="ws-side">
          <div className="tabs" role="tablist">
            {TABS.map(([k, l]) => (
              <button key={k} role="tab" aria-selected={ui.panel === k} className={ui.panel === k ? 'is-active' : ''} onClick={() => setUi({ panel: k })}>{l}</button>
            ))}
          </div>
          {ui.panel === 'synth' && <SynthPanel />}
          {ui.panel === 'effects' && <EffectsPanel />}
          {ui.panel === 'samples' && <SamplesLibrary />}
          {ui.panel === 'freesound' && <FreesoundPanel />}
        </aside>
        <section className="ws-piano" aria-label="Piano Roll">
          <NoteProperties />
          <PianoRoll />
        </section>
        <Splitter orientation="vertical" invert label="Ширина боковой панели" value={ui.sideW} min={220}
        getMax={() => Math.min(720, (gridRef.current?.clientWidth ?? 1200) - 360)}
        onChange={(v) => setUi({ sideW: v })} onReset={() => setUi({ sideW: LAYOUT_DEFAULTS.sideW })} className="ws-split-side" />
        <Splitter orientation="horizontal" invert label="Высота Piano Roll" value={ui.pianoH} min={150}
        getMax={() => (gridRef.current?.clientHeight ?? 700) - 140}
        onChange={(v) => setUi({ pianoH: v })} onReset={() => setUi({ pianoH: LAYOUT_DEFAULTS.pianoH })} className="ws-split-piano" />
      </div>
      {ui.toast && <div className={`toast ${ui.toast.kind}`} role="status" onClick={() => setUi({ toast: null })}>{ui.toast.text}</div>}
    </div>
  );
}

export default function Workspace() {
  return (
    <ProjectProvider>
      <UiProvider>
        <WorkspaceInner />
      </UiProvider>
    </ProjectProvider>
  );
}
