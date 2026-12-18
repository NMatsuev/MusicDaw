import { useRef } from 'react';

export function Splitter({ orientation, value, min, getMax, onChange, onReset, invert = false, label, className = '' }) {
  const start = useRef(null);
  const vertical = orientation === 'vertical';
  const sign = invert ? -1 : 1;
  const clampTo = (v) => Math.round(Math.min(Math.max(v, min), Math.max(min, getMax())));

  const onPointerDown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    start.current = { pos: vertical ? e.clientX : e.clientY, value };
    document.body.classList.add(vertical ? 'is-resizing-col' : 'is-resizing-row');
  };
  const onPointerMove = (e) => {
    if (!start.current) return;
    const pos = vertical ? e.clientX : e.clientY;
    onChange(clampTo(start.current.value + sign * (pos - start.current.pos)));
  };
  const end = () => {
    start.current = null;
    document.body.classList.remove('is-resizing-col', 'is-resizing-row');
  };
  const onKeyDown = (e) => {
    const dir = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
    if (!dir || (vertical ? e.key === 'ArrowUp' || e.key === 'ArrowDown' : e.key === 'ArrowLeft' || e.key === 'ArrowRight')) return;
    e.preventDefault();
    onChange(clampTo(value + sign * dir * (e.shiftKey ? 64 : 16)));
  };

  return (
    <div role="separator" tabIndex={0} aria-label={label} aria-orientation={vertical ? 'vertical' : 'horizontal'}
      aria-valuenow={Math.round(value)} aria-valuemin={min}
      className={`splitter ${vertical ? 'v' : 'h'} ${className}`}
      title={`${label} (двойной клик — сбросить)`}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={end} onPointerCancel={end}
      onLostPointerCapture={end} onDoubleClick={onReset} onKeyDown={onKeyDown} />
  );
}