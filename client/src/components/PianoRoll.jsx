import { useEffect, useRef } from 'react';
import { engine } from '../audio/AudioEngine.js';
import { ScrollCanvas } from './ScrollCanvas.jsx';
import { useProjectDispatch, useProjectState } from '../context/ProjectContext.jsx';
import { useUi } from '../context/UiContext.jsx';
import { KEY_W } from '../utils/layout.js';
import {
  MAX_PITCH, MIN_PITCH, PPQ, ROW_H, barTicks, beatTicks, clamp, isBlackKey, noteName, projectTicks, uid,
} from '../utils/ticks.js';

const ROWS = MAX_PITCH - MIN_PITCH + 1; // 85 строк
const DEFAULT_LEN = PPQ; // четверть
const RESIZE_ZONE = 6;
const C = {
  rowWhite: '#1b2130', rowBlack: '#151a26', octave: '#3a4560', snap: '#212838', beat: '#2b3447', bar: '#46526e',
  keyWhite: '#dfe3ec', keyBlack: '#2a3040', keyText: '#4a5266', head: '#4dd6c1', marquee: 'rgba(77,214,193,0.15)',
};

// Piano Roll на Canvas: музыкальное время в тиках (480 на четверть), строка = полутон
export function PianoRoll() {
  const { project } = useProjectState();
  const dispatch = useProjectDispatch();
  const { ui, setUi } = useUi();
  const cv = useRef(null);
  const drag = useRef(null);

  const track = project.tracks.find((t) => t.id === ui.selectedTrackId && t.type === 'midi') || null;
  const ppb = ui.pxPerBeat;
  const snap = ui.snap;
  const ts = project.timeSignature;
  const barT = barTicks(ts);
  const beatT = beatTicks(ts.denominator);
  const total = projectTicks(project);

  // экранные координаты <-> музыкальные величины (взаимно обратные функции)
  const tickToX = (tick) => KEY_W + (tick / PPQ) * ppb;
  const xToTick = (cx) => ((cx - KEY_W) / ppb) * PPQ;
  const pitchToY = (pitch) => (MAX_PITCH - pitch) * ROW_H;
  const yToPitch = (cy) => MAX_PITCH - Math.floor(cy / ROW_H);

  const hitTest = (cx, cy) => {
    if (!track) return null;
    const notes = track.notes;
    for (let i = notes.length - 1; i >= 0; i--) {
      const n = notes[i];
      const x0 = tickToX(n.start);
      const x1 = x0 + Math.max(3, (n.duration / PPQ) * ppb);
      const y0 = pitchToY(n.pitch);
      if (cx >= x0 && cx <= x1 && cy >= y0 && cy < y0 + ROW_H) return { note: n, resize: cx >= x1 - RESIZE_ZONE };
    }
    return null;
  };

  function draw(ctx, v) {
    const { sx, sy, w, h } = v;
    ctx.fillStyle = C.rowBlack;
    ctx.fillRect(0, 0, w, h);
    if (!track) return;

    ctx.save();
    ctx.beginPath();
    ctx.rect(KEY_W, 0, w - KEY_W, h);
    ctx.clip();

    // строки (чёрные клавиши затемнены)
    const r0 = Math.floor(sy / ROW_H);
    const r1 = Math.min(ROWS - 1, Math.floor((sy + h) / ROW_H));
    for (let r = r0; r <= r1; r++) {
      const pitch = MAX_PITCH - r;
      const y = r * ROW_H - sy;
      ctx.fillStyle = isBlackKey(pitch) ? C.rowBlack : C.rowWhite;
      ctx.fillRect(KEY_W, y, w - KEY_W, ROW_H);
      if (pitch % 12 === 0) { ctx.fillStyle = C.octave; ctx.fillRect(KEY_W, y + ROW_H - 1, w - KEY_W, 1); }
    }

    // вертикальные линии: шаг привязки, доля, граница такта
    const snapPx = (snap / PPQ) * ppb;
    const tStart = Math.max(0, Math.floor(xToTick(sx + KEY_W) / snap) * snap);
    const tEnd = Math.min(total, xToTick(sx + w));
    for (let t = tStart; t <= tEnd; t += snap) {
      const isBar = t % barT === 0;
      const isBeat = t % beatT === 0;
      if (!isBar && !isBeat && snapPx < 6) continue;
      ctx.fillStyle = isBar ? C.bar : isBeat ? C.beat : C.snap;
      ctx.fillRect(Math.round(tickToX(t) - sx), 0, 1, h);
    }

    // ноты (только попадающие в видимую область); цвет дорожки, прозрачность — по Velocity
    const pv = drag.current?.preview;
    const selected = new Set(drag.current?.marqueeIds || ui.selectedNoteIds);
    for (const n0 of track.notes) {
      const o = pv?.get(n0.id);
      const n = o ? { ...n0, ...o } : n0;
      const x = tickToX(n.start) - sx;
      const nw = Math.max(3, (n.duration / PPQ) * ppb);
      const y = pitchToY(n.pitch) - sy;
      if (x > w || x + nw < KEY_W || y > h || y + ROW_H < 0) continue;
      ctx.globalAlpha = 0.35 + (0.65 * n.velocity) / 127;
      ctx.fillStyle = track.color;
      ctx.fillRect(x, y + 1, nw - 1, ROW_H - 2);
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(x, y + 1, nw - 1, 1);
      if (selected.has(n.id)) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x + 0.5, y + 1.5, nw - 2, ROW_H - 3);
      }
    }
    ctx.restore();

    // клавиатура
    for (let r = r0; r <= r1; r++) {
      const pitch = MAX_PITCH - r;
      const y = r * ROW_H - sy;
      ctx.fillStyle = isBlackKey(pitch) ? C.keyBlack : C.keyWhite;
      ctx.fillRect(0, y, isBlackKey(pitch) ? KEY_W * 0.62 : KEY_W - 1, ROW_H - 1);
      if (pitch % 12 === 0) {
        ctx.fillStyle = C.keyText;
        ctx.font = '10px system-ui, sans-serif';
        ctx.textBaseline = 'middle';
        ctx.fillText(noteName(pitch), KEY_W - 26, y + ROW_H / 2);
      }
    }
  }

  function drawOverlay(ctx, v) {
    const m = drag.current?.kind === 'marquee' ? drag.current : null;
    if (m) {
      const x = Math.min(m.cx0, m.cx1) - v.sx;
      const y = Math.min(m.cy0, m.cy1) - v.sy;
      ctx.fillStyle = C.marquee;
      ctx.fillRect(x, y, Math.abs(m.cx1 - m.cx0), Math.abs(m.cy1 - m.cy0));
      ctx.strokeStyle = C.head;
      ctx.strokeRect(x + 0.5, y + 0.5, Math.abs(m.cx1 - m.cx0), Math.abs(m.cy1 - m.cy0));
    }
    if (!track) return;
    const x = tickToX(engine.getTick()) - v.sx;
    if (x < KEY_W || x > v.w) return;
    ctx.fillStyle = C.head;
    ctx.fillRect(Math.round(x) - 0.5, 0, 1.5, v.h);
  }

  function beginDrag(mode, notes, primaryId, p) {
    drag.current = {
      kind: 'notes', mode, cx0: p.cx, cy0: p.cy, primary: primaryId, lastDP: 0, preview: null,
      orig: notes.map((n) => ({ id: n.id, start: n.start, duration: n.duration, pitch: n.pitch })),
    };
  }

  function onPointerDown(e, p) {
    if (!track) return;
    if (p.x < KEY_W) { engine.previewNote(track, clamp(yToPitch(p.cy), MIN_PITCH, MAX_PITCH)); return; }
    const hit = hitTest(p.cx, p.cy);

    if (e.button === 2) { // правая кнопка — удалить ноту
      if (hit) {
        dispatch({ type: 'DELETE_NOTES', trackId: track.id, ids: [hit.note.id] });
        setUi({ selectedNoteIds: ui.selectedNoteIds.filter((id) => id !== hit.note.id) });
      }
      return;
    }
    if (e.button !== 0) return;

    if (hit) {
      let sel = ui.selectedNoteIds;
      if (e.shiftKey) { // Shift + клик — добавить/убрать из выделения
        sel = sel.includes(hit.note.id) ? sel.filter((id) => id !== hit.note.id) : [...sel, hit.note.id];
        setUi({ selectedNoteIds: sel });
        return;
      }
      if (!sel.includes(hit.note.id)) sel = [hit.note.id];
      setUi({ selectedNoteIds: sel });
      beginDrag(hit.resize ? 'resize' : 'move', track.notes.filter((n) => sel.includes(n.id)), hit.note.id, p);
    } else if (e.shiftKey) { // рамка выделения
      drag.current = { kind: 'marquee', cx0: p.cx, cy0: p.cy, cx1: p.cx, cy1: p.cy, marqueeIds: [] };
    } else { // клик по пустой ячейке — добавить ноту
      const note = {
        id: uid(),
        pitch: clamp(yToPitch(p.cy), MIN_PITCH, MAX_PITCH),
        start: Math.max(0, Math.floor(xToTick(p.cx) / snap) * snap),
        duration: DEFAULT_LEN,
        velocity: 100,
      };
      dispatch({ type: 'ADD_NOTE', trackId: track.id, note });
      setUi({ selectedNoteIds: [note.id] });
      engine.previewNote(track, note.pitch, note.velocity);
      beginDrag('move', [note], note.id, p);
    }
  }

  function onPointerMove(e, p) {
    const d = drag.current;
    if (!d) {
      const hit = p.x >= KEY_W ? hitTest(p.cx, p.cy) : null;
      e.currentTarget.style.cursor = p.x < KEY_W ? 'pointer' : !hit ? 'crosshair' : hit.resize ? 'ew-resize' : 'grab';
      return;
    }
    if (d.kind === 'marquee') {
      d.cx1 = p.cx; d.cy1 = p.cy;
      const x0 = Math.min(d.cx0, d.cx1), x1 = Math.max(d.cx0, d.cx1);
      const y0 = Math.min(d.cy0, d.cy1), y1 = Math.max(d.cy0, d.cy1);
      d.marqueeIds = track.notes.filter((n) => {
        const nx = tickToX(n.start);
        const ny = pitchToY(n.pitch);
        return nx + (n.duration / PPQ) * ppb >= x0 && nx <= x1 && ny + ROW_H >= y0 && ny <= y1;
      }).map((n) => n.id);
      cv.current.invalidate();
      return;
    }

    // смещение курсора -> тики (с привязкой к шагу) и строки; значения считаются от исходных,
    // поэтому группа нот сохраняет взаимное расположение
    let dT = Math.round((((p.cx - d.cx0) / ppb) * PPQ) / snap) * snap;
    const preview = new Map();
    if (d.mode === 'move') {
      let dP = -Math.round((p.cy - d.cy0) / ROW_H);
      dT = Math.max(dT, -Math.min(...d.orig.map((o) => o.start)));
      dP = clamp(dP, MIN_PITCH - Math.min(...d.orig.map((o) => o.pitch)), MAX_PITCH - Math.max(...d.orig.map((o) => o.pitch)));
      d.orig.forEach((o) => preview.set(o.id, { start: o.start + dT, pitch: o.pitch + dP, duration: o.duration }));
      if (dP !== d.lastDP) { // смена высоты — короткий звук предпрослушивания
        d.lastDP = dP;
        engine.previewNote(track, preview.get(d.primary).pitch, 100, 0.15);
      }
    } else {
      d.orig.forEach((o) => preview.set(o.id, { start: o.start, pitch: o.pitch, duration: Math.max(snap, o.duration + dT) }));
    }
    d.preview = preview;
    cv.current.invalidate();
  }

  function onPointerUp() {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.kind === 'marquee') setUi({ selectedNoteIds: d.marqueeIds });
    else if (d.preview) {
      // в модель изменения передаются одним действием при отпускании кнопки
      const updates = d.orig
        .map((o) => ({ id: o.id, ...d.preview.get(o.id) }))
        .filter((u) => { const o = d.orig.find((x) => x.id === u.id); return u.start !== o.start || u.pitch !== o.pitch || u.duration !== o.duration; });
      if (updates.length) dispatch({ type: 'UPDATE_NOTES', trackId: track.id, updates });
    }
    cv.current.invalidate();
  }

  const zoom = (dir) => setUi((s) => ({ pxPerBeat: clamp(Math.round(s.pxPerBeat * (dir > 0 ? 1.25 : 0.8)), 40, 320) }));

  // при выборе дорожки показываем область около C5
  useEffect(() => {
    const el = cv.current?.scrollEl();
    if (el) el.scrollTop = pitchToY(76);
  }, [track?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { cv.current?.invalidate(); }, [ui.playing]);

  return (
    <div className="pianoroll">
      {!track && <div className="empty-hint">Выберите MIDI-дорожку, чтобы редактировать ноты</div>}
      <ScrollCanvas
        ref={cv}
        contentW={KEY_W + (total / PPQ) * ppb + 40}
        contentH={ROWS * ROW_H}
        draw={draw}
        drawOverlay={drawOverlay}
        animate={ui.playing}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onZoom={zoom}
      />
    </div>
  );
}
