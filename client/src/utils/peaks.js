// Огибающая формы волны: максимум модуля на каждые BUCKET отсчётов (кэшируется по AudioBuffer)
const BUCKET = 256;
const cache = new WeakMap();

export function getPeaks(buffer) {
  let p = cache.get(buffer);
  if (p) return p;
  const data = buffer.getChannelData(0);
  const n = Math.ceil(data.length / BUCKET);
  p = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let max = 0;
    const end = Math.min(data.length, (i + 1) * BUCKET);
    for (let j = i * BUCKET; j < end; j++) {
      const v = Math.abs(data[j]);
      if (v > max) max = v;
    }
    p[i] = max;
  }
  cache.set(buffer, p);
  return p;
}

export const peakBucketSec = (buffer) => BUCKET / buffer.sampleRate;
