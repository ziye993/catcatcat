type Point = { x: number; y: number };

const CONTROL_COUNT = 14;
const SAMPLE_COUNT = 192;

function fract(value: number) {
  return value - Math.floor(value);
}

function hash(index: number, salt: number) {
  return fract(Math.sin(index * 127.1 + salt * 311.7) * 43758.5453);
}

function signed(index: number, salt: number) {
  return hash(index, salt) * 2 - 1;
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function smoothStep(t: number) {
  return (1 - Math.cos(t * Math.PI)) / 2;
}

function sampleControl(controls: number[], t: number) {
  const scaled = ((t % 1) + 1) % 1 * controls.length;
  const i0 = Math.floor(scaled);
  const i1 = (i0 + 1) % controls.length;
  return lerp(controls[i0], controls[i1], smoothStep(scaled - i0));
}

function radiusToRect(cx: number, cy: number, angle: number, width: number, height: number, pad: number) {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let t = Infinity;
  if (dx > 0.0001) t = Math.min(t, (width - pad - cx) / dx);
  if (dx < -0.0001) t = Math.min(t, (pad - cx) / dx);
  if (dy > 0.0001) t = Math.min(t, (height - pad - cy) / dy);
  if (dy < -0.0001) t = Math.min(t, (pad - cy) / dy);
  return t;
}

function ringPoints(cx: number, cy: number, radii: number[]): Point[] {
  return radii.map((radius, index) => {
    const angle = (index / radii.length) * Math.PI * 2 - Math.PI / 2;
    return { x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius };
  });
}

export function closedCurvePath(points: Point[]) {
  const n = points.length;
  if (n < 3) return "";
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < n; i += 1) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return `${d} Z`;
}

export function pointInPolygon(point: Point, polygon: Point[]) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const a = polygon[i];
    const b = polygon[j];
    const intersect =
      a.y > point.y !== b.y > point.y &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y + 0.00001) + a.x;
    if (intersect) inside = !inside;
  }
  return inside;
}

export type IslandShape = {
  landPoints: Point[];
  wetPoints: Point[];
  sandPoints: Point[];
  landPath: string;
  wetPath: string;
  sandPath: string;
  sandRadiusAt: (angle: number) => number;
  contains: (x: number, y: number) => boolean;
};

export function buildIslandShape(opts: {
  cx: number;
  cy: number;
  r: number;
  mapWidth: number;
  mapHeight: number;
  scale: number;
  stretchX?: number;
  roughness?: number;
  landFraction?: number;
}): IslandShape {
  const { cx, cy, r, mapWidth, mapHeight, scale, stretchX = 1, roughness = 1 } = opts;
  const landControls = Array.from({ length: CONTROL_COUNT }, (_, i) => {
    const bulge = signed(i, 2) * 0.16 + signed(i, 9) * 0.07;
    const peninsula = i === 3 ? 0.22 : i === 10 ? 0.18 : i === 1 ? 0.12 : 0;
    const cove = i === 6 ? -0.2 : i === 12 ? -0.16 : i === 8 ? -0.11 : 0;
    return bulge + peninsula + cove;
  });
  const beachControls = Array.from({ length: CONTROL_COUNT }, (_, i) => 12 * scale + hash(i, 21) * 46 * scale);
  const wetControls = Array.from({ length: CONTROL_COUNT }, (_, i) => 0.28 + hash(i, 33) * 0.4);

  const landRadii: number[] = [];
  const wetRadii: number[] = [];
  const sandRadii: number[] = [];

  for (let i = 0; i < SAMPLE_COUNT; i += 1) {
    const t = i / SAMPLE_COUNT;
    const angle = t * Math.PI * 2 - Math.PI / 2;
    const limit = radiusToRect(cx, cy, angle, mapWidth, mapHeight, 28);
    const radius = r / Math.hypot(Math.cos(angle) / stretchX, Math.sin(angle));
    const detail = Math.sin(angle * 19 + .7) * .012 + Math.sin(angle * 31) * .006;
    const land = Math.min(radius * (1 + (sampleControl(landControls, t) + detail) * roughness), limit - 85 * scale);
    const beach = sampleControl(beachControls, t);
    const sand = Math.min(land + beach, limit - 10);
    const wet = lerp(land, sand, sampleControl(wetControls, t));
    landRadii.push(land);
    wetRadii.push(Math.max(landRadii[i] + 4, wet));
    sandRadii.push(Math.max(wetRadii[i] + 6, sand));
  }

  if (opts.landFraction !== undefined) {
    const area = (radii: number[]) => radii.reduce((sum,r,i)=>sum+r*radii[(i+1)%radii.length]*Math.sin(Math.PI*2/radii.length)/2,0);
    const expanded = (factor: number) => sandRadii.map((radius,i)=>Math.min(radius*factor,
      radiusToRect(cx,cy,i/SAMPLE_COUNT*Math.PI*2-Math.PI/2,mapWidth,mapHeight,24)));
    let low=1,high=8;
    for(let i=0;i<48;i++){const mid=(low+high)/2;if(area(expanded(mid))<mapWidth*mapHeight*opts.landFraction)low=mid;else high=mid;}
    const coast=expanded((low+high)/2);
    coast.forEach((radius,i)=>{const extra=radius-sandRadii[i];landRadii[i]+=extra;wetRadii[i]+=extra;sandRadii[i]=radius;});
  }
  const landPoints = ringPoints(cx, cy, landRadii);
  const wetPoints = ringPoints(cx, cy, wetRadii);
  const sandPoints = ringPoints(cx, cy, sandRadii);

  function sandRadiusAt(angle: number) {
    const t = ((angle + Math.PI / 2) / (Math.PI * 2) + 1) % 1;
    const scaled = t * SAMPLE_COUNT;
    const i0 = Math.floor(scaled) % SAMPLE_COUNT;
    const i1 = (i0 + 1) % SAMPLE_COUNT;
    return lerp(sandRadii[i0], sandRadii[i1], smoothStep(scaled - Math.floor(scaled)));
  }

  return {
    landPoints,
    wetPoints,
    sandPoints,
    landPath: closedCurvePath(landPoints),
    wetPath: closedCurvePath(wetPoints),
    sandPath: closedCurvePath(sandPoints),
    sandRadiusAt,
    contains(x: number, y: number) {
      return pointInPolygon({ x, y }, sandPoints);
    },
  };
}
