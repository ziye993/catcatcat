import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { cloneKnots, moveAnchor, moveHandle, type BezierKnot } from './bezier';
import {
  COAST_KEY,
  COAST_KNOT_LIMIT,
  activeCoast,
  coastError,
  coastPath,
  coastSamples,
  defaultCoast,
  fittedSea,
} from './coastSettings';
import { applyCoastToIsland, DEFAULT_ISLAND_SHAPE, MAP_WIDTH, MAP_HEIGHT } from './mapData';
import { pointInPolygon } from './islandShape';
import { triangulateCoast } from './triangulateCoast';
import { TownSpritesLayer } from './TownMapArt';
import { layoutFinish, type TownLayout } from './townLayout';
import { spriteBox } from './townSprites';

type Props = {
  layout: TownLayout;
  onClose: () => void;
  onCommit?: (next: TownLayout) => void;
  embedded?: boolean;
};

type Handle = { index: number; kind: 'anchor' | 'in' | 'out' };

export function CoastEditor({ layout, onClose, onCommit, embedded }: Props) {
  const initial = layout.coast && !coastError(layout.coast.knots) ? layout.coast : activeCoast(DEFAULT_ISLAND_SHAPE);
  const [knots, setKnots] = useState(initial.knots);
  const [infiniteSea, setInfiniteSea] = useState(initial.infiniteSea);
  const [autoSea, setAutoSea] = useState(initial.autoSea !== false);
  const [seaWidth, setSeaWidth] = useState(initial.seaWidth);
  const [seaHeight, setSeaHeight] = useState(initial.seaHeight);
  const [selected, setSelected] = useState(0);
  const [error, setError] = useState('');
  const [history, setHistory] = useState<BezierKnot[][]>([]);
  const svg = useRef<SVGSVGElement>(null);
  const [view, setView] = useState({ x: -200, y: -220, w: MAP_WIDTH + 400, h: MAP_HEIGHT + 440 });
  const drag = useRef<{ handle: Handle | null; x: number; y: number; id: number } | null>(null);

  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const matrix = el.getScreenCTM();
      if (!matrix) return;
      const cursor = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
      const factor = Math.exp(Math.max(-0.3, Math.min(0.3, e.deltaY * 0.001)));
      setView((v) => {
        const w = Math.max(300, Math.min(50000, v.w * factor));
        const f = w / v.w;
        return { x: cursor.x + (v.x - cursor.x) * f, y: cursor.y + (v.y - cursor.y) * f, w, h: v.h * f };
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);
  const remember = () => setHistory((h) => [...h.slice(-29), cloneKnots(knots)]);
  const point = (x: number, y: number) => {
    const matrix = svg.current?.getScreenCTM();
    if (!matrix) return null;
    const p = new DOMPoint(x, y).matrixTransform(matrix.inverse());
    return { x: p.x, y: p.y };
  };

  function start(e: PointerEvent<SVGSVGElement>) {
    const p = point(e.clientX, e.clientY);
    if (!p) return;
    const target = e.target as SVGElement;
    const index = target.dataset.index;
    const kind = target.dataset.handle as Handle['kind'];
    const handle = e.button === 0 && index !== undefined ? { index: Number(index), kind } : null;
    if (e.button !== 0 && e.button !== 1) return;
    if (handle) {
      remember();
      setSelected(handle.index);
    }
    drag.current = { handle, x: e.clientX, y: e.clientY, id: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();
  }

  function move(e: PointerEvent<SVGSVGElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const p = point(e.clientX, e.clientY);
    const prev = point(d.x, d.y);
    if (!p || !prev) return;
    if (d.handle) {
      const h = d.handle;
      setKnots((k) =>
        h.kind === 'anchor' ? moveAnchor(k, h.index, p) : moveHandle(k, h.index, h.kind, p, !e.altKey),
      );
    } else {
      setView((v) => ({ ...v, x: v.x - (p.x - prev.x), y: v.y - (p.y - prev.y) }));
    }
    d.x = e.clientX;
    d.y = e.clientY;
    setError('');
  }

  function end(e: PointerEvent<SVGSVGElement>) {
    if (drag.current?.id !== e.pointerId) return;
    drag.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  }

  function scale(factor: number) {
    remember();
    const center = layoutFinish(layout);
    const resize = (p: { x: number; y: number }) => ({
      x: center.x + (p.x - center.x) * factor,
      y: center.y + (p.y - center.y) * factor,
    });
    setKnots((k) => k.map((n) => ({ ...n, p: resize(n.p), hIn: resize(n.hIn), hOut: resize(n.hOut) })));
  }

  function add() {
    if (knots.length >= COAST_KNOT_LIMIT) return;
    remember();
    const list = cloneKnots(knots);
    const a = list[selected];
    const next = (selected + 1) % list.length;
    const b = list[next];
    const mid = (p: { x: number; y: number }, q: { x: number; y: number }) => ({
      x: (p.x + q.x) / 2,
      y: (p.y + q.y) / 2,
    });
    const ab = mid(a.p, a.hOut);
    const bc = mid(a.hOut, b.hIn);
    const cd = mid(b.hIn, b.p);
    const abc = mid(ab, bc);
    const bcd = mid(bc, cd);
    const p = mid(abc, bcd);
    a.hOut = ab;
    b.hIn = cd;
    list.splice(selected + 1, 0, { p, hIn: abc, hOut: bcd, smooth: true });
    setKnots(list);
    setSelected(selected + 1);
  }

  function save() {
    const problem = coastError(knots);
    if (problem) {
      setError(problem);
      return;
    }
    const samples = coastSamples(knots);
    const finish = layoutFinish(layout);
    if (!pointInPolygon(finish, samples)) {
      setError('请让终点留在陆地内，或先在元素编辑器移动终点。');
      return;
    }
    try {
      triangulateCoast(samples);
    } catch {
      setError('轮廓存在重叠节点，请拉开节点后保存。');
      return;
    }
    const lengths = [0];
    samples.forEach((a, i) => {
      const b = samples[(i + 1) % samples.length];
      lengths.push(lengths[i] + Math.hypot(a.x - b.x, a.y - b.y));
    });
    const starts = layout.sprites.filter((s) => s.id === 'start');
    let startIndex = 0;
    const sprites = layout.sprites.map((s) => {
      if (s.id !== 'start') return s;
      const travel = (startIndex++ / Math.max(1, starts.length)) * lengths[lengths.length - 1];
      const segment = Math.max(0, lengths.findIndex((v) => v > travel) - 1);
      const a = samples[segment];
      const b = samples[(segment + 1) % samples.length];
      const t = (travel - lengths[segment]) / (lengths[segment + 1] - lengths[segment]);
      const edge = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      let p = { ...edge };
      for (let step = 1; step <= 100; step++) {
        const f = Math.min(1, step * 0.02);
        p = { x: edge.x + (finish.x - edge.x) * f, y: edge.y + (finish.y - edge.y) * f };
        if (Math.hypot(p.x - edge.x, p.y - edge.y) >= 45 && pointInPolygon(p, samples)) break;
      }
      const box = spriteBox(s);
      return { ...s, x: p.x - box.width / 2, y: p.y - box.height * 0.72, rotate: 0 };
    });
    try {
      const previous = localStorage.getItem(COAST_KEY);
      if (previous) localStorage.setItem(`${COAST_KEY}-backup`, previous);
      const fitted = fittedSea(knots);
      const coast = {
        knots,
        autoSea,
        infiniteSea: autoSea ? false : infiniteSea,
        seaWidth: autoSea ? fitted.width : seaWidth,
        seaHeight: autoSea ? fitted.height : seaHeight,
      };
      localStorage.setItem(
        COAST_KEY,
        JSON.stringify(coast),
      );
      applyCoastToIsland(coast);
      onCommit?.({
        ...layout,
        sprites,
        coast,
      });
      onClose();
    } catch {
      setError('保存失败，请检查浏览器存储空间。');
    }
  }

  const finish = layoutFinish(layout);
  const fitted = fittedSea(knots);
  const oceanWidth = autoSea ? fitted.width : seaWidth;
  const oceanHeight = autoSea ? fitted.height : seaHeight;
  const oceanFill = {
    x: view.x - view.w,
    y: view.y - view.h,
    width: view.w * 3,
    height: view.h * 3,
  };

  return (
    <section role="dialog" aria-modal={!embedded} aria-label="岛屿轮廓编辑" className="arrange-coast">
      <div className="arrange-coast-bar">
        <strong>岛屿轮廓 · 闭合贝塞尔</strong>
        <button type="button" onClick={add} disabled={knots.length >= COAST_KNOT_LIMIT}>
          增加节点
        </button>
        <button
          type="button"
          disabled={knots.length <= 3}
          onClick={() => {
            remember();
            setKnots((k) => k.filter((_, i) => i !== selected));
            setSelected(0);
          }}
        >
          删除节点
        </button>
        <button type="button" onClick={() => scale(1.1)}>
          放大陆地
        </button>
        <button type="button" onClick={() => scale(1 / 1.1)}>
          缩小陆地
        </button>
        <button
          type="button"
          disabled={!history.length}
          onClick={() => {
            setKnots(cloneKnots(history[history.length - 1]));
            setHistory((h) => h.slice(0, -1));
            setSelected(0);
          }}
        >
          撤销轮廓
        </button>
        <button
          type="button"
          onClick={() => {
            remember();
            setKnots(defaultCoast(DEFAULT_ISLAND_SHAPE).knots);
            setSelected(0);
          }}
        >
          恢复默认
        </button>
        <span className="arrange-actions">
          <button type="button" onClick={onClose}>
            取消
          </button>
          <button type="button" className="arrange-chip arrange-chip-strong" onClick={save}>
            保存轮廓与海面
          </button>
        </span>
      </div>
      <div className="arrange-coast-meta">
        <label>
          <input type="checkbox" checked={autoSea} onChange={(e) => setAutoSea(e.target.checked)} />
          海面自动适配
        </label>
        {autoSea && (
          <span>
            海面 {Math.round(oceanWidth)} × {Math.round(oceanHeight)}
          </span>
        )}
        {!autoSea && (
          <label>
            <input
              type="checkbox"
              checked={infiniteSea}
              onChange={(e) => setInfiniteSea(e.target.checked)}
            />
            无限海面（跟随视野）
          </label>
        )}
        {!autoSea && !infiniteSea && (
          <>
            <label>
              海面宽度{' '}
              <input
                type="number"
                min={100}
                max={100000}
                value={seaWidth}
                onChange={(e) => setSeaWidth(Math.max(100, Math.min(100000, Number(e.target.value))))}
              />
            </label>
            <label>
              海面高度{' '}
              <input
                type="number"
                min={100}
                max={100000}
                value={seaHeight}
                onChange={(e) => setSeaHeight(Math.max(100, Math.min(100000, Number(e.target.value))))}
              />
            </label>
          </>
        )}
        <span>方块=节点 · 圆点=手柄 · Alt 折角 · 中键平移 · 滚轮缩放</span>
        {error && (
          <span role="alert" className="arrange-status-error">
            {error}
          </span>
        )}
      </div>
      <svg
        ref={svg}
        aria-label="闭合海岸线画布"
        viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
        className="arrange-coast-svg"
        style={{ background: '#397f8c' }}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onLostPointerCapture={end}
        onContextMenu={(e) => e.preventDefault()}
      >
        <defs>
          <pattern id="editor-ocean" width="150" height="110" patternUnits="userSpaceOnUse">
            <path
              d="M 15 35 q 15 -8 30 0 M 85 86 q 14 -6 28 0"
              fill="none"
              stroke="#94c9cd"
              strokeWidth="2"
              opacity=".4"
            />
          </pattern>
        </defs>
        <rect
          x={oceanFill.x}
          y={oceanFill.y}
          width={oceanFill.width}
          height={oceanFill.height}
          fill="#397f8c"
        />
        <rect
          x={oceanFill.x}
          y={oceanFill.y}
          width={oceanFill.width}
          height={oceanFill.height}
          fill="url(#editor-ocean)"
        />
        <path d={coastPath(knots)} fill="#b8c78c" stroke="#ead4a0" strokeWidth="35" />
        <g opacity=".65" pointerEvents="none">
          <TownSpritesLayer sprites={layout.sprites} />
        </g>
        <circle cx={finish.x} cy={finish.y} r="30" fill="none" stroke="#f66" strokeWidth="4" pointerEvents="none" />
        <path d={coastPath(knots)} fill="none" stroke="#fbbf24" strokeWidth="4" pointerEvents="none" />
        {knots.map((k, i) => (
          <g key={i}>
            <path
              d={`M ${k.hIn.x} ${k.hIn.y} L ${k.p.x} ${k.p.y} L ${k.hOut.x} ${k.hOut.y}`}
              fill="none"
              stroke="#fffbeb"
              strokeWidth="2"
              pointerEvents="none"
            />
            <circle data-index={i} data-handle="in" cx={k.hIn.x} cy={k.hIn.y} r="12" fill="#fff7ed" stroke="#d97706" strokeWidth="3" />
            <circle data-index={i} data-handle="out" cx={k.hOut.x} cy={k.hOut.y} r="12" fill="#fff7ed" stroke="#d97706" strokeWidth="3" />
            <rect
              data-index={i}
              data-handle="anchor"
              x={k.p.x - 13}
              y={k.p.y - 13}
              width="26"
              height="26"
              rx="4"
              fill={i === selected ? '#f59e0b' : '#fffbeb'}
              stroke="#92400e"
              strokeWidth="3"
            />
          </g>
        ))}
      </svg>
    </section>
  );
}
