import { Mp3Encoder } from '@breezystack/lamejs';
import { TrackChannel } from './TrackChannel.js';
import { isAudible, scheduleWindow } from './schedule.js';
import { encodeWav } from './wav.js';
import { buildMidi } from './midiFile.js';
import { projectDurationSec, projectTicks, tickSec } from '../utils/ticks.js';

const SR = 44100;
const TAIL_SEC = 2; // «хвост» для затухания реверберации и дилея

// Офлайн-рендеринг быстрее реального времени, не зависит от звуковой карты и нагрузки интерфейса
export async function renderProject(project, buffers) {
  const ctx = new OfflineAudioContext(2, Math.ceil((projectDurationSec(project) + TAIL_SEC) * SR), SR);
  const master = ctx.createGain();
  master.gain.value = 0.9;
  master.connect(ctx.destination);

  const anySolo = project.tracks.some((t) => t.solo);
  const channels = new Map();
  for (const t of project.tracks) {
    const ch = new TrackChannel(ctx, master);
    ch.setEffects(t.effects);
    ch.setMix(t, isAudible(t, anySolo));
    channels.set(t.id, ch);
  }
  const k = tickSec(project.bpm);
  scheduleWindow({
    ctx, project, channels, buffers, timeOf: (tick) => tick * k,
    from: 0, to: projectTicks(project), live: new Set(), first: true,
  });
  return ctx.startRendering();
}

// Если пик больше 1,0, сигнал масштабируется, чтобы исключить искажения
function normalize(buf) {
  let peak = 0;
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
  }
  if (peak > 1) {
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < d.length; i++) d[i] /= peak;
    }
  }
}

const toInt16 = (f) => {
  const out = new Int16Array(f.length);
  for (let i = 0; i < f.length; i++) {
    const s = Math.max(-1, Math.min(1, f[i]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
};

function encodeMp3(buf) {
  const enc = new Mp3Encoder(2, buf.sampleRate, 128);
  const left = toInt16(buf.getChannelData(0));
  const right = toInt16(buf.getChannelData(buf.numberOfChannels > 1 ? 1 : 0));
  const parts = [];
  for (let i = 0; i < left.length; i += 1152) { // блоки по 1152 отсчёта
    const out = enc.encodeBuffer(left.subarray(i, i + 1152), right.subarray(i, i + 1152));
    if (out.length) parts.push(new Uint8Array(out));
  }
  const tail = enc.flush();
  if (tail.length) parts.push(new Uint8Array(tail));
  return new Blob(parts, { type: 'audio/mpeg' });
}

export async function exportAudio(project, buffers, format) {
  const rendered = await renderProject(project, buffers);
  normalize(rendered);
  return format === 'mp3' ? encodeMp3(rendered) : encodeWav(rendered);
}

// MIDI: выбранная дорожка или весь проект; аудиодорожки в файл не входят
export function exportMidi(project, trackId) {
  const midiTracks = project.tracks.filter((t) => t.type === 'midi' && (!trackId || t.id === trackId));
  return buildMidi(project, midiTracks);
}
