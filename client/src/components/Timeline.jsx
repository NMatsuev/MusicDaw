import { useEffect, useRef } from 'react';
import { engine } from '../audio/AudioEngine.js';
import { ScrollCanvas } from './ScrollCanvas.jsx';
import { TrackList } from './TrackList.jsx';
import { useProjectDispatch, useProjectState } from '../context/ProjectContext.jsx';
import { useUi } from '../context/UiContext.jsx';
import { useClipPlacement } from '../hooks/useClipPlacement.js';
import { FOOTER_H, LEFT_W, RULER_H, TRACK_H } from '../utils/layout.js';
import { PPQ, barTicks, beatTicks, clamp, projectTicks, secToTicks, ticksToSec } from '../utils/ticks.js';
import { getPeaks, peakBucketSec } from '../utils/peaks.js';

const C = {
  bg: '#171c27', alt: '#1a202c', sel: '#1f2736', beat: '#242c3b', bar: '#34405a',
  ruler: '#10141c', text: '#8e98ad', head: '#4dd6c1', loop: 'rgba(77,214,193,0.13)',
};
const EDGE = 6;
const withAlpha = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};

// Таймлайн: линейка тактов, полосы дорожек, миниатюры MIDI-партий, аудиоклипы с формой волны
export function Timeline() {
  const { project } = useProjectState();
  const dispatch = useProjectDispatch();
  const { ui, setUi } = useUi();
  const placeClip = useClipPlacement();
  const cv = useRef(null);
  const drag = useRef(null);
  const ppb = ui.tlPxPerBeat;
  const px = (tick) => (tick / PPQ) * ppb;
  const bpm = project.bpm;
  const ts = project.timeSignature;
  const barT = barTicks(ts);
  const beatT = beatTicks(ts.denominator);
  const total = projectTicks(project);
  const trackIndex = (id) => project.tracks.findIndex((t) => t.id === id);
  const laneOf = (cy) => Math.floor((cy - RULER_H) / TRACK_H);
  const clipLen = (c) => px(secToTicks(c.duration, bpm));

  const hitClip = (cx, cy) => {
    const t = project.tracks[laneOf(cy)];
    if (!t || t.type !== 'audio') return null;
    for (let i = t.clips.length - 1; i >= 0; i--) {
      const c = t.clips[i];
      const x0 = px(c.start);
      const x1 = x0 + clipLen(c);
      if (cx >= x0 && cx <= x1) {
        const mode = cx - x0 < EDGE ? 'trimL' : x1 - cx < EDGE ? 'trimR' : 'move';
        return { clip: c, track: t, mode };
      }
    }
    return null;
  };

  const fileDuration = (fileId) => project.audioFiles.find((f) => f.id === fileId)?.durationSec ?? Infinity;

  function draw(ctx, v) {
    const { sx, sy, w, h } = v;
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, w, h);

    // полосы дорожек
    project.tracks.forEach((t, i) => {
      const y = RULER_H + i * TRACK_H - sy;
      if (y > h || y + TRACK_H < 0) return;
      ctx.fillStyle = t.id === ui.selectedTrackId ? C.sel : i % 2 ? C.alt : C.bg;
      ctx.fillRect(0, y, w, TRACK_H);
      ctx.fillStyle = C.beat;
      ctx.fillRect(0, y + TRACK_H - 1, w, 1);
    });

    // линии долей и тактов
    const t0 = Math.max(0, Math.floor(((sx / ppb) * PPQ) / beatT) * beatT);
    for (let t = t0; t <= ((sx + w) / ppb) * PPQ && t <= total; t += beatT) {
      const x = Math.round(px(t) - sx) + 0.5;
      const isBar = t % barT === 0;
      if (!isBar && ppb < 10) continue;
      ctx.fillStyle = isBar ? C.bar : C.beat;
      ctx.fillRect(x, RULER_H, 1, h);
    }

    // диапазон цикла
    const loop = drag.current?.loopPreview || (ui.loopOn && ui.loopRange);
    if (loop) {
      ctx.fillStyle = C.loop;
      ctx.fillRect(px(loop.start) - sx, RULER_H, px(loop.end - loop.start), h);
    }

    // содержимое дорожек (с учётом промежуточного состояния перетаскивания клипа)
    const pv = drag.current?.preview;
    project.tracks.forEach((t, i) => {
      const y0 = RULER_H + i * TRACK_H - sy;
      if (y0 > h || y0 + TRACK_H < 0) return;
      if (t.type === 'midi') drawMidiPart(ctx, t, y0, sx);
    });
    project.tracks.forEach((t, i) => {
      t.clips.forEach((c) => {
        let clip = c;
        let lane = i;
        if (pv && pv.clipId === c.id) { clip = { ...c, ...pv.patch }; lane = trackIndex(pv.trackId); }
        drawClip(ctx, clip, project.tracks[lane], RULER_H + lane * TRACK_H - sy, sx, w);
      });
    });

    drawRuler(ctx, sx, w, loop);
  }

  function drawMidiPart(ctx, t, y0, sx) {
    if (!t.notes.length) return;
    let lo = 127, hi = 0, s0 = Infinity, s1 = 0;
    for (const n of t.notes) {
      lo = Math.min(lo, n.pitch); hi = Math.max(hi, n.pitch);
      s0 = Math.min(s0, n.start); s1 = Math.max(s1, n.start + n.duration);
    }
    const x0 = px(s0) - sx;
    ctx.fillStyle = withAlpha(t.color, 0.14);
    ctx.fillRect(x0, y0 + 6, px(s1 - s0), TRACK_H - 12);
    ctx.fillStyle = t.color;
    const span = Math.max(hi - lo, 7);
    const inner = TRACK_H - 20;
    for (const n of t.notes) {
      const y = y0 + 10 + inner - ((n.pitch - lo + (span - (hi - lo)) / 2) / span) * inner - 2;
      ctx.globalAlpha = 0.4 + (0.6 * n.velocity) / 127;
      ctx.fillRect(px(n.start) - sx, y, Math.max(2, px(n.duration)), 2.5);
    }
    ctx.globalAlpha = 1;
  }

  function drawClip(ctx, clip, track, y0, sx, vw) {
    const x0 = px(clip.start) - sx;
    const wClip = clipLen(clip);
    if (x0 > vw || x0 + wClip < 0) return;
    const selected = clip.id === ui.selectedClipId;
    ctx.fillStyle = withAlpha(track.color, 0.28);
    ctx.fillRect(x0, y0 + 5, wClip, TRACK_H - 10);
    const buf = engine.buffers.get(clip.fileId);
    if (buf) {
      const peaks = getPeaks(buf);
      const bsec = peakBucketSec(buf);
      const mid = y0 + TRACK_H / 2;
      const amp = (TRACK_H - 20) / 2;
      ctx.fillStyle = track.color;
      const from = Math.max(0, Math.floor(-x0));
      const to = Math.min(Math.ceil(wClip), Math.ceil(vw - x0));
      for (let xi = from; xi < to; xi++) {
        const s0 = clip.offset + ticksToSec((xi / ppb) * PPQ, bpm);
        const s1 = clip.offset + ticksToSec(((xi + 1) / ppb) * PPQ, bpm);
        let m = 0;
        for (let b = Math.floor(s0 / bsec); b <= Math.floor(s1 / bsec) && b < peaks.length; b++) m = Math.max(m, peaks[b]);
        const a = Math.max(0.5, m * amp);
        ctx.fillRect(x0 + xi, mid - a, 1, a * 2);
      }
    }
    ctx.strokeStyle = selected ? '#ffffff' : withAlpha(track.color, 0.8);
    ctx.lineWidth = selected ? 2 : 1;
    ctx.strokeRect(x0 + 0.5, y0 + 5.5, wClip - 1, TRACK_H - 11);
    const name = project.audioFiles.find((f) => f.id === clip.fileId)?.name;
    if (name && wClip > 40) {
      ctx.fillStyle = '#e8ebf2';
      ctx.font = '11px system-ui, sans-serif';
      ctx.save();
      ctx.beginPath(); ctx.rect(x0 + 3, y0 + 5, wClip - 6, 16); ctx.clip();
      ctx.fillText(name, x0 + 6, y0 + 17);
      ctx.restore();
    }
  }

  function drawRuler(ctx, sx, w, loop) {
    ctx.fillStyle = C.ruler;
    ctx.fillRect(0, 0, w, RULER_H);
    if (loop) {
      ctx.fillStyle = 'rgba(77,214,193,0.35)';
      ctx.fillRect(px(loop.start) - sx, RULER_H - 5, px(loop.end - loop.start), 5);
    }
    ctx.fillStyle = C.text;
    ctx.font = '11px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    const t0 = Math.max(0, Math.floor(((sx / ppb) * PPQ) / beatT) * beatT);
    for (let t = t0; t <= ((sx + w) / ppb) * PPQ && t <= total; t += beatT) {
      const x = Math.round(px(t) - sx) + 0.5;
      const isBar = t % barT === 0;
      if (!isBar && ppb < 10) continue;
      ctx.fillStyle = isBar ? C.text : C.bar;
      ctx.fillRect(x, isBar ? 8 : 18, 1, isBar ? RULER_H - 8 : RULER_H - 18);
      if (isBar && (ppb * ts.numerator >= 28 || (t / barT) % 2 === 0)) ctx.fillText(String(t / barT + 1), x + 4, 12);
    }
    ctx.fillStyle = '#2a3347';
    ctx.fillRect(0, RULER_H - 1, w, 1);
  }

  function drawOverlay(ctx, v) {
    const x = px(engine.getTick()) - v.sx;
    if (x < -2 || x > v.w + 2) return;
    ctx.fillStyle = C.head;
    ctx.fillRect(Math.round(x) - 0.5, 0, 1.5, v.h);
    ctx.beginPath();
    ctx.moveTo(x - 5, 0); ctx.lineTo(x + 5, 0); ctx.lineTo(x, 8); ctx.closePath();
    ctx.fill();
  }

  // ---- взаимодействие ----
  const snapTo = (t, step) => Math.round(t / step) * step;

  function onPointerDown(e, p) {
    if (e.button !== 0) return;
    if (p.y < RULER_H) { drag.current = { kind: 'ruler', cx0: p.cx, moved: false }; return; }
    const track = project.tracks[laneOf(p.cy)];
    if (!track) { setUi({ selectedClipId: null }); return; }
    setUi({ selectedTrackId: track.id, selectedNoteIds: [] });
    const hit = hitClip(p.cx, p.cy);
    if (!hit) { setUi({ selectedClipId: null }); return; }
    setUi({ selectedClipId: hit.clip.id });
    drag.current = { kind: 'clip', mode: hit.mode, clip: hit.clip, trackId: track.id, cx0: p.cx, preview: null };
  }

  function onPointerMove(e, p) {
    const d = drag.current;
    if (!d) {
      const hit = p.y >= RULER_H ? hitClip(p.cx, p.cy) : null;
      e.currentTarget.style.cursor = !hit ? 'default' : hit.mode === 'move' ? 'grab' : 'ew-resize';
      return;
    }
    if (d.kind === 'ruler') {
      if (Math.abs(p.cx - d.cx0) > 4) d.moved = true;
      if (d.moved) {
        const a = (Math.min(p.cx, d.cx0) / ppb) * PPQ;
        const b = (Math.max(p.cx, d.cx0) / ppb) * PPQ;
        d.loopPreview = {
          start: clamp(Math.floor(a / barT) * barT, 0, total),
          end: clamp(Math.ceil(b / barT) * barT, 0, total),
        };
        cv.current.invalidate();
      }
      return;
    }
    // клип: смещение в тиках с привязкой к четвертной доле
    const dT = snapTo(((p.cx - d.cx0) / ppb) * PPQ, PPQ);
    const c = d.clip;
    let patch = {};
    let trackId = d.trackId;
    if (d.mode === 'move') {
      patch = { start: Math.max(0, c.start + dT) };
      const lane = project.tracks[clamp(laneOf(p.cy), 0, project.tracks.length - 1)];
      if (lane?.type === 'audio') trackId = lane.id;
    } else if (d.mode === 'trimL') {
      const dSec = clamp(ticksToSec(dT, bpm), -Math.min(c.offset, ticksToSec(c.start, bpm)), c.duration - 0.05);
      patch = { start: c.start + Math.round(secToTicks(dSec, bpm)), offset: c.offset + dSec, duration: c.duration - dSec };
    } else {
      const maxDur = fileDuration(c.fileId) - c.offset;
      patch = { duration: clamp(c.duration + ticksToSec(dT, bpm), 0.05, maxDur) };
    }
    d.preview = { clipId: c.id, trackId, patch };
    cv.current.invalidate();
  }

  function onPointerUp(_e, p) {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.kind === 'ruler') {
      if (d.moved && d.loopPreview && d.loopPreview.end > d.loopPreview.start) {
        setUi({ loopRange: d.loopPreview, loopOn: true });
      } else {
        engine.seek(clamp(snapTo((p.cx / ppb) * PPQ, beatT), 0, total));
      }
      cv.current.invalidate();
      return;
    }
    if (d.preview) {
      const { patch, trackId } = d.preview;
      dispatch({ type: 'UPDATE_CLIP', clipId: d.clip.id, patch, toTrackId: trackId });
    }
    cv.current.invalidate();
  }

  const onDoubleClick = (_e, p) => { if (p.y < RULER_H) setUi({ loopRange: null, loopOn: false }); };

  function onDrop(e, p) {
    e.preventDefault();
    const fileId = Number(e.dataTransfer.getData('application/x-daw-file'));
    const file = project.audioFiles.find((f) => f.id === fileId);
    if (!file) return;
    const lane = project.tracks[laneOf(p.cy)];
    placeClip(file.id, file.durationSec, {
      trackId: lane?.id,
      start: snapTo((p.cx / ppb) * PPQ, PPQ),
    });
  }

  const zoom = (dir) => setUi((s) => ({ tlPxPerBeat: clamp(Math.round(s.tlPxPerBeat * (dir > 0 ? 1.25 : 0.8)), 6, 80) }));

  useEffect(() => { cv.current?.invalidate(); }, [ui.playing]);

  const contentW = Math.max(px(total) + 40, 200);
  const contentH = RULER_H + project.tracks.length * TRACK_H + FOOTER_H;

  return (
    <ScrollCanvas
      ref={cv}
      className="timeline"
      left={<TrackList />}
      leftWidth={LEFT_W}
      contentW={contentW}
      contentH={contentH}
      draw={draw}
      drawOverlay={drawOverlay}
      animate={ui.playing}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onDoubleClick={onDoubleClick}
      onDragOver={(e) => { e.preventDefault(); }}
      onDrop={onDrop}
      onZoom={zoom}
    />
  );
}
