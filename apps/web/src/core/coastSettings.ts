import { cubicPoint, type BezierKnot } from './bezier';
import { closedCurvePath, pointInPolygon, type IslandShape } from './islandShape';

export const COAST_KEY = 'cat-core-coast-bezier-v1';
export const COAST_KNOT_LIMIT = 80;
export type CoastSettings = { knots: BezierKnot[]; infiniteSea: boolean; seaWidth: number; seaHeight: number; autoSea?: boolean };
export function seaBounds(settings: {autoSea?:boolean;infiniteSea:boolean;seaWidth:number;seaHeight:number}|undefined, rings: {x:number;y:number}[][]) {
  const points=rings.flat();
  if(settings?.autoSea!==false&&points.length) {
    const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
    const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
    const width=Math.max(100,(right-left)*1.5),height=Math.max(100,(bottom-top)*1.5);
    return {x:(left+right-width)/2,y:(top+bottom-height)/2,width,height};
  }
  const width=Math.max(100,Math.min(100000,settings?.seaWidth||2560));
  const height=Math.max(100,Math.min(100000,settings?.seaHeight||1440));
  return {x:1280-width/2,y:720-height/2,width,height};
}

/** Closed cubic circle: handle length = r · (4/3) · tan(π / 2n). */
export function circularCoast(cx: number, cy: number, radius: number, count = 16): CoastSettings {
  const n = Math.max(4, Math.min(COAST_KNOT_LIMIT, Math.round(count)));
  const handle = radius * (4 / 3) * Math.tan(Math.PI / (2 * n));
  return {
    knots: Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      const x = cx + Math.cos(a) * radius;
      const y = cy + Math.sin(a) * radius;
      return {
        p: { x, y },
        hIn: { x: x + Math.sin(a) * handle, y: y - Math.cos(a) * handle },
        hOut: { x: x - Math.sin(a) * handle, y: y + Math.cos(a) * handle },
        smooth: true,
      };
    }),
    infiniteSea: true,
    seaWidth: 2560,
    seaHeight: 1440,
    autoSea: true,
  };
}

/** Catmull-Rom handles matching `closedCurvePath`, so default knots track the procedural coast. */
export function pointsToCoastKnots(points: { x: number; y: number }[]): BezierKnot[] {
  const n = points.length;
  return points.map((p, i) => {
    const prev = points[(i - 1 + n) % n];
    const next = points[(i + 1) % n];
    return {
      p: { ...p },
      hIn: { x: p.x - (next.x - prev.x) / 6, y: p.y - (next.y - prev.y) / 6 },
      hOut: { x: p.x + (next.x - prev.x) / 6, y: p.y + (next.y - prev.y) / 6 },
      smooth: true,
    };
  });
}

