import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { engine } from '../audio/AudioEngine.js';
import { useProjectDispatch, useProjectState } from '../context/ProjectContext.jsx';
import { useUi } from '../context/UiContext.jsx';
import { useMidiRecording } from '../hooks/useMidiRecording.js';
import { usePlayback } from '../hooks/usePlayback.js';
import { barTicks, beatTicks, clamp } from '../utils/ticks.js';
import { ExportDialog } from './ExportDialog.jsx';
import { NotificationBell } from './NotificationBell.jsx';

export function TransportBar({ onSave }) {
  const { project, dirty, saving } = useProjectState();
  const dispatch = useProjectDispatch();
  const { ui, setUi } = useUi();
  const { play, stop } = usePlayback();
  const midiRec = useMidiRecording();
  const [exporting, setExporting] = useState(false);
  const posRef = useRef(null);
  const ts = project.timeSignature;
  const params = (p) => dispatch({ type: 'SET_PROJECT_PARAMS', params: p });

  // позиция читается из аудио-движка напрямую, минуя состояние React
  useEffect(() => {
    let id;
    const loop = () => {
      if (posRef.current) {
        const tick = engine.getTick();
        const bt = barTicks(ts);
        const beat = beatTicks(ts.denominator);
        const bar = Math.floor(tick / bt) + 1;
        const b = Math.floor((tick % bt) / beat) + 1;
        const t = Math.floor(tick % beat);
        posRef.current.textContent = `${String(bar).padStart(3, '0')}.${b}.${String(t).padStart(3, '0')}`;
      }
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [ts]);

  // если воспроизведение остановилось само, запись MIDI тоже завершается
  useEffect(() => { if (!ui.playing && ui.recording) midiRec.finish(); }, [ui.playing]); // eslint-disable-line react-hooks/exhaustive-deps

  const onStop = () => { midiRec.finish(); stop(); };
  const onRecord = () => (ui.recording ? onStop() : midiRec.start());

  return (
    <header className="transport">
      <Link to="/projects" className="back" title="К списку проектов" aria-label="К списку проектов">‹ Проекты</Link>
      <input className="project-name" value={project.name} maxLength={100} aria-label="Название проекта"
        onChange={(e) => params({ name: e.target.value })} />

      <div className="group">
        <button className={`btn icon ${ui.playing ? 'is-on' : ''}`} onClick={play} disabled={ui.playing} title="Воспроизведение (Пробел)" aria-label="Play">▶</button>
        <button className="btn icon" onClick={onStop} title="Стоп (Пробел)" aria-label="Stop">■</button>
        <button className={`btn icon rec ${ui.recording ? 'is-on' : ''}`} onClick={onRecord} title="Запись партии с MIDI-клавиатуры" aria-label="Record">●</button>
        <output ref={posRef} className="clock" title="Такт.доля.тик">001.1.000</output>
      </div>

      <div className="group">
        <button className={`btn small toggle ${ui.loopOn ? 'is-on' : ''}`} aria-pressed={ui.loopOn}
          disabled={!ui.loopRange} title="Цикл: выделите диапазон тактов на линейке"
          onClick={() => setUi({ loopOn: !ui.loopOn })}>Loop</button>
        <button className={`btn small toggle ${ui.metronome ? 'is-on' : ''}`} aria-pressed={ui.metronome}
          title="Метроном" onClick={() => setUi({ metronome: !ui.metronome })}>Метроном</button>
      </div>

      <div className="group">
        <label className="field inline">BPM
          <input type="number" min="20" max="300" step="1" value={project.bpm}
            onChange={(e) => { const v = Number(e.target.value); if (v) params({ bpm: clamp(v, 20, 300) }); }} />
        </label>
        <label className="field inline">Размер
          <input type="number" min="1" max="16" value={ts.numerator} className="narrow"
            onChange={(e) => params({ timeSignature: { ...ts, numerator: clamp(Number(e.target.value) || 4, 1, 16) } })} />
          <span>/</span>
          <select value={ts.denominator} onChange={(e) => params({ timeSignature: { ...ts, denominator: Number(e.target.value) } })}>
            {[2, 4, 8, 16].map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </label>
        <label className="field inline">Тактов
          <input type="number" min="1" max="999" value={project.lengthBars} className="narrow"
            onChange={(e) => params({ lengthBars: clamp(Math.round(Number(e.target.value)) || 1, 1, 999) })} />
        </label>
      </div>

      <div className="group right">
        <span className={`save-state ${dirty ? 'dirty' : ''}`}>{saving ? 'Сохранение…' : dirty ? 'Есть несохранённые изменения' : 'Сохранено'}</span>
        <button className="btn small" onClick={onSave} disabled={saving || !dirty}>Сохранить</button>
        <button className="btn small primary" onClick={() => setExporting(true)}>Экспорт</button>
        <NotificationBell />
      </div>
      {exporting && <ExportDialog onClose={() => setExporting(false)} />}
    </header>
  );
}

