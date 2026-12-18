import { z } from 'zod';

const uuid = z.string().uuid();
const int = z.number().int();

export const registerSchema = z.object({
  login: z.string().trim().min(3).max(50),
  email: z.string().trim().email().max(255),
  password: z.string().min(8, 'не менее 8 символов').max(100)
    .regex(/[a-zа-яё]/, 'нужна строчная буква')
    .regex(/[A-ZА-ЯЁ]/, 'нужна заглавная буква'),
});

export const loginSchema = z.object({
  login: z.string().trim().min(1).max(255),
  password: z.string().min(1).max(100),
});

export const createProjectSchema = z.object({ name: z.string().trim().min(1).max(100) });

export const sampleMetaSchema = z.object({
  source: z.enum(['upload', 'recording']).default('upload'),
  durationSec: z.coerce.number().positive().max(36000),
  sampleRate: z.coerce.number().int().min(8000).max(192000).optional(),
});

const note = z.object({
  id: uuid,
  pitch: int.min(0).max(127),
  start: int.min(0),
  duration: int.min(1),
  velocity: int.min(1).max(127),
});

const clip = z.object({
  id: uuid,
  fileId: int.positive(),
  start: int.min(0),
  offset: z.number().min(0),
  duration: z.number().positive(),
});

const num = (min, max) => z.number().min(min).max(max);

const effect = z.discriminatedUnion('type', [
  z.object({
    id: uuid, type: z.literal('reverb'), enabled: z.boolean(),
    params: z.object({ decay: num(0.3, 6), mix: num(0, 1) }).partial(),
  }),
  z.object({
    id: uuid, type: z.literal('delay'), enabled: z.boolean(),
    params: z.object({ time: num(0.05, 1.5), feedback: num(0, 0.9), mix: num(0, 1) }).partial(),
  }),
  z.object({
    id: uuid, type: z.literal('compressor'), enabled: z.boolean(),
    params: z.object({
      threshold: num(-60, 0), ratio: num(1, 20), attack: num(0, 1), release: num(0, 1), knee: num(0, 40),
    }).partial(),
  }),
]);

const synth = z.object({
  id: int.positive(),
  settings: z.object({
    waveform: z.enum(['sine', 'square', 'sawtooth', 'triangle']),
    attack: num(0, 5), decay: num(0, 5), sustain: num(0, 1), release: num(0, 10),
    cutoff: num(20, 20000), resonance: num(0.1, 30),
  }),
});

const track = z.object({
  id: uuid,
  type: z.enum(['midi', 'audio']),
  name: z.string().trim().min(1).max(100),
  position: int.optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  volume: num(0, 1),
  pan: num(-1, 1),
  mute: z.boolean(),
  solo: z.boolean(),
  synth: synth.optional(),
  notes: z.array(note).default([]),
  clips: z.array(clip).default([]),
  effects: z.array(effect).default([]),
}).superRefine((t, ctx) => {
  if (t.type === 'midi' && !t.synth) ctx.addIssue({ code: 'custom', message: 'у MIDI-дорожки нет синтезатора' });
  if (t.type === 'midi' && t.clips.length) ctx.addIssue({ code: 'custom', message: 'клипы допустимы только на аудиодорожках' });
  if (t.type === 'audio' && t.notes.length) ctx.addIssue({ code: 'custom', message: 'ноты допустимы только на MIDI-дорожках' });
});

// Документ проекта (таблица 4.16). audioFiles при сохранении игнорируется.
export const projectDocSchema = z.object({
  id: int.optional(),
  name: z.string().trim().min(1).max(100),
  bpm: num(20, 300),
  timeSignature: z.object({
    numerator: int.min(1).max(16),
    denominator: z.union([z.literal(2), z.literal(4), z.literal(8), z.literal(16)]),
  }),
  lengthBars: int.min(1).max(999),
  audioFiles: z.array(z.any()).optional(),
  tracks: z.array(track).max(64),
}).superRefine((p, ctx) => {
  const seen = new Set();
  for (const t of p.tracks) {
    if (seen.has(t.id)) ctx.addIssue({ code: 'custom', message: `повторяющийся id дорожки ${t.id}` });
    seen.add(t.id);
  }
});
