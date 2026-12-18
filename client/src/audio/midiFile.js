import { PPQ } from '../utils/ticks.js';

// Стандартный MIDI-файл (SMF) формата 1; время в проекте уже в тиках 480 на четверть
const vlq = (n) => {
  const out = [n & 0x7f];
  while ((n >>= 7) > 0) out.unshift((n & 0x7f) | 0x80);
  return out;
};
const u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const u16 = (n) => [(n >> 8) & 255, n & 255];
const chunk = (id, bytes) => [...id].map((c) => c.charCodeAt(0)).concat(u32(bytes.length), bytes);

function trackBytes(events) {
  const bytes = [];
  let last = 0;
  for (const e of events) {
    bytes.push(...vlq(e.tick - last), ...e.data);
    last = e.tick;
  }
  bytes.push(...vlq(0), 0xff, 0x2f, 0x00); // End of Track
  return chunk('MTrk', bytes);
}

export function buildMidi(project, tracks) {
  const { bpm, timeSignature: ts } = project;
  const tempo = Math.round(60000000 / bpm);
  const tempoTrack = trackBytes([
    { tick: 0, data: [0xff, 0x51, 0x03, (tempo >> 16) & 255, (tempo >> 8) & 255, tempo & 255] },
    { tick: 0, data: [0xff, 0x58, 0x04, ts.numerator, Math.log2(ts.denominator), 24, 8] },
  ]);

  const body = tracks.map((t, idx) => {
    const ch = idx % 16;
    const name = [...new TextEncoder().encode(t.name)];
    const events = [{ tick: 0, order: 0, data: [0xff, 0x03, ...vlq(name.length), ...name] }];
    for (const n of t.notes) {
      events.push({ tick: n.start, order: 2, data: [0x90 | ch, n.pitch, n.velocity] });
      events.push({ tick: n.start + n.duration, order: 1, data: [0x80 | ch, n.pitch, 0] });
    }
    // Note Off раньше Note On в один и тот же момент
    events.sort((a, b) => a.tick - b.tick || a.order - b.order);
    return trackBytes(events);
  });

  const header = chunk('MThd', [...u16(1), ...u16(body.length + 1), ...u16(PPQ)]);
  return new Blob([new Uint8Array([...header, ...tempoTrack, ...body.flat()])], { type: 'audio/midi' });
}
