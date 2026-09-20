import clipping, { type MultiPolygon, type Ring } from 'polygon-clipping';
import type { TerrainIsland, TerrainMaterial, TerrainRegion, Point } from '@catcatcat/shared';
import { circularCoast, coastSamples, defaultCoast } from './coastSettings';
import { DEFAULT_ISLAND_SHAPE, TERRAIN_BOUNDS } from './mapData';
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
export function terrainPaintBounds(islands?: TerrainIsland[]) {
  if(!islands?.length)return TERRAIN_BOUNDS;
  const points=islands.flatMap(i=>coastSamples(knotsOf(i)));
  const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
  return {x:Math.min(...xs)-40,y:Math.min(...ys)-40,right:Math.max(...xs)+40,bottom:Math.max(...ys)+40};
}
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
  const others = island.regions.map(r => r.uid === uid ? r : {...r, polygons: erase ? r.polygons : clipping.difference(r.polygons, polygons)});
  const regions = previous ? others.map(r => r.uid === uid ? next : r) : [...others, next];
  return { ...island, regions: regions.filter(r => r.polygons.length > 0) };
}
/** Preserve the visible result of older stacked maps while removing hidden overlaps. */
export function partitionIsland(island: TerrainIsland): TerrainIsland {
  let occupied: MultiPolygon = [];
  const land = islandPolygon(island);
  const regions = [...island.regions].reverse().map(r => {
    const polygons = clipping.difference(clipping.intersection(r.polygons, land), occupied);
    if (polygons.length) occupied = clipping.union(occupied, polygons);
    return {...r, polygons};
  }).reverse().filter(r => r.polygons.length);
  return {...island, regions};
}
export type SharedBoundary = { region: string; neighbor?: string; point: Point };
/** Only inland shared edges are draggable; the coastline is a separate tool. */
export function findSharedBoundary(island: TerrainIsland, p: Point, tolerance: number): SharedBoundary | undefined {
  let best = tolerance, result: SharedBoundary | undefined;
  for (const region of island.regions) for (const poly of region.polygons) for (const ring of poly) {
    for (let i=0;i<ring.length-1;i++) {
      const [ax,ay]=ring[i], [bx,by]=ring[i+1], dx=bx-ax,dy=by-ay, length=Math.hypot(dx,dy);
      if(length<.001)continue;
      const t=Math.max(0,Math.min(1,((p.x-ax)*dx+(p.y-ay)*dy)/(length*length)));
      const point={x:ax+t*dx,y:ay+t*dy},distance=Math.hypot(p.x-point.x,p.y-point.y);
      if(distance>=best)continue;
      const sides=[{x:point.x-dy/length*.1,y:point.y+dx/length*.1},{x:point.x+dy/length*.1,y:point.y-dx/length*.1}];
      if(!sides.every(q=>containsIsland(island,q)))continue;
      const outside=sides.find(q=>!containsRegion(region,q));
      if(!outside||!sides.some(q=>containsRegion(region,q)))continue;
      const neighbor=island.regions.find(r=>r.uid!==region.uid&&containsRegion(r,outside));
      best=distance;result={region:region.uid,neighbor:neighbor?.uid,point};
    }
  }
  return result;
}
/** Warp one side locally, then derive the other from the same domain: no overlaps or cracks. */
export function pullBoundary(island: TerrainIsland, boundary: SharedBoundary, from: Point, to: Point, radius: number): TerrainIsland {
  const target=island.regions.find(r=>r.uid===boundary.region);
  if(!target)return island;
  const neighbor=island.regions.find(r=>r.uid===boundary.neighbor);
  const others=island.regions.filter(r=>r.uid!==target.uid&&r.uid!==neighbor?.uid);
  const domain=neighbor?clipping.union(target.polygons,neighbor.polygons)
    :clipping.difference(islandPolygon(island),...others.map(r=>r.polygons));
  const distance=Math.hypot(to.x-from.x,to.y-from.y);
  const steps=Math.max(1,Math.ceil(distance/(radius*.2)));
  let polygons=target.polygons;
  for(let step=0;step<steps;step++) {
    const center={x:from.x+(to.x-from.x)*step/steps,y:from.y+(to.y-from.y)*step/steps};
    const warped: MultiPolygon=polygons.map(poly=>poly.map(ring=>{
      const points: Ring=[];
      for(let i=0;i<ring.length-1;i++) {
        const a=ring[i],b=ring[i+1],n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/Math.max(3,radius/8)));
        for(let j=0;j<n;j++) {
          const x=a[0]+(b[0]-a[0])*j/n,y=a[1]+(b[1]-a[1])*j/n;
          const t=Math.max(0,1-Math.hypot(x-center.x,y-center.y)/radius),weight=t*t*(3-2*t);
          points.push([x+(to.x-from.x)/steps*weight,y+(to.y-from.y)/steps*weight]);
        }
      }
      points.push(points[0]);return points;
    }));
    polygons=clipping.intersection(warped,domain);
  }
  return {...island,regions:island.regions.map(r=>r.uid===target.uid?{...r,polygons}
    :r.uid===neighbor?.uid?{...r,polygons:clipping.difference(domain,polygons)}:r).filter(r=>r.polygons.length)};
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
