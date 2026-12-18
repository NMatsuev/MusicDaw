import { useState } from 'react';
import { EFFECT_DEFS } from '../audio/effectDefs.js';
import { Slider } from './Slider.jsx';
import { useProjectDispatch, useProjectState } from '../context/ProjectContext.jsx';
import { useUi } from '../context/UiContext.jsx';
import { createEffect } from '../utils/model.js';

// Цепочка эффектов дорожки: добавление, включение, порядок, параметры
export function EffectsPanel() {
  const { project } = useProjectState();
  const dispatch = useProjectDispatch();
  const { ui } = useUi();
  const [type, setType] = useState('reverb');
  const track = project.tracks.find((t) => t.id === ui.selectedTrackId);
  if (!track) return <p className="empty-hint static">Выберите дорожку</p>;

  return (
    <div className="panel-body">
      <div className="row">
        <select value={type} onChange={(e) => setType(e.target.value)} aria-label="Тип эффекта">
          {Object.entries(EFFECT_DEFS).map(([k, d]) => <option key={k} value={k}>{d.label}</option>)}
        </select>
        <button className="btn small" onClick={() => dispatch({ type: 'ADD_EFFECT', trackId: track.id, effect: createEffect(type) })}>
          Добавить
        </button>
      </div>
      {!track.effects.length && <p className="muted">Эффектов нет. Сигнал идёт напрямую на регулятор громкости.</p>}
      {track.effects.map((fx, i) => {
        const def = EFFECT_DEFS[fx.type];
        return (
          <section key={fx.id} className={`fx ${fx.enabled ? '' : 'is-off'}`}>
            <header>
              <label className="check">
                <input type="checkbox" checked={fx.enabled}
                  onChange={(e) => dispatch({ type: 'UPDATE_EFFECT', trackId: track.id, id: fx.id, patch: { enabled: e.target.checked } })} />
                {def.label}
              </label>
              <span className="fx-actions">
                <button className="chip ghost" disabled={i === 0} title="Выше" onClick={() => dispatch({ type: 'MOVE_EFFECT', trackId: track.id, id: fx.id, dir: -1 })}>↑</button>
                <button className="chip ghost" disabled={i === track.effects.length - 1} title="Ниже" onClick={() => dispatch({ type: 'MOVE_EFFECT', trackId: track.id, id: fx.id, dir: 1 })}>↓</button>
                <button className="chip ghost" title="Удалить" onClick={() => dispatch({ type: 'REMOVE_EFFECT', trackId: track.id, id: fx.id })}>×</button>
              </span>
            </header>
            {def.params.map((pd) => (
              <Slider key={pd.key} label={pd.label} min={pd.min} max={pd.max} step={pd.step}
                value={fx.params[pd.key] ?? pd.def} defaultValue={pd.def}
                onChange={(v) => dispatch({ type: 'UPDATE_EFFECT', trackId: track.id, id: fx.id, patch: { params: { [pd.key]: v } } })} />
            ))}
          </section>
        );
      })}
    </div>
  );
}
