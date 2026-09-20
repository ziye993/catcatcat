import type { Point } from '@catcatcat/shared';
import type { Obstacle as RoomObstacle } from '@catcatcat/shared';
import { ISLAND_SHAPE, MAP_HEIGHT, MAP_WIDTH } from '../core/mapData';
import type { Blocker } from '../core/geometry';

function sameSize(w: number, h: number) {
  return Math.abs(w - MAP_WIDTH) < 1 && Math.abs(h - MAP_HEIGHT) < 1;
}

let cachedBox: { x: number; y: number; w: number; h: number } | null = null;

/** Playable island AABB, inset so room maps sit on land rather than the surrounding sea. */
export function landBox() {
  if (cachedBox) return cachedBox;
  const xs = ISLAND_SHAPE.sandPoints.map((p) => p.x);
  const ys = ISLAND_SHAPE.sandPoints.map((p) => p.y);
  const pad = 48;
  const x = Math.min(...xs) + pad;
  const y = Math.min(...ys) + pad;
  cachedBox = {
    x,
    y,
    w: Math.max(1, Math.max(...xs) - pad - x),
    h: Math.max(1, Math.max(...ys) - pad - y),
  };
  return cachedBox;
}

export function roomToCore(p: Point, roomW: number, roomH: number): Point {
  if (sameSize(roomW, roomH)) return { x: p.x, y: p.y };
  const b = landBox();
  return {
    x: b.x + (p.x / Math.max(1, roomW)) * b.w,
    y: b.y + (p.y / Math.max(1, roomH)) * b.h,
  };
}

export function coreToRoom(p: Point, roomW: number, roomH: number): Point {
  if (sameSize(roomW, roomH)) return { x: p.x, y: p.y };
  const b = landBox();
  return {
    x: ((p.x - b.x) / b.w) * roomW,
    y: ((p.y - b.y) / b.h) * roomH,
  };
}

export function roomLenToCore(len: number, roomW: number, roomH: number) {
  if (sameSize(roomW, roomH)) return len;
  const b = landBox();
  return len * Math.min(b.w / Math.max(1, roomW), b.h / Math.max(1, roomH));
}

export function mapObstacleToCore(o: RoomObstacle, roomW: number, roomH: number): Blocker & { kind?: string } {
  if (o.shape === 'ellipse') {
    const c = roomToCore({ x: o.cx, y: o.cy }, roomW, roomH);
    return {
      shape: 'ellipse',
      cx: c.x,
      cy: c.y,
      rx: roomLenToCore(o.rx, roomW, roomH),
      ry: roomLenToCore(o.ry, roomW, roomH),
      kind: o.kind,
    };
  }
  const p = roomToCore({ x: o.x, y: o.y }, roomW, roomH);
  return {
    shape: 'rect',
    x: p.x,
    y: p.y,
    w: roomLenToCore(o.w, roomW, roomH),
    h: roomLenToCore(o.h, roomW, roomH),
    kind: o.kind,
  };
}
