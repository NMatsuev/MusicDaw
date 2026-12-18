import { useProjectDispatch, useProjectState } from '../context/ProjectContext.jsx';
import { useUi } from '../context/UiContext.jsx';
import { clamp } from '../utils/ticks.js';

const SNAPS = [
  { v: 480, l: '1/4' }, { v: 240, l: '1/8' }, { v: 120, l: '1/16' }, { v: 60, l: '1/32' },
];

// Свойства выделенных нот: Velocity, шаг привязки, квантизация
export function NoteProperties() {
  const { project } = useProjectState();
  const dispatch = useProjectDispatch();
  const { ui, setUi } = useUi();
  const track = project.tracks.find((t) => t.id === ui.selectedTrackId && t.type === 'midi');
  const selected = track ? track.notes.filter((n) => ui.selectedNoteIds.includes(n.id)) : [];
  const vel = selected.length ? Math.round(selected.reduce((s, n) => s + n.velocity, 0) / selected.length) : '';

  const setVelocity = (value) => {
    const v = clamp(Math.round(Number(value)), 1, 127);
    if (!selected.length || Number.isNaN(v)) return;
    dispatch({ type: 'UPDATE_NOTES', trackId: track.id, updates: selected.map((n) => ({ id: n.id, velocity: v })) });
  };

  return (
    <div className="note-props">
      <label className="field inline">
        Привязка
        <select value={ui.snap} onChange={(e) => setUi({ snap: Number(e.target.value) })}>
          {SNAPS.map((s) => <option key={s.v} value={s.v}>{s.l}</option>)}
        </select>
      </label>
      <label className="field inline">
        Velocity
        <input type="number" min="1" max="127" value={vel} disabled={!selected.length}
          onChange={(e) => setVelocity(e.target.value)} />
      </label>
      <button className="btn small" disabled={!track} onClick={() => dispatch({
        type: 'QUANTIZE_NOTES', trackId: track.id, ids: ui.selectedNoteIds, step: ui.snap,
      })}>
        Квантизовать {selected.length ? `(${selected.length})` : '(все)'}
      </button>
      <span className="muted">
        Клик — нота · правая кнопка — удалить · Shift — выделение · Ctrl + колесо — масштаб
      </span>
    </div>
  );
}
