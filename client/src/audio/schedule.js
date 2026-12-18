import { SynthVoice } from './SynthVoice.js';
import { secToTicks, ticksToSec } from '../utils/ticks.js';

// Дорожка слышна, если она не отключена и либо нет Solo, либо Solo включён у неё
export const isAudible = (track, anySolo) => !track.mute && (!anySolo || track.solo);

const sortedCache = new WeakMap();
function sortedNotes(notes) {
  let s = sortedCache.get(notes);
  if (!s) { s = [...notes].sort((a, b) => a.start - b.start); sortedCache.set(notes, s); }
  return s;
}

function lowerBound(arr, tick) {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid].start < tick) lo = mid + 1; else hi = mid;
  }
  return lo;
}

export function playClip(ctx, dest, buffer, when, offset, dur, live) {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const g = ctx.createGain();
  src.connect(g);
  g.connect(dest);
  src.start(when, Math.min(offset, buffer.duration), dur);
  const handle = {
    kill(now) {
      try {
        g.gain.cancelScheduledValues(now);
        g.gain.setTargetAtTime(0, now, 0.01);
        src.stop(now + 0.06);
      } catch { /* уже остановлен */ }
    },
  };
  live.add(handle);
  src.onended = () => { live.delete(handle); g.disconnect(); };
}

// Планирование событий проекта в окне тиков [from, to).
// timeOf(tick) -> время в шкале аудиочасов контекста.
// Используется и секвенсором (воспроизведение), и экспортом: звучание совпадает.
export function scheduleWindow({ ctx, project, channels, buffers, timeOf, from, to, live, first = false, cut = Infinity }) {
  const anySolo = project.tracks.some((t) => t.solo);
  const bpm = project.bpm;

  for (const track of project.tracks) {
    if (!isAudible(track, anySolo)) continue;
    const ch = channels.get(track.id);
    if (!ch) continue;

    if (track.type === 'midi') {
      const arr = sortedNotes(track.notes);
      for (let i = lowerBound(arr, from); i < arr.length && arr[i].start < to; i++) {
        const n = arr[i];
        const voice = new SynthVoice(ctx, ch.input, track.synth.settings, n.pitch, n.velocity, live);
        voice.start(timeOf(n.start));
        voice.release(timeOf(n.start + n.duration));
      }
    } else {
      for (const c of track.clips) {
        const lenTicks = secToTicks(c.duration, bpm);
        const startsInWindow = c.start >= from && c.start < to;
        const overlapsStart = first && c.start < from && c.start + lenTicks > from;
        if (!startsInWindow && !overlapsStart) continue;
        const buf = buffers.get(c.fileId);
        if (!buf) continue;

        let when = timeOf(c.start);
        let offset = c.offset;
        let dur = c.duration;
        if (overlapsStart) { // клип уже звучит в момент запуска — стартуем с середины
          const skip = ticksToSec(from - c.start, bpm);
          when = timeOf(from);
          offset += skip;
          dur -= skip;
        }
        if (Number.isFinite(cut)) dur = Math.min(dur, ticksToSec(cut - Math.max(c.start, from), bpm));
        if (dur > 0.001) playClip(ctx, ch.input, buf, when, offset, dur, live);
      }
    }
  }
}