export function fittedSea(knots: BezierKnot[]) {
  const points=coastSamples(knots);
  const left=Math.min(...points.map(p=>p.x)),right=Math.max(...points.map(p=>p.x));
  const top=Math.min(...points.map(p=>p.y)),bottom=Math.max(...points.map(p=>p.y));
  return {cx:(left+right)/2,cy:(top+bottom)/2,width:Math.max(100,(right-left)*2),height:Math.max(100,(bottom-top)*2)};
}
export function readCoast(): CoastSettings | null {
  try {
    const value = JSON.parse(localStorage.getItem(COAST_KEY) ?? 'null') as CoastSettings | null;
    if (!value || !Array.isArray(value.knots) || value.knots.length<3 || value.knots.length>COAST_KNOT_LIMIT) return null;
    if (!value.knots.every(k=>[k.p,k.hIn,k.hOut].every(p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)))) return null;
    return {...value,infiniteSea:value.infiniteSea!==false,seaWidth:Math.max(100,Number(value.seaWidth)||2560),seaHeight:Math.max(100,Number(value.seaHeight)||1440)};
  } catch { return null; }
}
export function coastSamples(knots: BezierKnot[]) {
  return knots.flatMap((a,i)=>{const b=knots[(i+1)%knots.length];return Array.from({length:16},(_,j)=>cubicPoint(a.p,a.hOut,b.hIn,b.p,j/16));});
}
export function coastPath(knots: BezierKnot[]) {
  if(!knots.length)return '';
  return `M ${knots[0].p.x} ${knots[0].p.y} `+knots.map((a,i)=>{const b=knots[(i+1)%knots.length];return `C ${a.hOut.x} ${a.hOut.y} ${b.hIn.x} ${b.hIn.y} ${b.p.x} ${b.p.y}`;}).join(' ')+' Z';
}
/** Dense default knots shared by game, arrange, and contour editor. */
export function defaultCoast(shape: IslandShape): CoastSettings {
  const maxKnots = 64;
  const stride = Math.max(1, Math.ceil(shape.sandPoints.length / maxKnots));
  const points = shape.sandPoints.filter((_, i) => i % stride === 0);
  return { knots: pointsToCoastKnots(points), infiniteSea: true, seaWidth: 2560, seaHeight: 1440, autoSea: true };
}
/** Same coast the contour editor opens with: saved knots, else dense default. */
export function activeCoast(fallback: IslandShape): CoastSettings {
  const saved = readCoast();
  if (saved && !coastError(saved.knots)) return saved;
  return defaultCoast(fallback);
}
export function coastError(knots: BezierKnot[], minArea = 20000) {
  if(knots.length<3||!knots.every(k=>[k.p,k.hIn,k.hOut].every(p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y))))return '轮廓节点坐标无效，请撤销或恢复默认轮廓。';
  const points=coastSamples(knots);
  let area=0;
  const cross=(a:{x:number;y:number},b:{x:number;y:number},c:{x:number;y:number})=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
  for(let i=0;i<points.length;i++){
    const a=points[i],b=points[(i+1)%points.length];area+=a.x*b.y-b.x*a.y;
    if(Math.hypot(b.x-a.x,b.y-a.y)<.001)return '节点过于接近，请拉开一些。';
    for(let j=i+2;j<points.length;j++){
      if(i===0&&j===points.length-1)continue;
      const c=points[j],d=points[(j+1)%points.length];
      if(cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0)return '海岸线不能交叉，请调整节点或手柄。';
    }
  }
  return Math.abs(area)<minArea?'陆地太小，请放大轮廓。':'';
}
export function islandFromCoast(coast: CoastSettings, fallback: IslandShape, cx: number, cy: number): IslandShape {
  const sandPoints = coastSamples(coast.knots);
  const inset = (amount: number) => sandPoints.map(p => {
    const dx = p.x - cx, dy = p.y - cy, len = Math.max(1, Math.hypot(dx, dy));
    const ratio = Math.max(.1, 1 - amount / len);
    return { x: cx + dx * ratio, y: cy + dy * ratio };
  });
  const landPoints = inset(48), wetPoints = inset(20);
  return {
    sandPoints,
    landPoints,
    wetPoints,
    sandPath: coastPath(coast.knots),
    landPath: closedCurvePath(landPoints),
    wetPath: closedCurvePath(wetPoints),
    contains: (x, y) => pointInPolygon({ x, y }, sandPoints),
    sandRadiusAt: (angle) => {
      const dx = Math.cos(angle), dy = Math.sin(angle);
      let nearest = Infinity;
      for (let i = 0; i < sandPoints.length; i++) {
        const a = sandPoints[i], b = sandPoints[(i + 1) % sandPoints.length];
        const ex = b.x - a.x, ey = b.y - a.y, den = dx * ey - dy * ex;
        if (Math.abs(den) < 1e-8) continue;
        const ax = a.x - cx, ay = a.y - cy;
        const t = (ax * ey - ay * ex) / den, u = (ax * dy - ay * dx) / den;
        if (t > 0 && u >= 0 && u <= 1) nearest = Math.min(nearest, t);
      }
      return Number.isFinite(nearest) ? nearest : fallback.sandRadiusAt(angle);
    },
  };
}

/** Game / arrange / contour editor all resolve the island from the same active coast. */
export function customIsland(fallback: IslandShape, cx: number, cy: number): IslandShape {
  return islandFromCoast(activeCoast(fallback), fallback, cx, cy);
}
