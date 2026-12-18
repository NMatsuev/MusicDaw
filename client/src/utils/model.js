import { uid } from './ticks.js';
import { getSynth } from '../audio/synthCatalog.js';
import { EFFECT_DEFS, defaultParams } from '../audio/effectDefs.js';

export const TRACK_COLORS = ['#6ea8ff', '#f59e6b', '#7bd88f', '#c792ea', '#ffd166', '#ef6f8a', '#4dd6c1', '#a3a8ff'];

export function createTrack(type, index) {
  const base = {
    id: uid(),
    type,
    name: type === 'midi' ? `MIDI ${index + 1}` : `Аудио ${index + 1}`,
    position: index,
    color: TRACK_COLORS[index % TRACK_COLORS.length],
    volume: 0.8,
    pan: 0,
    mute: false,
    solo: false,
    notes: [],
    clips: [],
    effects: [],
  };
  if (type === 'midi') base.synth = { id: 1, settings: synthSettings(getSynth(1)) };
  return base;
}

export const synthSettings = (s) => ({
  waveform: s.waveform, attack: s.attack, decay: s.decay, sustain: s.sustain,
  release: s.release, cutoff: s.cutoff, resonance: s.resonance,
});

export function createEffect(type) {
  if (!EFFECT_DEFS[type]) throw new Error(`unknown effect ${type}`);
  return { id: uid(), type, enabled: true, params: defaultParams(type) };
}
