import { EFFECT_DEFS, defaultParams } from './effectDefs.js';

// Параметры меняются сглаженно (setTargetAtTime), чтобы не было щелчков;
// в OfflineAudioContext значение задаётся сразу
export function setParam(ctx, param, value) {
  if (typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext) param.value = value;
  else param.setTargetAtTime(value, ctx.currentTime, 0.01);
}

// Импульсная характеристика реверберации: белый шум с экспоненциальным затуханием
function impulse(ctx, decay) {
  const len = Math.max(1, Math.floor(ctx.sampleRate * decay));
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp((-5 * i) / len);
  }
  return buf;
}

function makeReverb(ctx) {
  const input = ctx.createGain();
  const output = ctx.createGain();
  const dry = ctx.createGain();
  const wet = ctx.createGain();
  input.connect(dry);
  dry.connect(output);
  wet.connect(output);
  let conv = null;
  let decayNow = null;
  return {
    input, output,
    setParams(p) {
      const { decay, mix } = { ...defaultParams('reverb'), ...p };
      if (decay !== decayNow) {
        if (conv) { input.disconnect(conv); conv.disconnect(); }
        conv = ctx.createConvolver();
        conv.buffer = impulse(ctx, decay);
        input.connect(conv);
        conv.connect(wet);
        decayNow = decay;
      }
      setParam(ctx, dry.gain, 1 - mix);
      setParam(ctx, wet.gain, mix);
    },
    dispose() { [input, output, dry, wet, conv].forEach((n) => n && n.disconnect()); },
  };
}

function makeDelay(ctx) {
  const input = ctx.createGain();
  const output = ctx.createGain();
  const dry = ctx.createGain();
  const wet = ctx.createGain();
  const delay = ctx.createDelay(2);
  const fb = ctx.createGain();
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 4000; // мягкие повторы
  input.connect(dry); dry.connect(output);
  input.connect(delay); delay.connect(lp); lp.connect(wet); wet.connect(output);
  lp.connect(fb); fb.connect(delay);
  return {
    input, output,
    setParams(p) {
      const { time, feedback, mix } = { ...defaultParams('delay'), ...p };
      setParam(ctx, delay.delayTime, time);
      setParam(ctx, fb.gain, feedback);
      setParam(ctx, dry.gain, 1 - mix);
      setParam(ctx, wet.gain, mix);
    },
    dispose() { [input, output, dry, wet, delay, fb, lp].forEach((n) => n.disconnect()); },
  };
}

function makeCompressor(ctx) {
  const node = ctx.createDynamicsCompressor();
  return {
    input: node, output: node,
    setParams(p) {
      const v = { ...defaultParams('compressor'), ...p };
      setParam(ctx, node.threshold, v.threshold);
      setParam(ctx, node.knee, v.knee);
      setParam(ctx, node.ratio, v.ratio);
      setParam(ctx, node.attack, v.attack);
      setParam(ctx, node.release, v.release);
    },
    dispose() { node.disconnect(); },
  };
}

const FACTORIES = { reverb: makeReverb, delay: makeDelay, compressor: makeCompressor };

export function createEffect(ctx, type) {
  if (!EFFECT_DEFS[type]) throw new Error(`Неизвестный эффект: ${type}`);
  return FACTORIES[type](ctx);
}
