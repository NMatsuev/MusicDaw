// Музыкальное время: 480 тиков на четвертную ноту (PPQ), как в стандартном MIDI-файле
export const PPQ = 480;
export const MIN_PITCH = 24; // C1
export const MAX_PITCH = 108; // C8
export const ROW_H = 16;

export const beatTicks = (denominator) => (PPQ * 4) / denominator;
export const barTicks = (ts) => ts.numerator * beatTicks(ts.denominator);
export const projectTicks = (p) => p.lengthBars * barTicks(p.timeSignature);
export const tickSec = (bpm) => 60 / (bpm * PPQ);
export const ticksToSec = (ticks, bpm) => ticks * tickSec(bpm);
export const secToTicks = (sec, bpm) => sec / tickSec(bpm);
export const projectDurationSec = (p) =>
  (p.lengthBars * p.timeSignature.numerator * (4 / p.timeSignature.denominator) * 60) / p.bpm;

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const isBlackKey = (pitch) => [1, 3, 6, 8, 10].includes(pitch % 12);
export const noteName = (pitch) => NAMES[pitch % 12] + (Math.floor(pitch / 12) - 1);

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const fmtTime = (sec) => {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

// crypto.randomUUID доступен только в защищённом контексте (https/localhost)
export function uid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
