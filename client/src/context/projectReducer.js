import { getSynth } from '../audio/synthCatalog.js';
import { synthSettings } from '../utils/model.js';
import { clamp } from '../utils/ticks.js';

export const initialProjectState = { project: null, dirty: false, saving: false, savedAt: null, rev: 0 };

const mapTrack = (project, id, fn) => ({
  ...project,
  tracks: project.tracks.map((t) => (t.id === id ? fn(t) : t)),
});
const reindex = (tracks) => tracks.map((t, i) => (t.position === i ? t : { ...t, position: i }));

// Все изменения модели проходят через редуктор — чистую функцию (состояние, действие) -> новое состояние.
// Изменённая ветка заменяется новой, остальные дорожки сохраняют ссылки.
export function projectReducer(state, action) {
  const edit = (project) => ({ ...state, project, dirty: true, rev: state.rev + 1 });
  const p = state.project;

  switch (action.type) {
    case 'LOAD_PROJECT':
      return { ...initialProjectState, project: action.project, savedAt: action.savedAt ?? null };

    case 'SET_SAVING':
      return { ...state, saving: action.saving };

    case 'MARK_SAVED':
      return { ...state, saving: false, savedAt: action.updatedAt, dirty: state.rev !== action.rev };

    case 'SET_PROJECT_PARAMS':
      return edit({ ...p, ...action.params });

    case 'ADD_TRACK':
      return edit({ ...p, tracks: [...p.tracks, { ...action.track, position: p.tracks.length }] });

    case 'REMOVE_TRACK':
      return edit({ ...p, tracks: reindex(p.tracks.filter((t) => t.id !== action.id)) });

    case 'UPDATE_TRACK':
      return edit(mapTrack(p, action.id, (t) => ({ ...t, ...action.patch })));

    case 'SET_SYNTH': {
      const s = getSynth(action.synthId);
      return edit(mapTrack(p, action.trackId, (t) => ({
        ...t, synth: { id: s.id, settings: synthSettings(s) },
      })));
    }

    case 'SET_SYNTH_SETTING':
      return edit(mapTrack(p, action.trackId, (t) => ({
        ...t, synth: { ...t.synth, settings: { ...t.synth.settings, [action.key]: action.value } },
      })));

    case 'ADD_NOTE':
      return edit(mapTrack(p, action.trackId, (t) => ({ ...t, notes: [...t.notes, action.note] })));

    case 'UPDATE_NOTES': {
      const byId = new Map(action.updates.map((u) => [u.id, u]));
      return edit(mapTrack(p, action.trackId, (t) => ({
        ...t,
        notes: t.notes.map((n) => {
          const u = byId.get(n.id);
          return u ? { ...n, ...u, velocity: clamp(Math.round(u.velocity ?? n.velocity), 1, 127) } : n;
        }),
      })));
    }

    case 'DELETE_NOTES': {
      const ids = new Set(action.ids);
      return edit(mapTrack(p, action.trackId, (t) => ({ ...t, notes: t.notes.filter((n) => !ids.has(n.id)) })));
    }

    case 'QUANTIZE_NOTES': {
      const ids = action.ids?.length ? new Set(action.ids) : null; // без выделения — все ноты дорожки
      return edit(mapTrack(p, action.trackId, (t) => ({
        ...t,
        notes: t.notes.map((n) =>
          !ids || ids.has(n.id) ? { ...n, start: Math.max(0, Math.round(n.start / action.step) * action.step) } : n),
      })));
    }

    case 'ADD_FILE': // файл уже загружен на сервер, проект не «грязнится»
      return { ...state, project: { ...p, audioFiles: [...p.audioFiles, action.file] } };

    case 'ADD_CLIP':
      return edit(mapTrack(p, action.trackId, (t) => ({ ...t, clips: [...t.clips, action.clip] })));

    case 'UPDATE_CLIP': { // toTrackId — перенос клипа на другую аудиодорожку
      const from = p.tracks.find((t) => t.clips.some((c) => c.id === action.clipId));
      if (!from) return state;
      const target = action.toTrackId && action.toTrackId !== from.id ? action.toTrackId : from.id;
      const clip = { ...from.clips.find((c) => c.id === action.clipId), ...action.patch };
      return edit({
        ...p,
        tracks: p.tracks.map((t) => {
          if (t.id === from.id && t.id === target) return { ...t, clips: t.clips.map((c) => (c.id === clip.id ? clip : c)) };
          if (t.id === from.id) return { ...t, clips: t.clips.filter((c) => c.id !== clip.id) };
          if (t.id === target) return { ...t, clips: [...t.clips, clip] };
          return t;
        }),
      });
    }

    case 'REMOVE_CLIP':
      return edit({
        ...p,
        tracks: p.tracks.map((t) =>
          t.clips.some((c) => c.id === action.clipId) ? { ...t, clips: t.clips.filter((c) => c.id !== action.clipId) } : t),
      });

    case 'ADD_EFFECT':
      return edit(mapTrack(p, action.trackId, (t) => ({ ...t, effects: [...t.effects, action.effect] })));

    case 'UPDATE_EFFECT':
      return edit(mapTrack(p, action.trackId, (t) => ({
        ...t,
        effects: t.effects.map((e) => e.id !== action.id ? e : {
          ...e, ...action.patch, params: { ...e.params, ...(action.patch.params || {}) },
        }),
      })));

    case 'REMOVE_EFFECT':
      return edit(mapTrack(p, action.trackId, (t) => ({ ...t, effects: t.effects.filter((e) => e.id !== action.id) })));

    case 'MOVE_EFFECT':
      return edit(mapTrack(p, action.trackId, (t) => {
        const i = t.effects.findIndex((e) => e.id === action.id);
        const j = i + action.dir;
        if (i < 0 || j < 0 || j >= t.effects.length) return t;
        const effects = [...t.effects];
        [effects[i], effects[j]] = [effects[j], effects[i]];
        return { ...t, effects };
      }));

    default:
      return state;
  }
}
