import { useState } from 'react';
import { engine } from '../audio/AudioEngine.js';
import { exportAudio, exportMidi } from '../audio/Exporter.js';
import { useProjectState } from '../context/ProjectContext.jsx';
import { useUi } from '../context/UiContext.jsx';
import { downloadBlob, safeName } from '../utils/download.js';

// Экспорт целиком выполняется на клиенте: WAV / MP3 (офлайн-рендеринг) и MIDI (SMF)
export function ExportDialog({ onClose }) {
  const { project } = useProjectState();
  const { ui } = useUi();
  const [format, setFormat] = useState('wav');
  const [scope, setScope] = useState('project');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const selected = project.tracks.find((t) => t.id === ui.selectedTrackId && t.type === 'midi');

  async function run() {
    setBusy(true);
    setError('');
    try {
      const base = safeName(project.name);
      if (format === 'mid') {
        downloadBlob(exportMidi(project, scope === 'track' ? selected?.id : null), `${base}.mid`);
      } else {
        await engine.ensureBuffers(project);
        downloadBlob(await exportAudio(project, engine.buffers, format), `${base}.${format}`);
      }
      onClose();
    } catch (e) {
      setError(`Не удалось выполнить экспорт: ${e.message}`);
    } finally { setBusy(false); }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Экспорт проекта">
        <h2>Экспорт проекта</h2>
        <fieldset>
          <legend>Формат</legend>
          {[['wav', 'WAV — без потерь'], ['mp3', 'MP3 — 128 кбит/с'], ['mid', 'MIDI — партии MIDI-дорожек']].map(([v, l]) => (
            <label key={v} className="check"><input type="radio" name="fmt" checked={format === v} onChange={() => setFormat(v)} />{l}</label>
          ))}
        </fieldset>
        {format === 'mid' && (
          <fieldset>
            <legend>Область</legend>
            <label className="check"><input type="radio" name="scope" checked={scope === 'project'} onChange={() => setScope('project')} />Весь проект</label>
            <label className="check"><input type="radio" name="scope" disabled={!selected} checked={scope === 'track'} onChange={() => setScope('track')} />
              Выбранная дорожка{selected ? ` («${selected.name}»)` : ' (выберите MIDI-дорожку)'}</label>
          </fieldset>
        )}
        {error && <p className="form-error">{error}</p>}
        <div className="modal-actions">
          <button className="btn ghost" disabled={busy} onClick={onClose}>Отмена</button>
          <button className="btn primary" disabled={busy} onClick={run}>{busy ? 'Рендеринг…' : 'Экспортировать'}</button>
        </div>
      </div>
    </div>
  );
}
