import { memo } from 'react';
import { useProjectDispatch, useProjectState } from '../context/ProjectContext.jsx';
import { useUi } from '../context/UiContext.jsx';
import { createTrack } from '../utils/model.js';
import { FOOTER_H, RULER_H, TRACK_H } from '../utils/layout.js';
import { LAYOUT_DEFAULTS } from '../context/UiContext.jsx';
import { Splitter } from './Splitter.jsx';

const TrackHeader = memo(function TrackHeader({ track, selected, onSelect, dispatch }) {
  const patch = (p) => dispatch({ type: 'UPDATE_TRACK', id: track.id, patch: p });
  const remove = () => {
    const hasData = track.notes.length || track.clips.length;
    if (!hasData || window.confirm(`Удалить дорожку «${track.name}» вместе с нотами и клипами?`)) {
      dispatch({ type: 'REMOVE_TRACK', id: track.id });
    }
  };
  return (
    <div
      className={`track-header ${selected ? 'is-selected' : ''}`}
      style={{ height: TRACK_H, '--track': track.color }}
      onPointerDown={() => onSelect(track.id)}
    >
      <div className="th-row">
        <span className="th-type" title={track.type === 'midi' ? 'MIDI-дорожка' : 'Аудиодорожка'}>
          {track.type === 'midi' ? 'MIDI' : 'WAV'}
        </span>
        <input
          className="th-name" value={track.name} maxLength={100} aria-label="Название дорожки"
          onChange={(e) => patch({ name: e.target.value })}
        />
        <button className={`chip ${track.mute ? 'on-mute' : ''}`} aria-pressed={track.mute} title="Mute" onClick={() => patch({ mute: !track.mute })}>M</button>
        <button className={`chip ${track.solo ? 'on-solo' : ''}`} aria-pressed={track.solo} title="Solo" onClick={() => patch({ solo: !track.solo })}>S</button>
        <button className="chip ghost" title="Удалить дорожку" aria-label="Удалить дорожку" onClick={remove}>×</button>
      </div>
      <div className="th-row th-sliders">
        <input type="range" min="0" max="1" step="0.01" value={track.volume} aria-label="Громкость" title="Громкость (двойной клик — 80%)"
          onChange={(e) => patch({ volume: Number(e.target.value) })} onDoubleClick={() => patch({ volume: 0.8 })} />
        <input type="range" min="-1" max="1" step="0.01" value={track.pan} aria-label="Панорама" title="Панорама (двойной клик — центр)"
          onChange={(e) => patch({ pan: Number(e.target.value) })} onDoubleClick={() => patch({ pan: 0 })} />
      </div>
    </div>
  );
});

// Левая колонка рабочей области: заголовки дорожек (Volume, Pan, Mute, Solo), липкая при горизонтальной прокрутке
export function TrackList() {
  const { project } = useProjectState();
  const dispatch = useProjectDispatch();
  const { ui, setUi } = useUi();
  const select = (id) => setUi({ selectedTrackId: id, selectedNoteIds: [] });

  const add = (type) => {
    const track = createTrack(type, project.tracks.length);
    dispatch({ type: 'ADD_TRACK', track });
    select(track.id);
  };

  return (
    <div className="track-list" style={{ width: ui.leftW }}>
      <div className="tl-corner" style={{ height: RULER_H }}>Дорожки</div>
      {project.tracks.map((t) => (
        <TrackHeader key={t.id} track={t} selected={t.id === ui.selectedTrackId} onSelect={select} dispatch={dispatch} />
      ))}
      <div className="tl-add" style={{ height: FOOTER_H }}>
        <button className="btn small" onClick={() => add('midi')}>+ MIDI</button>
        <button className="btn small" onClick={() => add('audio')}>+ Аудио</button>
      </div>
      <Splitter orientation="vertical" label="Ширина списка дорожек" value={ui.leftW} min={170} getMax={() => 520}
      onChange={(v) => setUi({ leftW: v })} onReset={() => setUi({ leftW: LAYOUT_DEFAULTS.leftW })} className="in-list" />
    </div>
  );
}
