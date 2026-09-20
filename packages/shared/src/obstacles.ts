import { blocksRouteDecor, mapItemLabel } from './mapItems.js';
import type { DecorElement, DecorKind, Point } from './types.js';

function dist(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export type Obstacle =
  | { id: string; kind: DecorKind; shape: 'ellipse'; cx: number; cy: number; rx: number; ry: number }
  | { id: string; kind: DecorKind; shape: 'rect'; x: number; y: number; w: number; h: number };

export function decorToObstacle(d: DecorElement): Obstacle | null {
  if (!blocksRouteDecor(d.kind)) return null;
  const w = d.w ?? 40;
  const h = d.h ?? 40;
  if (
    d.kind === 'lake' ||
    d.kind === 'rock' ||
    d.kind === 'catbed' ||
    d.kind === 'mountain' ||
    d.kind === 'pool' ||
    d.kind === 'rock_small' ||
    d.kind === 'rock_pile' ||
    d.kind === 'rock_pile2' ||
    d.kind === 'rock_pile3' ||
    d.kind === 'rock_big'
  ) {
    return {
      id: d.id,
      kind: d.kind,
      shape: 'ellipse',
      cx: d.x,
      cy: d.y,
      rx: w / 2,
      ry: h / 2,
    };
  }
  return {
    id: d.id,
    kind: d.kind,
    shape: 'rect',
    x: d.x - w / 2,
    y: d.y - h / 2,
    w,
    h,
  };
}

export function obstaclesFromDecors(decors: DecorElement[]): Obstacle[] {
  const out: Obstacle[] = [];
  for (const d of decors) {
    const o = decorToObstacle(d);
    if (o) out.push(o);
  }
  return out;
}

function pointInEllipse(p: Point, cx: number, cy: number, rx: number, ry: number): boolean {
  if (rx <= 0 || ry <= 0) return false;
  const nx = (p.x - cx) / rx;
  const ny = (p.y - cy) / ry;
  return nx * nx + ny * ny <= 1;
}

function pointInRect(p: Point, x: number, y: number, w: number, h: number): boolean {
  return p.x >= x && p.x <= x + w && p.y >= y && p.y <= y + h;
}

function pointInObstacle(p: Point, o: Obstacle): boolean {
  if (o.shape === 'ellipse') return pointInEllipse(p, o.cx, o.cy, o.rx, o.ry);
  return pointInRect(p, o.x, o.y, o.w, o.h);
}

/** Segment vs axis-aligned rect (Liang-Barsky style samples + endpoint checks). */
function segmentHitsRect(a: Point, b: Point, x: number, y: number, w: number, h: number): boolean {
  if (pointInRect(a, x, y, w, h) || pointInRect(b, x, y, w, h)) return true;
  const samples = Math.max(8, Math.ceil(dist(a, b) / 4));
  for (let i = 1; i < samples; i++) {
    const t = i / samples;
    const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    if (pointInRect(p, x, y, w, h)) return true;
  }
  const corners: Point[] = [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ];
  for (let i = 0; i < 4; i++) {
    if (segmentsIntersect(a, b, corners[i]!, corners[(i + 1) % 4]!)) return true;
  }
  return false;
}

function segmentHitsEllipse(
  a: Point,
  b: Point,
  cx: number,
  cy: number,
  rx: number,
  ry: number
): boolean {
  if (pointInEllipse(a, cx, cy, rx, ry) || pointInEllipse(b, cx, cy, rx, ry)) return true;
  const samples = Math.max(10, Math.ceil(dist(a, b) / 3));
  for (let i = 1; i < samples; i++) {
    const t = i / samples;
    const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    if (pointInEllipse(p, cx, cy, rx, ry)) return true;
  }
  return false;
}

function segmentsIntersect(p1: Point, p2: Point, p3: Point, p4: Point): boolean {
  const d = (p2.x - p1.x) * (p4.y - p3.y) - (p2.y - p1.y) * (p4.x - p3.x);
  if (Math.abs(d) < 1e-9) return false;
  const t = ((p3.x - p1.x) * (p4.y - p3.y) - (p3.y - p1.y) * (p4.x - p3.x)) / d;
  const u = ((p3.x - p1.x) * (p2.y - p1.y) - (p3.y - p1.y) * (p2.x - p1.x)) / d;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}

export function segmentHitsObstacle(a: Point, b: Point, o: Obstacle): boolean {
  if (o.shape === 'ellipse') return segmentHitsEllipse(a, b, o.cx, o.cy, o.rx, o.ry);
  return segmentHitsRect(a, b, o.x, o.y, o.w, o.h);
}

export function segmentBlocked(
  a: Point,
  b: Point,
  obstacles: Obstacle[]
): Obstacle | null {
  for (const o of obstacles) {
    if (segmentHitsObstacle(a, b, o)) return o;
  }
  return null;
}

export function pointBlocked(p: Point, obstacles: Obstacle[]): Obstacle | null {
  for (const o of obstacles) {
    if (pointInObstacle(p, o)) return o;
  }
  return null;
}

export const OBSTACLE_LABEL: Partial<Record<DecorKind, string>> = Object.fromEntries(
  (
    [
      'lake',
      'river',
      'mountain',
      'forest',
      'village',
      'catbed',
      'rock',
      'stream',
      'pool',
    ] as DecorKind[]
  ).map((k) => [k, mapItemLabel(k)])
) as Partial<Record<DecorKind, string>>;
