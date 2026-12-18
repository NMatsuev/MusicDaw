import { createEffect, setParam } from './effects.js';

// Граф обработки дорожки: источник -> цепочка эффектов -> громкость -> панорама -> мастер-шина
// Один и тот же класс используется при воспроизведении и при экспорте (OfflineAudioContext)
export class TrackChannel {
  constructor(ctx, dest) {
    this.ctx = ctx;
    this.input = ctx.createGain(); // шина инструмента / клипов
    this.gain = ctx.createGain();
    this.panner = ctx.createStereoPanner();
    this.input.connect(this.gain);
    this.gain.connect(this.panner);
    this.panner.connect(dest);
    this.fx = [];
    this.sig = '';
    this.effectsRef = null;
  }

  setEffects(list) {
    this.effectsRef = list;
    const active = list.filter((e) => e.enabled);
    const sig = active.map((e) => e.id + e.type).join('|');
    if (sig !== this.sig) {
      // структура цепочки изменилась — пересобираем узлы
      this.input.disconnect();
      this.fx.forEach((f) => f.fx.dispose());
      this.fx = active.map((e) => ({ id: e.id, fx: createEffect(this.ctx, e.type) }));
      let prev = this.input;
      for (const { fx } of this.fx) { prev.connect(fx.input); prev = fx.output; }
      prev.connect(this.gain);
      this.sig = sig;
    }
    // числовые параметры меняются без переподключения
    active.forEach((e, i) => this.fx[i].fx.setParams(e.params));
  }

  setMix(track, audible) {
    setParam(this.ctx, this.gain.gain, audible ? track.volume : 0);
    setParam(this.ctx, this.panner.pan, track.pan);
  }

  dispose() {
    this.fx.forEach((f) => f.fx.dispose());
    [this.input, this.gain, this.panner].forEach((n) => n.disconnect());
  }
}
