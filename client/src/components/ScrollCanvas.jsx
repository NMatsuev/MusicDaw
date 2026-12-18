import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';

// Прокручиваемая область с двумя canvas размером с видимую часть (а не со всё содержимое):
// базовый слой перерисовывается при изменении данных, слой-оверлей (указатель
// воспроизведения, рамка выделения) — отдельно и часто. Полосы прокрутки — нативные.
// `left` — липкая колонка слева (например, список дорожек), занимает leftWidth пикселей.
export const ScrollCanvas = forwardRef(function ScrollCanvas(
  {
    left = null, leftWidth = 0, contentW, contentH, draw, drawOverlay, animate = false,
    onPointerDown, onPointerMove, onPointerUp, onDoubleClick, onDragOver, onDrop, onContextMenu, onZoom,
    className = '',
  },
  ref,
) {
  const scrollRef = useRef(null);
  const stickyRef = useRef(null);
  const baseRef = useRef(null);
  const overRef = useRef(null);
  const sizeRef = useRef({ w: 300, h: 200 });
  const [size, setSize] = useState(sizeRef.current);
  const fns = useRef({});
  fns.current = { draw, drawOverlay, onZoom };
  const raf = useRef(0);

  const paint = useCallback((canvas, fn) => {
    const sc = scrollRef.current;
    if (!canvas || !fn || !sc) return;
    const { w, h } = sizeRef.current;
    const dpr = window.devicePixelRatio || 1;
    const c = canvas.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    fn(c, { sx: sc.scrollLeft, sy: sc.scrollTop, w, h });
  }, []);

  const invalidate = useCallback(() => {
    if (raf.current) return;
    raf.current = requestAnimationFrame(() => {
      raf.current = 0;
      paint(baseRef.current, fns.current.draw);
      paint(overRef.current, fns.current.drawOverlay);
    });
  }, [paint]);

  const invalidateOverlay = useCallback(() => paint(overRef.current, fns.current.drawOverlay), [paint]);

  useImperativeHandle(ref, () => ({
    invalidate, invalidateOverlay,
    scrollEl: () => scrollRef.current,
    view: () => ({ sx: scrollRef.current.scrollLeft, sy: scrollRef.current.scrollTop, ...sizeRef.current }),
  }), [invalidate, invalidateOverlay]);

  // размер видимой области
  useLayoutEffect(() => {
    const sc = scrollRef.current;
    const measure = () => {
      const next = { w: Math.max(50, sc.clientWidth - leftWidth), h: Math.max(50, sc.clientHeight) };
      if (next.w !== sizeRef.current.w || next.h !== sizeRef.current.h) {
        sizeRef.current = next;
        setSize(next);
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(sc);
    return () => ro.disconnect();
  }, [leftWidth]);

  // размер canvas с учётом devicePixelRatio
  useLayoutEffect(() => {
    const dpr = window.devicePixelRatio || 1;
    [baseRef.current, overRef.current].forEach((cv) => {
      cv.width = Math.round(size.w * dpr);
      cv.height = Math.round(size.h * dpr);
    });
  }, [size]);

  // любое обновление данных родителя (новая функция draw) -> перерисовка
  useEffect(() => { invalidate(); });

  // анимация указателя воспроизведения
  useEffect(() => {
    if (!animate) return undefined;
    let id;
    const loop = () => { invalidateOverlay(); id = requestAnimationFrame(loop); };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [animate, invalidateOverlay]);

  // Ctrl + колесо — масштаб (нативный обработчик, чтобы отменить масштабирование страницы)
  useEffect(() => {
    const sc = scrollRef.current;
    const onWheel = (e) => {
      if (e.ctrlKey && fns.current.onZoom) { e.preventDefault(); fns.current.onZoom(e.deltaY < 0 ? 1 : -1); }
    };
    sc.addEventListener('wheel', onWheel, { passive: false });
    return () => sc.removeEventListener('wheel', onWheel);
  }, []);

  const wrap = (fn) => (e) => {
    if (!fn) return;
    const r = stickyRef.current.getBoundingClientRect();
    const sc = scrollRef.current;
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    fn(e, { x, y, cx: x + sc.scrollLeft, cy: y + sc.scrollTop });
  };

  return (
    <div ref={scrollRef} className={`sc-scroll ${className}`} onScroll={invalidate}>
      <div style={{ display: 'flex', width: leftWidth + contentW, height: contentH, minWidth: '100%' }}>
        {left}
        <div style={{ width: contentW, height: contentH, position: 'relative', flex: 'none' }}>
          <div
            ref={stickyRef}
            className="sc-sticky"
            style={{ left: leftWidth, width: size.w, height: size.h }}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture?.(e.pointerId); wrap(onPointerDown)(e); }}
            onPointerMove={wrap(onPointerMove)}
            onPointerUp={wrap(onPointerUp)}
            onDoubleClick={wrap(onDoubleClick)}
            onDragOver={wrap(onDragOver)}
            onDrop={wrap(onDrop)}
            onContextMenu={(e) => { e.preventDefault(); onContextMenu?.(e); }}
          >
            <canvas ref={baseRef} style={{ width: size.w, height: size.h }} />
            <canvas ref={overRef} style={{ width: size.w, height: size.h }} />
          </div>
        </div>
      </div>
    </div>
  );
});
