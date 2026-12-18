import { SYNTHS } from '../audio/synthCatalog.js';
import { Slider } from './Slider.jsx';
import { useProjectDispatch, useProjectState } from '../context/ProjectContext.jsx';
import { useUi } from '../context/UiContext.jsx';

const WAVES = [['sine', 'Синусоида'], ['square', 'Квадрат'], ['sawtooth', 'Пила'], ['triangle', 'Треугольник']];
const fmtSec = (v) => `${v.toFixed(2)} с`;

export function SynthPanel() {
  const { project } = useProjectState();
  const dispatch = useProjectDispatch();
  const { ui } = useUi();
  const track = project.tracks.find((t) => t.id === ui.selectedTrackId);

  if (!track || track.type !== 'midi') return <p className="empty-hint static">Выберите MIDI-дорожку, чтобы настроить синтезатор</p>;
  const s = track.synth.settings;
  const set = (key) => (value) => dispatch({ type: 'SET_SYNTH_SETTING', trackId: track.id, key, value });

  return (
    <div className="panel-body">
      <label className="field">
        Инструмент
        <select value={track.synth.id} onChange={(e) => dispatch({ type: 'SET_SYNTH', trackId: track.id, synthId: Number(e.target.value) })}>
          {SYNTHS.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      </label>
      <label className="field">
        Форма волны
        <select value={s.waveform} onChange={(e) => set('waveform')(e.target.value)}>
          {WAVES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </label>
      <Slider label="Attack" value={s.attack} min={0} max={5} step={0.005} onChange={set('attack')} format={fmtSec} />
      <Slider label="Decay" value={s.decay} min={0} max={5} step={0.005} onChange={set('decay')} format={fmtSec} />
      <Slider label="Sustain" value={s.sustain} min={0} max={1} step={0.01} onChange={set('sustain')} format={(v) => v.toFixed(2)} />
      <Slider label="Release" value={s.release} min={0} max={10} step={0.01} onChange={set('release')} format={fmtSec} />
      <Slider label="Срез фильтра" value={s.cutoff} min={20} max={20000} log onChange={set('cutoff')}
        format={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)} кГц` : `${Math.round(v)} Гц`)} />
      <Slider label="Резонанс" value={s.resonance} min={0.1} max={30} step={0.1} onChange={set('resonance')} format={(v) => v.toFixed(1)} />
    </div>
  );
}
