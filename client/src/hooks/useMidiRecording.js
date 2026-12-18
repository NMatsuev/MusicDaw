import { useCallback, useEffect, useRef } from 'react';
import { engine } from '../audio/AudioEngine.js';
import { MidiInput } from '../audio/MidiInput.js';
import { uid } from '../utils/ticks.js';
import { useProjectDispatch, useProjectRef } from '../context/ProjectContext.jsx';
import { useUi } from '../context/UiContext.jsx';
import { usePlayback } from './usePlayback.js';

// Запись партии с MIDI-клавиатуры в реальном времени (ФТ-22)
export function useMidiRecording() {
  const ref = useProjectRef();
  const dispatch = useProjectDispatch();
  const { uiRef, setUi, notify } = useUi();
  const { play } = usePlayback();
  const session = useRef(null);

  const finish = useCallback(() => {
    const s = session.current;
    if (!s) return;
    const endTick = engine.getTick();
    for (const [pitch, p] of s.pending) { // зажатые клавиши заканчиваются в момент остановки
      p.voice?.release(engine.ctx.currentTime);
      dispatch({
        type: 'ADD_NOTE', trackId: s.trackId,
        note: { id: uid(), pitch, start: Math.max(0, Math.round(p.tick)), duration: Math.max(1, Math.round(endTick - p.tick)), velocity: p.vel },
      });
    }
    s.input.stop();
    session.current = null;
    setUi({ recording: false });
  }, [dispatch, setUi]);

  const start = useCallback(async () => {
    const trackId = uiRef.current.selectedTrackId;
    const track = ref.current.project.tracks.find((t) => t.id === trackId);
    if (!track || track.type !== 'midi') { notify('Выберите MIDI-дорожку для записи'); return; }

    const input = new MidiInput();
    const pending = new Map();
    try {
      await input.start({
        onNoteOn(pitch, vel, ts) {
          const cur = ref.current.project.tracks.find((t) => t.id === trackId);
          pending.set(pitch, { tick: engine.tickAtTimestamp(ts), vel, voice: engine.noteOn(cur, pitch, vel) });
        },
        onNoteOff(pitch, ts) {
          const p = pending.get(pitch);
          if (!p) return;
          pending.delete(pitch);
          p.voice?.release(engine.ctx.currentTime);
          const end = engine.tickAtTimestamp(ts);
          dispatch({
            type: 'ADD_NOTE', trackId,
            note: { id: uid(), pitch, start: Math.max(0, Math.round(p.tick)), duration: Math.max(1, Math.round(end - p.tick)), velocity: p.vel },
          });
        },
      });
    } catch (e) { notify(e.message); return; }

    session.current = { trackId, input, pending };
    setUi({ recording: true });
    if (!engine.isPlaying()) await play();
  }, [uiRef, ref, dispatch, notify, setUi, play]);

  useEffect(() => () => session.current?.input.stop(), []);
  return { start, finish };
}
