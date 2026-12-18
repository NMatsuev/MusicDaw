// Зеркало справочника synthesizers из db/create_db.sql (идентификаторы 1..4)
export const SYNTHS = [
  { id: 1, name: 'Sine Wave', description: 'Чистый мягкий тон', waveform: 'sine', attack: 0.01, decay: 0.15, sustain: 0.8, release: 0.2, cutoff: 12000, resonance: 0.7 },
  { id: 2, name: 'Square Lead', description: 'Яркий сольный тембр', waveform: 'square', attack: 0.005, decay: 0.1, sustain: 0.7, release: 0.15, cutoff: 6000, resonance: 1.5 },
  { id: 3, name: 'Saw Bass', description: 'Плотный басовый тембр', waveform: 'sawtooth', attack: 0.005, decay: 0.2, sustain: 0.6, release: 0.1, cutoff: 1800, resonance: 2 },
  { id: 4, name: 'Triangle Pad', description: 'Медленный мягкий пэд', waveform: 'triangle', attack: 0.4, decay: 0.5, sustain: 0.8, release: 0.9, cutoff: 8000, resonance: 0.7 },
];

export const getSynth = (id) => SYNTHS.find((s) => s.id === id) || SYNTHS[0];
