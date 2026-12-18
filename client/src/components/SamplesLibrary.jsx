import { useEffect, useRef, useState } from 'react';
import { api } from '../api/client.js';
import { engine } from '../audio/AudioEngine.js';
import { MicRecorder, listInputDevices } from '../audio/MicRecorder.js';
import { useProjectDispatch, useProjectState } from '../context/ProjectContext.jsx';
import { useUi } from '../context/UiContext.jsx';
import { useClipPlacement } from '../hooks/useClipPlacement.js';
import { fmtTime } from '../utils/ticks.js';

// Библиотека аудиофайлов проекта: загрузка (ФТ-24), запись с микрофона (ФТ-23), перетаскивание на таймлайн (ФТ-25)
export function SamplesLibrary() {
  const { project } = useProjectState();
  const dispatch = useProjectDispatch();
  const { notify } = useUi();
  const placeClip = useClipPlacement();
  const [busy, setBusy] = useState(false);
  const [devices, setDevices] = useState([]);
  const [deviceId, setDeviceId] = useState('');
  const [recording, setRecording] = useState(false);
  const rec = useRef(null);
  const recStart = useRef(0);

  useEffect(() => () => { rec.current?.stream?.getTracks().forEach((t) => t.stop()); }, []);

  async function addFile(blob, name, source) {
    const buf = await engine.decode(await blob.arrayBuffer());
    const meta = await api.uploadSample(project.id, blob, { name, source, durationSec: buf.duration, sampleRate: buf.sampleRate });
    engine.buffers.set(meta.id, buf);
    dispatch({ type: 'ADD_FILE', file: meta });
    return meta;
  }

  async function onPick(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try { await addFile(file, file.name, 'upload'); notify(`Файл «${file.name}» добавлен в библиотеку`, 'info'); }
    catch (err) { notify(`Не удалось загрузить файл: ${err.message}`); }
    finally { setBusy(false); }
  }

  async function loadDevices() {
    try { setDevices(await listInputDevices()); }
    catch { notify('Нет доступа к микрофону'); }
  }

  async function startRec() {
    try {
      if (!devices.length) await loadDevices();
      rec.current = new MicRecorder();
      await rec.current.start(deviceId || undefined);
      recStart.current = engine.getTick();
      setRecording(true);
    } catch { notify('Не удалось начать запись с микрофона'); }
  }

  async function stopRec() {
    setRecording(false);
    setBusy(true);
    try {
      const blob = await rec.current.stop();
      const ext = blob.type.includes('ogg') ? 'ogg' : 'webm';
      const meta = await addFile(blob, `Запись ${new Date().toLocaleTimeString('ru-RU')}.${ext}`, 'recording');
      placeClip(meta.id, meta.durationSec, { start: recStart.current }); // ФТ-25 включено в ФТ-23
    } catch (err) { notify(`Не удалось сохранить запись: ${err.message}`); }
    finally { setBusy(false); }
  }

  return (
    <div className="panel-body">
      <label className="btn small file-btn">
        {busy ? 'Загрузка…' : 'Загрузить файл'}
        <input type="file" accept=".wav,.mp3,.webm,.ogg,audio/*" hidden disabled={busy || recording} onChange={onPick} />
      </label>

      <div className="rec-box">
        <select value={deviceId} onFocus={() => !devices.length && loadDevices()} onChange={(e) => setDeviceId(e.target.value)}
          disabled={recording} aria-label="Устройство ввода">
          <option value="">Микрофон по умолчанию</option>
          {devices.map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || `Устройство ${i + 1}`}</option>)}
        </select>
        <button className={`btn small ${recording ? 'rec-on' : ''}`} disabled={busy} onClick={recording ? stopRec : startRec}>
          {recording ? '■ Остановить' : '● Записать'}
        </button>
      </div>

      {!project.audioFiles.length && <p className="muted">Файлов пока нет. Загрузите WAV или MP3 либо запишите звук с микрофона.</p>}
      <ul className="files">
        {project.audioFiles.map((f) => (
          <li key={f.id} draggable
            onDragStart={(e) => { e.dataTransfer.setData('application/x-daw-file', String(f.id)); e.dataTransfer.effectAllowed = 'copy'; }}>
            <span className="file-name" title={f.name}>{f.name}</span>
            <span className="muted">{fmtTime(f.durationSec)}</span>
            <button className="chip" title="Добавить на таймлайн" onClick={() => placeClip(f.id, f.durationSec, { start: engine.getTick() })}>+</button>
          </li>
        ))}
      </ul>
      <p className="muted">Перетащите файл на таймлайн или нажмите «+».</p>
    </div>
  );
}
