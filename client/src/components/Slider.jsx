import { memo } from 'react';

// Ползунок с подписью; log — логарифмическая шкала (частота среза фильтра)
export const Slider = memo(function Slider({ label, value, min, max, step = 0.01, onChange, format, log = false, defaultValue }) {
  const toPos = (v) => (log ? Math.log(v / min) / Math.log(max / min) : v);
  const fromPos = (p) => (log ? min * (max / min) ** p : p);
  return (
    <label className="slider">
      <span className="slider-head">
        <span>{label}</span>
        <output>{format ? format(value) : value}</output>
      </span>
      <input
        type="range"
        min={log ? 0 : min}
        max={log ? 1 : max}
        step={log ? 0.001 : step}
        value={toPos(value)}
        onChange={(e) => onChange(Number(fromPos(Number(e.target.value)).toFixed(4)))}
        onDoubleClick={defaultValue !== undefined ? () => onChange(defaultValue) : undefined}
      />
    </label>
  );
});
