// Один голос синтезатора: генератор -> фильтр НЧ -> огибающая громкости
export class SynthVoice {
  constructor(ctx, dest, settings, pitch, velocity, live) {
    this.ctx = ctx;
    this.s = settings;
    this.live = live;
    this.peak = (0.25 * velocity) / 127; // запас по амплитуде при нескольких нотах

    this.osc = ctx.createOscillator();
    this.osc.type = settings.waveform;
    this.osc.frequency.value = 440 * 2 ** ((pitch - 69) / 12);

    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = settings.cutoff;
    this.filter.Q.value = settings.resonance;

    this.env = ctx.createGain();
    this.env.gain.value = 0;

    this.osc.connect(this.filter);
    this.filter.connect(this.env);
    this.env.connect(dest);

    live?.add(this);
    this.osc.onended = () => {
      this.osc.disconnect(); this.filter.disconnect(); this.env.disconnect();
      live?.delete(this);
    };
  }

  start(t0) {
    const { attack, decay, sustain } = this.s;
    const g = this.env.gain;
    const a = Math.max(attack, 0.002);
    g.setValueAtTime(0, t0);
    g.linearRampToValueAtTime(this.peak, t0 + a);
    g.setTargetAtTime(this.peak * sustain, t0 + a, Math.max(decay, 0.001) / 3);
    this.osc.start(t0);
  }

  release(tOff) {
    const g = this.env.gain;
    const rel = Math.max(this.s.release, 0.005);
    if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(tOff);
    else g.cancelScheduledValues(tOff);
    g.setTargetAtTime(0, tOff, rel / 3);
    this.osc.stop(tOff + rel + 0.05);
  }

  // Быстрая остановка (Stop): короткий спад, чтобы не было щелчка
  kill(now) {
    try {
      this.env.gain.cancelScheduledValues(now);
      this.env.gain.setTargetAtTime(0, now, 0.01);
      this.osc.stop(now + 0.06);
    } catch { /* генератор уже остановлен */ }
  }
}
