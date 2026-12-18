import { barTicks, beatTicks, projectTicks, tickSec } from '../utils/ticks.js';
import { scheduleWindow } from './schedule.js';

const LOOKAHEAD = 0.1; // горизонт упреждения, с
const INTERVAL = 25; // период таймера, мс
const TAIL = 1.5; // «хвост» после конца проекта, с

// Таймер работает в Web Worker: не замедляется в фоновой вкладке
const WORKER_SRC = `let id=null;onmessage=e=>{clearInterval(id);if(e.data==='start'){id=setInterval(()=>postMessage(0),${INTERVAL});}};`;

// Планировщик с упреждением: JS-таймер «заглядывает вперёд» и передаёт звуку события
// с точным временем в шкале AudioContext.currentTime. Положение определяется опорной
// точкой (anchorTime, anchorTick).
export class Sequencer {
  constructor(engine) {
    this.engine = engine;
    this.playing = false;
    this.idleTick = 0;
    this.live = new Set();
    this.worker = null;
    this.getProject = () => null;
    this.getLoop = () => null;
    this.isMetronome = () => false;
    this.onStop = null;
  }

  get ctx() { return this.engine.ctx; }

  timeOf = (tick) => this.anchorTime + (tick - this.anchorTick) * tickSec(this.bpm);

  tickAt(time) { return this.anchorTick + (time - this.anchorTime) / tickSec(this.bpm); }

  getTick() {
    if (!this.playing) return this.idleTick;
    return Math.max(this.anchorTick, this.tickAt(this.ctx.currentTime));
  }

  start(fromTick = this.idleTick) {
    if (this.playing) return;
    const p = this.getProject();
    if (!p) return;
    this.bpm = p.bpm;
    this.anchorTime = this.ctx.currentTime + 0.05;
    this.anchorTick = fromTick;
    this.scheduledTick = fromTick;
    this.first = true;
    this.playing = true;
    const blob = new Blob([WORKER_SRC], { type: 'text/javascript' });
    this.workerUrl = URL.createObjectURL(blob);
    this.worker = new Worker(this.workerUrl);
    this.worker.onmessage = () => this.tick();
    this.worker.postMessage('start');
    this.tick();
  }

  seek(tick) {
    if (!this.playing) { this.idleTick = tick; return; }
    this.killLive();
    this.anchorTime = this.ctx.currentTime + 0.05;
    this.anchorTick = tick;
    this.scheduledTick = tick;
    this.first = true;
  }

  stop() {
    if (!this.playing) { this.idleTick = 0; return; }
    this.playing = false;
    this.worker?.postMessage('stop');
    this.worker?.terminate();
    this.worker = null;
    if (this.workerUrl) URL.revokeObjectURL(this.workerUrl);
    this.killLive();
    this.idleTick = 0; // Stop возвращает позицию в начало
    this.onStop?.();
  }

  killLive() {
    const now = this.ctx.currentTime;
    for (const v of [...this.live]) v.kill(now);
    this.live.clear();
  }

  tick() {
    const p = this.getProject();
    if (!this.playing || !p) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    if (p.bpm !== this.bpm) { // темп изменён во время воспроизведения: новая опорная точка
      this.anchorTick = this.tickAt(now);
      this.anchorTime = now;
      this.bpm = p.bpm;
    }

    const endTick = projectTicks(p);
    const loop = this.getLoop();
    const limit = loop ? Math.min(loop.end, endTick) : endTick;
    const to = Math.min(this.tickAt(now + LOOKAHEAD), limit);

    if (to > this.scheduledTick) {
      scheduleWindow({
        ctx, project: p, channels: this.engine.channels, buffers: this.engine.buffers,
        timeOf: this.timeOf, from: this.scheduledTick, to, live: this.live, first: this.first,
        cut: loop ? limit : Infinity,
      });
      if (this.isMetronome()) this.clicks(p, this.scheduledTick, to);
      this.first = false;
      this.scheduledTick = to;
    }

    if (this.scheduledTick >= limit) {
      if (loop) { // конец цикла: опорная точка сдвигается к началу диапазона
        this.anchorTime = this.timeOf(limit);
        this.anchorTick = loop.start;
        this.scheduledTick = loop.start;
        this.first = true;
      } else if (now > this.timeOf(endTick) + TAIL) {
        this.stop();
      }
    }
  }

  clicks(p, from, to) {
    const ctx = this.ctx;
    const bt = beatTicks(p.timeSignature.denominator);
    const perBar = p.timeSignature.numerator;
    for (let b = Math.ceil(from / bt); b * bt < to; b++) {
      const t = this.timeOf(b * bt);
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.frequency.value = b % perBar === 0 ? 1500 : 1000;
      g.gain.setValueAtTime(0.3, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
      osc.connect(g);
      g.connect(this.engine.master);
      osc.start(t);
      osc.stop(t + 0.04);
    }
  }

  // Размер такта для интерфейса
  barTicksOf(p) { return barTicks(p.timeSignature); }
}
