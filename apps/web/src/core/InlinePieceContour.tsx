import { useRef, type PointerEvent } from "react";
import { cloneKnots, moveAnchor, moveHandle, type BezierKnot } from "./bezier";
import { coastPath } from "./coastSettings";
import { PIECE_SIZE } from "./townPieces";
import { spriteBox } from "./townSprites";
import type { PlacedSprite } from "./townLayout";

export const CONTOUR_PIECE_IDS = ["hill", "forest-hill", "meadow"] as const;

export function isContourPiece(id: string) {
  return (CONTOUR_PIECE_IDS as readonly string[]).includes(id);
}

export function defaultPieceContour(id: string): BezierKnot[] {
  const radius = id === "hill" ? 56 : id === "forest-hill" ? 52 : 44;
  return Array.from({ length: 4 }, (_, i) => {
    const a = (i * Math.PI) / 2;
    const x = Math.cos(a) * 80;
    const y = Math.sin(a) * radius;
    return {
      p: { x, y },
      hIn: { x: x + Math.sin(a) * 80 * 0.55228475, y: y - Math.cos(a) * radius * 0.55228475 },
      hOut: { x: x - Math.sin(a) * 80 * 0.55228475, y: y + Math.cos(a) * radius * 0.55228475 },
      smooth: true,
    };
  });
}

export function insertPieceContourKnot(knots: BezierKnot[], selected: number) {
  const next = cloneKnots(knots);
  const index = Math.min(Math.max(0, selected), next.length - 1);
  const a = next[index];
  const b = next[(index + 1) % next.length];
  const mid = (p: { x: number; y: number }, q: { x: number; y: number }) => ({
    x: (p.x + q.x) / 2,
    y: (p.y + q.y) / 2,
  });
  const ab = mid(a.p, a.hOut);
  const bc = mid(a.hOut, b.hIn);
  const cd = mid(b.hIn, b.p);
  const abc = mid(ab, bc);
  const bcd = mid(bc, cd);
  a.hOut = ab;
  b.hIn = cd;
  next.splice(index + 1, 0, { p: mid(abc, bcd), hIn: abc, hOut: bcd, smooth: true });
  return { knots: next, index: index + 1 };
}

export function InlinePieceContour({
  sprite,
  selectedKnot,
  onSelectKnot,
  onStart,
  onChange,
}: {
  sprite: PlacedSprite;
  selectedKnot: number;
  onSelectKnot: (index: number) => void;
  onStart: () => void;
  onChange: (knots: BezierKnot[]) => void;
}) {
  const g = useRef<SVGGElement>(null);
  const drag = useRef<{ index: number; kind: "anchor" | "in" | "out"; id: number } | null>(null);
  const knots = sprite.contour ?? defaultPieceContour(sprite.id);
  const box = spriteBox(sprite);
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const scale = box.width / PIECE_SIZE[box.id].w;

  function down(e: PointerEvent<SVGGElement>) {
    e.stopPropagation();
    const t = e.target as SVGElement;
    if (e.button !== 0 || t.dataset.index === undefined) return;
    onStart();
    const index = Number(t.dataset.index);
    onSelectKnot(index);
    drag.current = { index, kind: t.dataset.handle as "anchor" | "in" | "out", id: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function move(e: PointerEvent<SVGGElement>) {
    e.stopPropagation();
    const d = drag.current;
    const m = g.current?.getScreenCTM();
    if (!d || d.id !== e.pointerId || !m) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    const point = { x: p.x, y: p.y };
    onChange(d.kind === "anchor" ? moveAnchor(knots, d.index, point) : moveHandle(knots, d.index, d.kind, point, !e.altKey));
  }

  function up(e: PointerEvent<SVGGElement>) {
    e.stopPropagation();
    drag.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  }

  return (
    <g
      ref={g}
      data-inline-contour={sprite.uid}
      transform={`rotate(${box.rotate} ${cx} ${cy}) translate(${cx} ${cy}) scale(${scale})`}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={up}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <path d={coastPath(knots)} fill="none" stroke="#ff8c69" strokeWidth="2" pointerEvents="none" />
      {knots.map((k, i) => (
        <g key={i}>
          <path
            d={`M ${k.hIn.x} ${k.hIn.y} L ${k.p.x} ${k.p.y} L ${k.hOut.x} ${k.hOut.y}`}
            fill="none"
            stroke="#fff5e6"
            strokeWidth="1.5"
            pointerEvents="none"
          />
          {(["in", "out"] as const).map((which) => {
            const p = which === "in" ? k.hIn : k.hOut;
            return (
              <circle
                key={which}
                data-index={i}
                data-handle={which}
                cx={p.x}
                cy={p.y}
                r="5"
                fill="#fff8f0"
                stroke="#e57550"
                strokeWidth="1.5"
              />
            );
          })}
          <rect
            data-index={i}
            data-handle="anchor"
            x={k.p.x - 6}
            y={k.p.y - 6}
            width="12"
            height="12"
            rx="2"
            fill={selectedKnot === i ? "#ff8c69" : "#fff8f0"}
            stroke="#8a6a50"
            strokeWidth="1.5"
          />
        </g>
      ))}
    </g>
  );
}
