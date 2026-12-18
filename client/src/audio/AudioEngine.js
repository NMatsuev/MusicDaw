import { Sequencer } from './Sequencer.js';
import { TrackChannel } from './TrackChannel.js';
import { SynthVoice } from './SynthVoice.js';
import { isAudible } from './schedule.js';
import { api } from '../api/client.js';

// Звуковой движок: не зависит от React, интерфейс обращается к единому объекту engine
class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.channels = new Map();
    this.buffers = new Map(); // fileId -> AudioBuffer
    this.sequencer = null;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC({ latencyHint: 'interactive' });
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.9;
      this.master.connect(this.ctx.destination);
      this.sequencer = new Sequencer(this);
    }
    return this.ctx;
  }

  // Браузер требует жеста пользователя — вызывается из обработчика кнопки Play
  async resume() {
    this.ensure();
    if (this.ctx.state !== 'running') await this.ctx.resume();
  }

  bind({ getProject, getLoop, isMetronome, onStop }) {
    this.ensure();
    Object.assign(this.sequencer, { getProject, getLoop, isMetronome, onStop });
  }

  // Приводит графы дорожек в соответствие с моделью проекта
  syncProject(project) {
    const ctx = this.ensure();
    const ids = new Set(project.tracks.map((t) => t.id));
    for (const [id, ch] of this.channels) {
      if (!ids.has(id)) { ch.dispose(); this.channels.delete(id); }
    }
    const anySolo = project.tracks.some((t) => t.solo);
    for (const t of project.tracks) {
      let ch = this.channels.get(t.id);
      if (!ch) { ch = new TrackChannel(ctx, this.master); this.channels.set(t.id, ch); }
      if (ch.effectsRef !== t.effects) ch.setEffects(t.effects);
      ch.setMix(t, isAudible(t, anySolo));
    }
  }

  async decode(arrayBuffer) {
    this.ensure();
    return this.ctx.decodeAudioData(arrayBuffer);
  }

  async ensureBuffers(project) {
    const used = new Set();
    project.tracks.forEach((t) => t.clips.forEach((c) => used.add(c.fileId)));
    await Promise.all([...used].filter((id) => !this.buffers.has(id)).map(async (id) => {
      try { this.buffers.set(id, await this.decode(await api.fetchSample(id))); }
      catch (e) { console.warn('Не удалось загрузить аудиофайл', id, e); }
    }));
  }

  play() { return this.resume().then(() => this.sequencer.start()); }
  stop() { this.sequencer?.stop(); }
  seek(tick) { this.ensure(); this.sequencer.seek(tick); }
  getTick() { return this.sequencer ? this.sequencer.getTick() : 0; }
  isPlaying() { return !!this.sequencer?.playing; }

  // Перевод метки времени MIDI-события (performance.now) в тики секвенсора
  tickAtTimestamp(ts) {
    const o = this.ctx.getOutputTimestamp();
    return this.sequencer.tickAt(o.contextTime + (ts - o.performanceTime) / 1000);
  }

  // Звучание ноты в реальном времени (предпрослушивание, игра с MIDI-клавиатуры)
  noteOn(track, pitch, velocity = 100) {
    const ch = this.channels.get(track.id);
    if (!ch || !track.synth) return null;
    this.resume();
    const v = new SynthVoice(this.ctx, ch.input, track.synth.settings, pitch, velocity, this.sequencer.live);
    v.start(this.ctx.currentTime);
    return v;
  }

  previewNote(track, pitch, velocity = 100, dur = 0.25) {
    const v = this.noteOn(track, pitch, velocity);
    v?.release(this.ctx.currentTime + dur);
  }

  reset() {
    this.sequencer?.stop();
    this.channels.forEach((c) => c.dispose());
    this.channels.clear();
    this.buffers.clear();
  }
}

export const engine = new AudioEngine();
