import { ISLAND, ISLAND_SHAPE, MAP_HEIGHT, MAP_WIDTH } from "./mapData";

/** How far the beach cone reaches past the coastline, in map units. */
export const BEACH_OUTSET = 168;
/** Drop from the island lip down to just under the water plane. */
export const BEACH_DROP = 0.34;
const BEACH_RINGS = 12;

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function mapToWorld(x: number, y: number, height: number) {
  return {
    x: (x - MAP_WIDTH / 2) / 100,
    y: height,
    z: (MAP_HEIGHT / 2 - y) / 100,
  };
}

/** Conical sand skirt: each coast point fans outward and down into the sea. */
export function buildBeachSkirt() {
  const ring = ISLAND_SHAPE.sandPoints;
  const count = ring.length;
  const stride = BEACH_RINGS + 1;
  const positions: number[] = [];
  const indices: number[] = [];
  const colors: number[] = [];
  const dry = [0.784, 0.694, 0.506];
  const wet = [0.902, 0.784, 0.533];
  const deep = [0.702, 0.639, 0.475];
  for (let i = 0; i < count; i += 1) {
    const p = ring[i];
    const prev = ring[(i - 1 + count) % count];
    const next = ring[(i + 1) % count];
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    let nx = ty / len;
    let ny = -tx / len;
    if (nx * (p.x - ISLAND.cx) + ny * (p.y - ISLAND.cy) < 0) {
      nx = -nx;
      ny = -ny;
    }
    for (let r = 0; r <= BEACH_RINGS; r += 1) {
      const t = r / BEACH_RINGS;
      const v = mapToWorld(p.x + nx * t * BEACH_OUTSET, p.y + ny * t * BEACH_OUTSET, -BEACH_DROP * t * t);
      positions.push(v.x, v.y, v.z);
      const shade = t < 0.4 ? lerp3(dry, wet, t / 0.4) : lerp3(wet, deep, (t - 0.4) / 0.6);
      colors.push(shade[0], shade[1], shade[2], 1);
    }
  }
  for (let i = 0; i < count; i += 1) {
    const a = i * stride;
    const b = ((i + 1) % count) * stride;
    for (let r = 0; r < BEACH_RINGS; r += 1) {
      indices.push(a + r, b + r, a + r + 1, b + r, b + r + 1, a + r + 1);
    }
  }
  const normals: number[] = [];
  return { positions, indices, colors, normals };
}

function lerp3(a: number[], b: number[], t: number) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}
