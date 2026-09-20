import type { Point } from "./geometry";
import { distance, pointToPolylineDistance, pointToSegmentDistance } from "./geometry";

export type BezierKnot = {
  p: Point;
  hIn: Point;
  hOut: Point;
  smooth: boolean;
};

export type RiverHandle = "in" | "out";

export type RiverControlHit =
  | { kind: "handle"; index: number; which: RiverHandle }
  | { kind: "anchor"; index: number }
  | { kind: "path" };

const ANCHOR_HIT = 32;
const HANDLE_HIT = 28;

function lerp(a: Point, b: Point, t: number): Point {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

export function cubicPoint(p0: Point, c1: Point, c2: Point, p1: Point, t: number): Point {
  const u = 1 - t;
  const uu = u * u;
  const tt = t * t;
  return {
    x: uu * u * p0.x + 3 * uu * t * c1.x + 3 * u * tt * c2.x + tt * t * p1.x,
    y: uu * u * p0.y + 3 * uu * t * c1.y + 3 * u * tt * c2.y + tt * t * p1.y,
  };
}

export function sampleCubic(p0: Point, c1: Point, c2: Point, p1: Point, steps = 16): Point[] {
  const out: Point[] = [];
  for (let i = 0; i <= steps; i += 1) {
    out.push(cubicPoint(p0, c1, c2, p1, i / steps));
  }
  return out;
}

export function cloneKnots(knots: BezierKnot[]): BezierKnot[] {
  return knots.map((knot) => ({
    p: { ...knot.p },
    hIn: { ...knot.hIn },
    hOut: { ...knot.hOut },
    smooth: knot.smooth,
  }));
}

export function knotsToPolyline(knots: BezierKnot[], steps = 16): Point[] {
  if (knots.length === 0) return [];
  const out: Point[] = [{ ...knots[0].p }];
  for (let i = 0; i < knots.length - 1; i += 1) {
    const samples = sampleCubic(knots[i].p, knots[i].hOut, knots[i + 1].hIn, knots[i + 1].p, steps);
    out.push(...samples.slice(1));
  }
  return out;
}

export function knotsToPath(knots: BezierKnot[]): string {
  if (knots.length === 0) return "";
  let d = `M ${knots[0].p.x} ${knots[0].p.y}`;
  for (let i = 0; i < knots.length - 1; i += 1) {
    const a = knots[i];
    const b = knots[i + 1];
    d += ` C ${a.hOut.x} ${a.hOut.y}, ${b.hIn.x} ${b.hIn.y}, ${b.p.x} ${b.p.y}`;
  }
  return d;
}

export function translateKnots(knots: BezierKnot[], dx: number, dy: number): BezierKnot[] {
  return knots.map((knot) => ({
    p: { x: knot.p.x + dx, y: knot.p.y + dy },
    hIn: { x: knot.hIn.x + dx, y: knot.hIn.y + dy },
    hOut: { x: knot.hOut.x + dx, y: knot.hOut.y + dy },
    smooth: knot.smooth,
  }));
}

export function moveAnchor(knots: BezierKnot[], index: number, to: Point): BezierKnot[] {
  const next = cloneKnots(knots);
  const knot = next[index];
  const dx = to.x - knot.p.x;
  const dy = to.y - knot.p.y;
  knot.p = { ...to };
  knot.hIn = { x: knot.hIn.x + dx, y: knot.hIn.y + dy };
  knot.hOut = { x: knot.hOut.x + dx, y: knot.hOut.y + dy };
  return next;
}

function mirrorHandle(anchor: Point, dragged: Point, opposite: Point): Point {
  const vx = dragged.x - anchor.x;
  const vy = dragged.y - anchor.y;
  const draggedLen = Math.hypot(vx, vy);
  const oppositeLen = Math.hypot(opposite.x - anchor.x, opposite.y - anchor.y);
  if (draggedLen < 0.0001) return { ...anchor };
  return {
    x: anchor.x - (vx / draggedLen) * oppositeLen,
    y: anchor.y - (vy / draggedLen) * oppositeLen,
  };
}

export function moveHandle(
  knots: BezierKnot[],
  index: number,
  which: RiverHandle,
  to: Point,
  keepSmooth: boolean,
): BezierKnot[] {
  const next = cloneKnots(knots);
  const knot = next[index];
  if (which === "out") {
    knot.hOut = { ...to };
    if (keepSmooth && knot.smooth) knot.hIn = mirrorHandle(knot.p, knot.hOut, knot.hIn);
  } else {
    knot.hIn = { ...to };
    if (keepSmooth && knot.smooth) knot.hOut = mirrorHandle(knot.p, knot.hIn, knot.hOut);
  }
  if (!keepSmooth) knot.smooth = false;
  return next;
}

export function polylineToSmoothKnots(points: Point[]): BezierKnot[] {
  const pts = points.length >= 2 ? points.map((point) => ({ ...point })) : [];
  if (pts.length < 2) return pts.map((p) => ({ p, hIn: { ...p }, hOut: { ...p }, smooth: true }));
  return pts.map((p, i) => {
    const prev = pts[i - 1] ?? p;
    const next = pts[i + 1] ?? p;
    const tx = (next.x - prev.x) / 6;
    const ty = (next.y - prev.y) / 6;
    return {
      p: { ...p },
      hIn: { x: p.x - tx, y: p.y - ty },
      hOut: { x: p.x + tx, y: p.y + ty },
      smooth: true,
    };
  });
}

export function simplifyPolyline(points: Point[], epsilon = 18): Point[] {
  if (points.length <= 2) return points.map((point) => ({ ...point }));
  let maxDist = 0;
  let index = 0;
  const start = points[0];
  const end = points[points.length - 1];
  for (let i = 1; i < points.length - 1; i += 1) {
    const dist = pointToSegmentDistance(points[i], start, end);
    if (dist > maxDist) {
      maxDist = dist;
      index = i;
    }
  }
  if (maxDist > epsilon) {
    const left = simplifyPolyline(points.slice(0, index + 1), epsilon);
    const right = simplifyPolyline(points.slice(index), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [
    { ...start },
    { ...end },
  ];
}

export function defaultRiverKnots(origin: Point, length = 420): BezierKnot[] {
  const span = Math.max(180, length);
  return polylineToSmoothKnots([
    { x: origin.x - span * 0.46, y: origin.y + span * 0.08 },
    { x: origin.x - span * 0.14, y: origin.y - span * 0.04 },
    { x: origin.x + span * 0.16, y: origin.y - span * 0.07 },
    { x: origin.x + span * 0.48, y: origin.y + span * 0.05 },
  ]);
}

export function nearestOnRiver(knots: BezierKnot[], point: Point, steps = 24) {
  if (knots.length < 2) return null;
  let best = {
    segment: 0,
    t: 0,
    dist: Infinity,
    pos: knots[0].p,
  };
  for (let i = 0; i < knots.length - 1; i += 1) {
    for (let s = 0; s <= steps; s += 1) {
      const t = s / steps;
      const pos = cubicPoint(knots[i].p, knots[i].hOut, knots[i + 1].hIn, knots[i + 1].p, t);
      const dist = distance(point, pos);
      if (dist < best.dist) best = { segment: i, t, dist, pos };
    }
  }
  return best;
}

export function insertKnotAt(knots: BezierKnot[], segment: number, t: number): BezierKnot[] {
  if (segment < 0 || segment >= knots.length - 1) return cloneKnots(knots);
  const clamped = Math.max(0.05, Math.min(0.95, t));
  const a = knots[segment];
  const b = knots[segment + 1];
  const p0 = a.p;
  const c1 = a.hOut;
  const c2 = b.hIn;
  const p1 = b.p;
  const ab = lerp(p0, c1, clamped);
  const bc = lerp(c1, c2, clamped);
  const cd = lerp(c2, p1, clamped);
  const de = lerp(ab, bc, clamped);
  const ef = lerp(bc, cd, clamped);
  const p = lerp(de, ef, clamped);
  const next = cloneKnots(knots);
  next[segment] = { ...next[segment], hOut: ab };
  next[segment + 1] = { ...next[segment + 1], hIn: cd };
  next.splice(segment + 1, 0, { p, hIn: de, hOut: ef, smooth: true });
  return next;
}

export function insertOnRiver(knots: BezierKnot[], point: Point) {
  const near = nearestOnRiver(knots, point);
  if (!near) return null;
  if (near.t < 0.08 || near.t > 0.92) return null;
  const next = insertKnotAt(knots, near.segment, near.t);
  return { knots: next, index: near.segment + 1, dist: near.dist };
}

export function insertOnLongest(knots: BezierKnot[]) {
  if (knots.length < 2) return null;
  let bestSeg = 0;
  let bestLen = -1;
  for (let i = 0; i < knots.length - 1; i += 1) {
    const samples = sampleCubic(knots[i].p, knots[i].hOut, knots[i + 1].hIn, knots[i + 1].p, 12);
    let len = 0;
    for (let s = 1; s < samples.length; s += 1) len += distance(samples[s - 1], samples[s]);
    if (len > bestLen) {
      bestLen = len;
      bestSeg = i;
    }
  }
  return { knots: insertKnotAt(knots, bestSeg, 0.5), index: bestSeg + 1 };
}

export function removeKnot(knots: BezierKnot[], index: number): BezierKnot[] {
  if (knots.length <= 2 || index < 0 || index >= knots.length) return cloneKnots(knots);
  return knots.filter((_, i) => i !== index).map((knot) => ({ ...knot, p: { ...knot.p }, hIn: { ...knot.hIn }, hOut: { ...knot.hOut } }));
}

export function riverDistance(point: Point, knots: BezierKnot[]) {
  return pointToPolylineDistance(point, knotsToPolyline(knots, 12));
}

export function hitRiverControls(
  knots: BezierKnot[],
  point: Point,
  options: { width: number; includePath?: boolean } = { width: 28 },
): RiverControlHit | null {
  for (let i = 0; i < knots.length; i += 1) {
    const knot = knots[i];
    if (i > 0 && distance(point, knot.hIn) <= HANDLE_HIT) {
      return { kind: "handle", index: i, which: "in" };
    }
    if (i < knots.length - 1 && distance(point, knot.hOut) <= HANDLE_HIT) {
      return { kind: "handle", index: i, which: "out" };
    }
  }
  for (let i = 0; i < knots.length; i += 1) {
    if (distance(point, knots[i].p) <= ANCHOR_HIT) {
      return { kind: "anchor", index: i };
    }
  }
  if (options.includePath !== false && riverDistance(point, knots) <= options.width * 1.15 + 12) {
    return { kind: "path" };
  }
  return null;
}

export function isBezierKnot(value: unknown): value is BezierKnot {
  if (!value || typeof value !== "object") return false;
  const knot = value as BezierKnot;
  return (
    Number.isFinite(knot.p?.x) &&
    Number.isFinite(knot.p?.y) &&
    Number.isFinite(knot.hIn?.x) &&
    Number.isFinite(knot.hIn?.y) &&
    Number.isFinite(knot.hOut?.x) &&
    Number.isFinite(knot.hOut?.y)
  );
}

export function hashString(value: string) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function smoothNoise(seed: number, x: number) {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  const n = (k: number) => {
    const t = Math.sin(k * 127.1 + seed * 0.00013) * 43758.5453;
    return t - Math.floor(t);
  };
  return n(i) * (1 - u) + n(i + 1) * u;
}

function tangentAt(points: Point[], index: number) {
  const prev = points[Math.max(0, index - 1)];
  const next = points[Math.min(points.length - 1, index + 1)];
  const dx = next.x - prev.x;
  const dy = next.y - prev.y;
  const len = Math.hypot(dx, dy) || 1;
  return { x: dx / len, y: dy / len };
}

function capPoints(center: Point, tangent: Point, radius: number, backward: boolean) {
  const tx = backward ? -tangent.x : tangent.x;
  const ty = backward ? -tangent.y : tangent.y;
  const out: Point[] = [];
  for (let i = 1; i < 6; i += 1) {
    const angle = (Math.PI * i) / 6;
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    out.push({
      x: center.x + (-ty * ca - tx * sa) * radius,
      y: center.y + (tx * ca - ty * sa) * radius,
    });
  }
  return out;
}

export function organicRoadHalfWidths(points: Point[], baseWidth: number, seed: number) {
  if (points.length === 0) return [];
  const dist = [0];
  for (let i = 1; i < points.length; i += 1) {
    dist.push(dist[i - 1] + distance(points[i - 1], points[i]));
  }
  const total = dist[dist.length - 1] || 1;
  const half = baseWidth / 2;
  return dist.map((travel, i) => {
    const t = travel / total;
    const end = t < 0.12 ? (t / 0.12) ** 1.35 : t > 0.88 ? ((1 - t) / 0.12) ** 1.35 : 1;
    const noise = 0.78 + smoothNoise(seed, travel / 36 + i * 0.07) * 0.4;
    const bite = smoothNoise(seed + 41, travel / 14) > 0.82 ? 0.62 : 1;
    const belly = 0.9 + 0.1 * Math.sin(t * Math.PI);
    return Math.max(0.6, half * Math.max(0.18, end) * noise * bite * belly);
  });
}

export function riverHalfWidths(points: Point[], baseWidth: number, seed: number) {
  if (points.length === 0) return [];
  const dist = [0];
  for (let i = 1; i < points.length; i += 1) {
    dist.push(dist[i - 1] + distance(points[i - 1], points[i]));
  }
  const total = dist[dist.length - 1] || 1;
  const half = baseWidth / 2;
  return dist.map((travel) => {
    const t = travel / total;
    const slow = smoothNoise(seed, travel / 88);
    const fine = smoothNoise(seed + 19, travel / 24);
    const pulse = 0.5 + 0.5 * Math.sin(travel / 64 + seed * 0.008);
    const n = Math.min(1, Math.max(0, 0.62 * slow + 0.22 * pulse + 0.16 * fine));
    const pushed = 0.5 + 0.5 * Math.sign(n - 0.5) * Math.pow(Math.abs(2 * n - 1), 0.52);
    const belly = 0.88 + 0.12 * Math.sin(t * Math.PI);
    return half * (0.2 + 1.85 * pushed) * belly;
  });
}

export function variableWidthPath(points: Point[], halfWidths: number[]) {
  if (points.length < 2) return "";
  const left: Point[] = [];
  const right: Point[] = [];
  for (let i = 0; i < points.length; i += 1) {
    const tan = tangentAt(points, i);
    const radius = halfWidths[i] ?? halfWidths[halfWidths.length - 1];
    left.push({ x: points[i].x - tan.y * radius, y: points[i].y + tan.x * radius });
    right.push({ x: points[i].x + tan.y * radius, y: points[i].y - tan.x * radius });
  }
  const start = capPoints(points[0], tangentAt(points, 0), halfWidths[0], true);
  const end = capPoints(
    points[points.length - 1],
    tangentAt(points, points.length - 1),
    halfWidths[halfWidths.length - 1],
    false,
  );
  const ring = [...start, ...left, ...end, ...right.reverse()];
  return `${ring
    .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`)
    .join(" ")} Z`;
}
