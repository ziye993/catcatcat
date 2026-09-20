import clipping, { type MultiPolygon, type Ring } from 'polygon-clipping';
import type { TerrainIsland, TerrainMaterial, TerrainRegion, Point } from '@catcatcat/shared';
import { circularCoast, coastSamples, defaultCoast } from './coastSettings';
import { DEFAULT_ISLAND_SHAPE } from './mapData';
import { pointInPolygon } from './islandShape';
import type { BezierKnot } from './bezier';
import type { TownLayout } from './townLayout';

export type { TerrainIsland, TerrainMaterial, TerrainRegion };
export const MATERIALS = {
  grass: { name: '草地', color: '#a5cf53', tones: ['#b6dc60', '#8fc452', '#77b75b'] },
  sand: { name: '沙地', color: '#ffd274', tones: ['#ffe295', '#ffc467', '#f7cc74'] },
  snow: { name: '雪地', color: '#eef5fb', tones: ['#ffffff', '#dae8f7', '#ccdef1'] },
};
export const knotsOf = (island: TerrainIsland): BezierKnot[] => island.knots.map(k => ({ ...k, smooth: k.smooth !== false }));
export function resolveIslands(layout: Pick<TownLayout, 'coast' | 'islands'>): TerrainIsland[] {
  return layout.islands ?? [{ uid: 'legacy-island', name: '岛屿 1', material: 'grass',
    knots: (layout.coast ?? defaultCoast(DEFAULT_ISLAND_SHAPE)).knots, regions: [] }];
}
export function newIsland(x: number, y: number, radius: number, name: string): TerrainIsland {
  return { uid: crypto.randomUUID(), name, material: 'grass', knots: circularCoast(x, y, radius, 12).knots, regions: [] };
}
export function islandPolygon(island: TerrainIsland): MultiPolygon {
  const ring: Ring = coastSamples(knotsOf(island)).map(p => [p.x, p.y]);
  return [[ [...ring, ring[0]] ]];
}
export function containsIsland(island: TerrainIsland, p: Point) {
  return pointInPolygon(p, coastSamples(knotsOf(island)));
}
export function containsRegion(region: TerrainRegion, p: Point) {
  return region.polygons.some(rings => pointInPolygon(p, rings[0].map(([x,y]) => ({x,y}))) &&
    !rings.slice(1).some(ring => pointInPolygon(p, ring.map(([x,y]) => ({x,y})))));
}
export function polygonPath(polygons: MultiPolygon) {
  return polygons.flatMap(poly => poly.map(ring => 'M ' + ring.map(p => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join(' L ') + ' Z')).join(' ');
}
/** A swept circular brush prevents holes between fast pointer events. */
export function brushPolygon(a: Point, b: Point, radius: number, softness = 1): MultiPolygon {
  const angle = Math.atan2(b.y-a.y, b.x-a.x);
  const count = softness ? 24 : 12;
  const ring: Ring = [];
  for (const [p, start] of [[b, angle-Math.PI/2], [a, angle+Math.PI/2]] as const) {
    for (let i=0; i<=count; i++) {
      const t=start+Math.PI*i/count;
      ring.push([p.x+Math.cos(t)*radius,p.y+Math.sin(t)*radius]);
    }
  }
  ring.push(ring[0]);
  return [[ring]];
}
export function paintRegion(island: TerrainIsland, uid: string, material: TerrainMaterial, brush: MultiPolygon, erase: boolean): TerrainIsland {
  const previous = island.regions.find(r => r.uid === uid);
  if (erase && !previous) return island;
  const polygons = erase ? clipping.difference(previous!.polygons, brush)
    : clipping.intersection(previous ? clipping.union(previous.polygons, brush) : brush, islandPolygon(island));
  const next = { uid, material: previous?.material ?? material, polygons };
  const regions = previous ? island.regions.map(r => r.uid === uid ? next : r) : [...island.regions, next];
  return { ...island, regions: regions.filter(r => r.polygons.length > 0) };
}
export function transformRegion(region: TerrainRegion, fn: (p: Point) => Point): TerrainRegion {
  return { ...region, polygons: region.polygons.map(poly => poly.map(ring => ring.map(([x,y]) => {
    const p=fn({x,y}); return [p.x,p.y];
  }))) };
}
export function transformIsland(island: TerrainIsland, fn: (p: Point) => Point): TerrainIsland {
  return { ...island, knots: island.knots.map(k=>({...k,p:fn(k.p),hIn:fn(k.hIn),hOut:fn(k.hOut)})),
    regions: island.regions.map(r=>transformRegion(r,fn)) };
}
export function terrainCenter(island: TerrainIsland, region?: TerrainRegion): Point {
  const points = region ? region.polygons.flatMap(p=>p[0].map(([x,y])=>({x,y}))) : island.knots.map(k=>k.p);
  return { x: (Math.min(...points.map(p=>p.x))+Math.max(...points.map(p=>p.x)))/2,
    y: (Math.min(...points.map(p=>p.y))+Math.max(...points.map(p=>p.y)))/2 };
}
export function parseIslands(raw: unknown): TerrainIsland[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw) || raw.length > 64) throw new Error('岛屿数据无效');
  const point = (p: Point) => p && Number.isFinite(p.x) && Number.isFinite(p.y) && Math.abs(p.x)<100000 && Math.abs(p.y)<100000;
  const material = (m: TerrainMaterial) => Object.hasOwn(MATERIALS, m);
  const ids = new Set<string>();
  for (const island of raw as TerrainIsland[]) {
    if (!island || typeof island.uid !== 'string' || ids.has(island.uid) || !material(island.material) ||
      !Array.isArray(island.knots) || island.knots.length<3 || island.knots.length>80 ||
      !island.knots.every(k=>k && point(k.p)&&point(k.hIn)&&point(k.hOut)) ||
      !Array.isArray(island.regions) || island.regions.length>1000) throw new Error('岛屿数据无效');
    ids.add(island.uid);
    const regionIds = new Set<string>();
    for (const r of island.regions) {
      if (!r || typeof r.uid !== 'string' || regionIds.has(r.uid) || !material(r.material) || !Array.isArray(r.polygons) ||
        !r.polygons.every(poly=>Array.isArray(poly)&&poly.length>0&&poly.every(ring=>Array.isArray(ring)&&ring.length>=4&&
          ring.every(p=>Array.isArray(p)&&p.length===2&&point({x:p[0],y:p[1]}))))) throw new Error('地基区块数据无效');
      regionIds.add(r.uid);
    }
  }
  return structuredClone(raw);
}
