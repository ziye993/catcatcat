import type { DecorElement, Point, SupplyStation } from './types.js';

export function dist(a: Point, b: Point): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

export function pathLength(points: Point[]): number {
  if (points.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += dist(points[i - 1]!, points[i]!);
  }
  return total;
}

/** Sample point at arc length `s` along polyline. */
export function pointAtLength(points: Point[], s: number): Point {
  if (points.length === 0) return { x: 0, y: 0 };
  if (points.length === 1 || s <= 0) return { ...points[0]! };
  let remaining = s;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const seg = dist(a, b);
    if (remaining <= seg) {
      const t = seg === 0 ? 0 : remaining / seg;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }
    remaining -= seg;
  }
  return { ...points[points.length - 1]! };
}

/**
 * Simplify polyline by dropping points closer than minStep to previous kept point.
 */
export function simplifyPath(points: Point[], minStep = 4): Point[] {
  if (points.length <= 2) return points.map((p) => ({ ...p }));
  const out: Point[] = [{ ...points[0]! }];
  for (let i = 1; i < points.length - 1; i++) {
    if (dist(out[out.length - 1]!, points[i]!) >= minStep) {
      out.push({ ...points[i]! });
    }
  }
  out.push({ ...points[points.length - 1]! });
  return out;
}

/** Detect if path comes within radius of a supply (once per continuous contact). */
export function suppliesVisitedInOrder(
  points: Point[],
  supplies: SupplyStation[],
  radius: number
): string[] {
  const visited: string[] = [];
  const inside = new Set<string>();
  for (const p of points) {
    for (const s of supplies) {
      const near = dist(p, s) <= radius;
      if (near && !inside.has(s.id)) {
        inside.add(s.id);
        visited.push(s.id);
      } else if (!near) {
        inside.delete(s.id);
      }
    }
  }
  return visited;
}

export function hasDuplicateSupplyVisit(visited: string[]): boolean {
  return new Set(visited).size !== visited.length;
}

/**
 * Soft "no reverse" check: successive segment directions should not flip sharply
 * relative to overall progress away from start for long stretches.
 * We primarily enforce monotonic distance-from-start on a downsampled path.
 */
export function violatesNoBacktrack(points: Point[], sampleEvery = 8): boolean {
  if (points.length < 3) return false;
  const start = points[0]!;
  let last = 0;
  let regressions = 0;
  for (let i = sampleEvery; i < points.length; i += sampleEvery) {
    const d = dist(start, points[i]!);
    if (d + 12 < last) regressions++;
    else last = Math.max(last, d);
  }
  return regressions >= 3;
}

/** Point on circle rim in the direction from center toward `toward`. */
export function pointOnCircleEdge(center: Point, toward: Point, radius: number): Point {
  const dx = toward.x - center.x;
  const dy = toward.y - center.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) {
    return { x: center.x + radius, y: center.y };
  }
  return {
    x: center.x + (dx / len) * radius,
    y: center.y + (dy / len) * radius,
  };
}

/** True if `p` lies on (or very near) the circle rim. */
export function isOnCircleRim(center: Point, p: Point, radius: number, slack = 2.5): boolean {
  return Math.abs(dist(center, p) - radius) <= slack;
}

export function validateRoute(opts: {
  points: Point[];
  spawn: Point;
  finish: Point;
  supplies: SupplyStation[];
  maxLength: number;
  supplyRadius: number;
  finishRadius: number;
  spawnSnap: number;
  /** Visual spawn radius; start may sit on this rim */
  spawnRadius?: number;
  decors?: DecorElement[];
}): { ok: true; points: Point[]; length: number } | { ok: false; error: string } {
  // Waypoint polylines are already sparse — don't over-simplify
  const simplified =
    opts.points.length <= 24 ? opts.points.map((p) => ({ ...p })) : simplifyPath(opts.points, 3);
  if (simplified.length < 2) {
    return { ok: false, error: '路线太短，请继续点到终点' };
  }
  if (dist(simplified[0]!, opts.spawn) > opts.spawnSnap) {
    return { ok: false, error: '路线必须从所选起点开始' };
  }

  const length = pathLength(simplified);
  if (length > opts.maxLength + 1) {
    return { ok: false, error: `路线过长（${Math.round(length)}px / 上限 ${Math.round(opts.maxLength)}px）` };
  }

  const end = simplified[simplified.length - 1]!;
  if (dist(end, opts.finish) > opts.finishRadius + 4) {
    return { ok: false, error: '路线终点需要靠近地图终点' };
  }

  const visited = suppliesVisitedInOrder(simplified, opts.supplies, opts.supplyRadius);
  if (hasDuplicateSupplyVisit(visited)) {
    return { ok: false, error: '同一补给站不能进入两次' };
  }

  return { ok: true, points: simplified, length: pathLength(simplified) };
}

/** Fish spent on a route (ceil pixels / pxPerFish). */
export function fishUsedByRoute(routeLengthPx: number, pxPerFish: number): number {
  if (pxPerFish <= 0) return 0;
  return Math.ceil(routeLengthPx / pxPerFish);
}

/**
 * Starting fish when the match begins:
 * base initialFish + remaining unused drawing budget.
 */
export function startingFishAfterRoute(opts: {
  initialFish: number;
  routeLengthPx: number;
  pxPerFish: number;
}): { used: number; remaining: number; startFish: number } {
  const used = Math.min(
    opts.initialFish,
    fishUsedByRoute(opts.routeLengthPx, opts.pxPerFish)
  );
  const remaining = Math.max(0, opts.initialFish - used);
  const startFish = opts.initialFish + remaining;
  return { used, remaining, startFish };
}

export const PLAYER_COLORS = [
  '#E07A5F',
  '#3D405B',
  '#81B29A',
  '#F2CC8F',
  '#6A4C93',
  '#2A9D8F',
  '#E9C46A',
  '#E76F51',
];
