import type {
  CatState,
  MapElements,
  Point,
  RoomState,
  SupplyRuntime,
} from '@catcatcat/shared';
import { mapItemDef, mapItemLabel } from '@catcatcat/shared';
import {
  CAT_WALK_URL,
  decorAssetUrl,
  finishAssetUrl,
  getCachedImage,
  getCatWalkSheet,
  loadImage,
  resolveBgUrl,
  spawnAssetUrl,
  supplyAssetUrl,
} from './assets';

const DECOR_COLORS: Record<string, string> = {
  grass: '#a8c97a',
  lake: '#7eb6c9',
  river: '#6aa8bd',
  mountain: '#8b7355',
  forest: '#5f8f4e',
  village: '#d4a373',
  catbed: '#f4a261',
  rock: '#8d99ae',
  flower: '#e5989b',
  flower2: '#f4a6ab',
  flower3: '#d48b9a',
  bridge: '#b08968',
  sign: '#cdb4db',
  fishstall: '#90be6d',
  stream: '#6aa8bd',
  pool: '#5eb0c9',
};

export type SnapPulse = {
  id: string;
  t: number;
};

export type CameraView = { x: number; y: number; w: number; h: number };

function inView(x: number, y: number, pad: number, view: CameraView): boolean {
  return x + pad >= view.x && x - pad <= view.x + view.w && y + pad >= view.y && y - pad <= view.y + view.h;
}

export type DrawOpts = {
  cats?: CatState[];
  supplies?: SupplyRuntime[];
  draftRoute?: Point[];
  draftLegs?: Point[][];
  draftColor?: string;
  showAllRoutes?: boolean;
  mySpawnId?: string | null;
  hoverSnapId?: string | null;
  pulses?: SnapPulse[];
  cursorHint?: Point | null;
  cursorFrom?: Point | null;
  onAssetsLoad?: () => void;
  /** Viewport camera — canvas is view.w × view.h, world drawn with offset */
  view?: CameraView;
  backgroundUrl?: string | null;
};

const bgRequested = new Set<string>();

type WorldCache = {
  canvas: HTMLCanvasElement;
  key: string;
};

let worldCache: WorldCache | null = null;
let worldCacheDirty = true;

export function invalidateWorldCache() {
  worldCacheDirty = true;
}

function staticWorldKey(
  state: Pick<RoomState, 'width' | 'height' | 'elements' | 'config' | 'players'>,
  bgUrl: string,
  supplies: SupplyRuntime[] | undefined,
  mySpawnId: string | null | undefined
): string {
  const spawnBits = state.players.map((p) => `${p.spawnId ?? ''}:${p.nickname}`).join(',');
  const supplyBits = (supplies ?? state.elements.supplies)
    .map((s) => `${s.id}:${'remaining' in s ? s.remaining : s.fish}`)
    .join(',');
  return `${state.width}x${state.height}|${bgUrl}|d${state.elements.decors.length}|${spawnBits}|${supplyBits}|me:${mySpawnId ?? ''}`;
}

function ensureWorldCache(
  state: Pick<RoomState, 'width' | 'height' | 'elements' | 'config' | 'routes' | 'players'>,
  opts?: DrawOpts
): HTMLCanvasElement | null {
  const w = state.width;
  const h = state.height;
  if (w < 1 || h < 1 || w * h > 28_000_000) return null;
  const bgUrl = resolveBgUrl(opts?.backgroundUrl ?? state.config.backgroundUrl);
  const key = staticWorldKey(state, bgUrl, opts?.supplies, opts?.mySpawnId);
  if (!worldCacheDirty && worldCache && worldCache.key === key) return worldCache.canvas;

  const canvas = worldCache?.canvas && worldCache.canvas.width === w && worldCache.canvas.height === h
    ? worldCache.canvas
    : document.createElement('canvas');
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  if (canvas.width !== w || canvas.height !== h) return null;

  const cctx = canvas.getContext('2d', { alpha: false });
  if (!cctx) return null;
  drawStaticWorld(cctx, state, opts);
  worldCache = { canvas, key };
  worldCacheDirty = false;
  return canvas;
}

export function drawScene(
  ctx: CanvasRenderingContext2D,
  state: Pick<RoomState, 'width' | 'height' | 'elements' | 'config' | 'routes' | 'players'>,
  opts?: DrawOpts
) {
  const view = opts?.view;
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  if (view) {
    ctx.clearRect(0, 0, view.w, view.h);
    const cached = ensureWorldCache(state, opts);
    const vx = Math.floor(view.x);
    const vy = Math.floor(view.y);
    if (cached) {
      ctx.drawImage(cached, vx, vy, view.w, view.h, 0, 0, view.w, view.h);
    } else {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, view.w, view.h);
      ctx.clip();
      ctx.translate(-vx, -vy);
      drawStaticWorld(ctx, state, opts, view);
      ctx.restore();
    }
    ctx.save();
    ctx.translate(-vx, -vy);
    drawDynamicWorld(ctx, state, opts);
    ctx.restore();
    return;
  }

  ctx.clearRect(0, 0, state.width, state.height);
  drawStaticWorld(ctx, state, opts);
  drawDynamicWorld(ctx, state, opts);
}

function drawStaticWorld(
  ctx: CanvasRenderingContext2D,
  state: Pick<RoomState, 'width' | 'height' | 'elements' | 'config' | 'routes' | 'players'>,
  opts?: DrawOpts,
  view?: CameraView
) {
  const w = state.width;
  const h = state.height;
  const bgUrl = resolveBgUrl(opts?.backgroundUrl ?? state.config.backgroundUrl);
  const bg = getCachedImage(bgUrl);
  if (bg) {
    drawTiledBackground(ctx, bg, w, h, view);
  } else {
    if (!bgRequested.has(bgUrl)) {
      bgRequested.add(bgUrl);
      void loadImage(bgUrl).then(() => {
        invalidateWorldCache();
        opts?.onAssetsLoad?.();
      });
    }
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#e7f2c6');
    grad.addColorStop(1, '#cfe3a4');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  drawDecors(ctx, state.elements, opts?.onAssetsLoad, view);

  const finish = state.elements.finish;
  drawFinish(ctx, finish, state.config.finishRadius, false, opts?.onAssetsLoad);

  const supplies =
    opts?.supplies ??
    state.elements.supplies.map((s) => ({
      id: s.id,
      x: s.x,
      y: s.y,
      remaining: s.fish,
      capacity: s.fish,
      supplyType: s.supplyType ?? ('fish' as const),
    }));
  for (const s of supplies) {
    if (view && !inView(s.x, s.y, state.config.supplyRadius + 24, view)) continue;
    drawSupply(ctx, s, state.config.supplyRadius, false, opts?.onAssetsLoad);
  }

  for (const sp of state.elements.spawns) {
    if (view && !inView(sp.x, sp.y, 40, view)) continue;
    const taken = state.players.find((p) => p.spawnId === sp.id);
    const isMine = opts?.mySpawnId === sp.id;
    drawSpawn(ctx, sp, taken?.color ?? '#3d405b', isMine, 14, taken?.nickname, opts?.onAssetsLoad);
  }
}

function drawDynamicWorld(
  ctx: CanvasRenderingContext2D,
  state: Pick<RoomState, 'width' | 'height' | 'elements' | 'config' | 'routes' | 'players'>,
  opts?: DrawOpts
) {
  const hover = opts?.hoverSnapId;
  if (hover === 'finish') {
    drawFinish(ctx, state.elements.finish, state.config.finishRadius * 1.08, true, opts?.onAssetsLoad);
  } else if (hover?.startsWith('spawn:')) {
    const id = hover.slice(6);
    const sp = state.elements.spawns.find((s) => s.id === id);
    if (sp) {
      const taken = state.players.find((p) => p.spawnId === sp.id);
      drawSpawn(ctx, sp, taken?.color ?? '#3d405b', opts?.mySpawnId === sp.id, 14 * 1.12, taken?.nickname, opts?.onAssetsLoad);
    }
  } else if (hover) {
    const s = (opts?.supplies ?? state.elements.supplies).find((x) => x.id === hover);
    if (s) {
      const remaining = 'remaining' in s ? s.remaining : s.fish;
      drawSupply(ctx, { x: s.x, y: s.y, remaining }, state.config.supplyRadius * 1.1, true, opts?.onAssetsLoad);
    }
  }

  const holeDisks = routeHoleDisks(state);

  if (opts?.showAllRoutes !== false && state.routes) {
    for (const p of state.players) {
      const route = state.routes[p.id];
      if (!route) continue;
      drawRouteOutsideDisks(ctx, route, p.color, 3, holeDisks);
    }
  }
  if (opts?.draftLegs?.length) {
    for (const leg of opts.draftLegs) {
      if (leg.length >= 2) {
        drawRouteOutsideDisks(ctx, leg, opts.draftColor ?? '#e07a5f', 3.5, holeDisks);
      }
    }
  } else if (opts?.draftRoute?.length) {
    drawRouteOutsideDisks(ctx, opts.draftRoute, opts.draftColor ?? '#e07a5f', 3.5, holeDisks);
  }

  if (opts?.cursorHint) {
    const from =
      opts.cursorFrom ??
      (opts.mySpawnId
        ? state.elements.spawns.find((s) => s.id === opts.mySpawnId)
        : null);
    if (from) {
      ctx.strokeStyle = opts.draftColor ?? '#e07a5f';
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 1.5;
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(opts.cursorHint.x, opts.cursorHint.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }
  }

  if (opts?.cats) {
    const t = performance.now() / 1000;
    for (const cat of opts.cats) {
      const player = state.players.find((p) => p.id === cat.playerId);
      drawCat(
        ctx,
        cat.playerId,
        cat.x,
        cat.y,
        player?.color ?? '#333',
        cat.status,
        t,
        state.config.catRadius ?? 12
      );
    }
  }
}

/**
 * Tile background across map size.
 * Overlap tiles + soft translucent strips along seams to hide hard borders.
 */
function drawTiledBackground(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  mapW: number,
  mapH: number,
  view?: CameraView
) {
  const tw = img.naturalWidth || img.width;
  const th = img.naturalHeight || img.height;
  if (tw <= 0 || th <= 0) return;

  const blend = Math.min(72, Math.max(24, Math.floor(Math.min(tw, th) * 0.14)));
  const stepX = Math.max(1, tw - blend);
  const stepY = Math.max(1, th - blend);

  const x0 = view ? Math.max(0, Math.floor(view.x / stepX) * stepX - stepX) : 0;
  const y0 = view ? Math.max(0, Math.floor(view.y / stepY) * stepY - stepY) : 0;
  const x1 = view ? Math.min(mapW, view.x + view.w + stepX) : mapW;
  const y1 = view ? Math.min(mapH, view.y + view.h + stepY) : mapH;

  ctx.fillStyle = '#cfe3a4';
  if (view) ctx.fillRect(view.x, view.y, view.w, view.h);
  else ctx.fillRect(0, 0, mapW, mapH);

  for (let y = y0; y < y1; y += stepY) {
    for (let x = x0; x < x1; x += stepX) {
      const dw = Math.min(tw, mapW - x);
      const dh = Math.min(th, mapH - y);
      if (x === 0 && y === 0) {
        ctx.globalAlpha = 1;
        ctx.drawImage(img, 0, 0, dw, dh, x, y, dw, dh);
        continue;
      }
      ctx.globalAlpha = x > 0 || y > 0 ? 0.92 : 1;
      ctx.drawImage(img, 0, 0, dw, dh, x, y, dw, dh);
    }
  }
  ctx.globalAlpha = 1;

  ctx.save();
  for (let x = Math.max(stepX, x0); x < x1; x += stepX) {
    const half = blend / 2;
    const g = ctx.createLinearGradient(x - half, 0, x + half, 0);
    g.addColorStop(0, 'rgba(210, 230, 170, 0)');
    g.addColorStop(0.5, 'rgba(210, 230, 170, 0.35)');
    g.addColorStop(1, 'rgba(210, 230, 170, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - half, y0, blend, y1 - y0);
  }
  for (let y = Math.max(stepY, y0); y < y1; y += stepY) {
    const half = blend / 2;
    const g = ctx.createLinearGradient(0, y - half, 0, y + half);
    g.addColorStop(0, 'rgba(210, 230, 170, 0)');
    g.addColorStop(0.5, 'rgba(210, 230, 170, 0.35)');
    g.addColorStop(1, 'rgba(210, 230, 170, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x0, y - half, x1 - x0, blend);
  }
  ctx.restore();
}

function pulseScale(pulses: SnapPulse[] | undefined, id: string): number {
  const p = pulses?.find((x) => x.id === id);
  if (!p) return 1;
  const t = p.t;
  if (t < 0.35) return 1 + 0.35 * (t / 0.35);
  if (t < 0.7) return 1.35 - 0.25 * ((t - 0.35) / 0.35);
  return 1.1 - 0.1 * ((t - 0.7) / 0.3);
}

function ensureImage(url: string, onLoad?: () => void): HTMLImageElement | null {
  const cached = getCachedImage(url);
  if (cached !== undefined) return cached;
  void loadImage(url).then(() => {
    invalidateWorldCache();
    onLoad?.();
  });
  return null;
}

function drawFinish(
  ctx: CanvasRenderingContext2D,
  finish: Point,
  radius: number,
  hover: boolean,
  onLoad?: () => void
) {
  const img = ensureImage(finishAssetUrl(), onLoad);
  if (img) {
    const size = radius * 2.2;
    ctx.drawImage(img, finish.x - size / 2, finish.y - size / 2, size, size);
  } else {
    ctx.fillStyle = '#e07a5f';
    ctx.beginPath();
    ctx.arc(finish.x, finish.y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('终点', finish.x, finish.y);
  }
  if (hover) {
    ctx.strokeStyle = 'rgba(224,122,95,0.7)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(finish.x, finish.y, radius + 8, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawSupply(
  ctx: CanvasRenderingContext2D,
  s: { x: number; y: number; remaining: number },
  radius: number,
  hover: boolean,
  onLoad?: () => void
) {
  const img = ensureImage(supplyAssetUrl(), onLoad);
  if (img) {
    const size = radius * 2.4;
    ctx.drawImage(img, s.x - size / 2, s.y - size / 2, size, size);
  } else {
    ctx.fillStyle = '#f2cc8f';
    ctx.beginPath();
    ctx.arc(s.x, s.y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = hover ? '#e07a5f' : 'rgba(201,132,47,0.55)';
  ctx.lineWidth = hover ? 3 : 1.5;
  ctx.beginPath();
  ctx.arc(s.x, s.y, radius, 0, Math.PI * 2);
  ctx.stroke();
  drawFishBadge(ctx, s.x, s.y + radius * 0.85, s.remaining, 1);
}

function drawSpawn(
  ctx: CanvasRenderingContext2D,
  sp: Point & { id: string },
  color: string,
  isMine: boolean,
  radius: number,
  nickname?: string,
  onLoad?: () => void
) {
  if (isMine) {
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, radius + 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  const img = ensureImage(spawnAssetUrl(), onLoad);
  if (img) {
    const size = radius * 2.6;
    ctx.drawImage(img, sp.x - size / 2, sp.y - size / 2, size, size);
  } else {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = isMine ? 'bold 12px sans-serif' : '11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isMine ? '我' : '起', sp.x, sp.y);
  }

  if (isMine) {
    ctx.fillStyle = color;
    ctx.font = 'bold 12px "ZCOOL KuaiLe", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('你的起点', sp.x, sp.y - radius - 14);
  } else if (nickname) {
    ctx.fillStyle = 'rgba(43,38,34,0.65)';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(nickname, sp.x, sp.y - radius - 10);
  }
}

function drawDecors(
  ctx: CanvasRenderingContext2D,
  elements: MapElements,
  onLoad?: () => void,
  view?: CameraView
) {
  for (const d of elements.decors) {
    const def = mapItemDef(d.kind);
    const w = d.w ?? def?.defaultW ?? 40;
    const h = d.h ?? def?.defaultH ?? 40;
    if (view && !inView(d.x, d.y, Math.max(w, h) / 2 + 8, view)) continue;
    const url = decorAssetUrl(d.kind);
    const img = url ? ensureImage(url, onLoad) : null;
    if (img) {
      ctx.drawImage(img, d.x - w / 2, d.y - h / 2, w, h);
    } else {
      ctx.fillStyle = DECOR_COLORS[d.kind] ?? '#ccc';
      ctx.globalAlpha = 0.85;
      if (
        d.kind === 'lake' ||
        d.kind === 'rock' ||
        d.kind === 'flower' ||
        d.kind === 'flower2' ||
        d.kind === 'flower3' ||
        d.kind === 'catbed' ||
        d.kind === 'pool'
      ) {
        ctx.beginPath();
        ctx.ellipse(d.x, d.y, w / 2, h / 2, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        roundRect(ctx, d.x - w / 2, d.y - h / 2, w, h, 10);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(43,38,34,0.55)';
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(mapItemLabel(d.kind), d.x, d.y);
    }
  }
}

type Disk = { x: number; y: number; r: number };

function routeHoleDisks(
  state: Pick<RoomState, 'elements' | 'config'>
): Disk[] {
  const disks: Disk[] = state.elements.supplies.map((s) => ({
    x: s.x,
    y: s.y,
    r: state.config.supplyRadius,
  }));
  disks.push({
    x: state.elements.finish.x,
    y: state.elements.finish.y,
    r: state.config.finishRadius,
  });
  for (const sp of state.elements.spawns) {
    disks.push({ x: sp.x, y: sp.y, r: 14 });
  }
  for (const d of state.elements.decors) {
    const def = mapItemDef(d.kind);
    if (!def?.isWaypoint) continue;
    const r = Math.max(16, Math.min(d.w ?? def.defaultW, d.h ?? def.defaultH) / 2);
    disks.push({ x: d.x, y: d.y, r });
  }
  return disks;
}

function insideDisk(p: Point, d: Disk, pad = 0.5): boolean {
  return Math.hypot(p.x - d.x, p.y - d.y) <= d.r - pad;
}

function insideAnyDisk(p: Point, disks: Disk[]): boolean {
  return disks.some((d) => insideDisk(p, d));
}

/** Intersections of segment AB with circle boundary, as t in (0,1). */
function circleHitTs(a: Point, b: Point, d: Disk): number[] {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const fx = a.x - d.x;
  const fy = a.y - d.y;
  const A = dx * dx + dy * dy;
  if (A < 1e-9) return [];
  const B = 2 * (fx * dx + fy * dy);
  const C = fx * fx + fy * fy - d.r * d.r;
  const disc = B * B - 4 * A * C;
  if (disc < 0) return [];
  const s = Math.sqrt(disc);
  const ts: number[] = [];
  for (const t of [(-B - s) / (2 * A), (-B + s) / (2 * A)]) {
    if (t > 1e-4 && t < 1 - 1e-4) ts.push(t);
  }
  return ts;
}

/**
 * Draw polyline but never stroke inside supply / finish / spawn disks,
 * so routes don't show chords through station centers.
 */
function drawRouteOutsideDisks(
  ctx: CanvasRenderingContext2D,
  points: Point[],
  color: string,
  width: number,
  disks: Disk[]
) {
  if (points.length < 2) return;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = 0.85;

  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    let cuts = [0, 1];
    for (const d of disks) {
      cuts.push(...circleHitTs(a, b, d));
    }
    cuts = [...new Set(cuts.map((t) => +t.toFixed(5)))].sort((x, y) => x - y);

    for (let k = 0; k < cuts.length - 1; k++) {
      const t0 = cuts[k]!;
      const t1 = cuts[k + 1]!;
      const mid = {
        x: a.x + (b.x - a.x) * ((t0 + t1) / 2),
        y: a.y + (b.y - a.y) * ((t0 + t1) / 2),
      };
      if (insideAnyDisk(mid, disks)) continue;
      const p0 = { x: a.x + (b.x - a.x) * t0, y: a.y + (b.y - a.y) * t0 };
      const p1 = { x: a.x + (b.x - a.x) * t1, y: a.y + (b.y - a.y) * t1 };
      if (Math.hypot(p1.x - p0.x, p1.y - p0.y) < 0.8) continue;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

const CAT_WALK_COLS = 8;
const CAT_WALK_FPS = 12;
const catPrev = new Map<string, { x: number; y: number }>();
const catFacing = new Map<string, number>();

function facingFor(id: string, x: number, y: number): number {
  const prev = catPrev.get(id);
  catPrev.set(id, { x, y });
  if (!prev) return catFacing.get(id) ?? 1;
  const dx = x - prev.x;
  if (Math.abs(dx) > 0.2) {
    const dir = dx >= 0 ? 1 : -1;
    catFacing.set(id, dir);
    return dir;
  }
  return catFacing.get(id) ?? 1;
}

function drawCat(
  ctx: CanvasRenderingContext2D,
  playerId: string,
  x: number,
  y: number,
  color: string,
  status: CatState['status'],
  t: number,
  radius: number
) {
  const sheet = getCatWalkSheet();
  if (sheet && status === 'moving') {
    drawWalkSprite(ctx, sheet, playerId, x, y, color, t, radius);
    return;
  }

  ctx.save();
  let ox = x;
  let oy = y;
  if (status === 'playing') {
    ox += Math.sin(t * 8) * 4;
    oy += Math.abs(Math.sin(t * 10)) * -3;
  }
  ctx.translate(ox, oy);
  if (status === 'fighting') {
    ctx.rotate(Math.sin(t * 20) * 0.2);
  }
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-radius * 0.66, -radius * 0.5);
  ctx.lineTo(-radius, -radius * 1.33);
  ctx.lineTo(-radius * 0.16, -radius * 0.83);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(radius * 0.66, -radius * 0.5);
  ctx.lineTo(radius, -radius * 1.33);
  ctx.lineTo(radius * 0.16, -radius * 0.83);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(-radius * 0.33, -radius * 0.08, radius * 0.18, 0, Math.PI * 2);
  ctx.arc(radius * 0.33, -radius * 0.08, radius * 0.18, 0, Math.PI * 2);
  ctx.fill();
  if (status === 'collecting') {
    drawFishIcon(ctx, 0, -radius * 1.8, 7);
  }
  if (status === 'playing') {
    ctx.fillStyle = 'rgba(255,140,160,0.9)';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('♥', 0, -radius * 1.7);
  }
  ctx.restore();
}

function drawWalkSprite(
  ctx: CanvasRenderingContext2D,
  sheet: HTMLCanvasElement,
  playerId: string,
  x: number,
  y: number,
  color: string,
  t: number,
  radius: number
) {
  const fw = Math.max(1, Math.floor(sheet.width / CAT_WALK_COLS));
  const fh = sheet.height;
  const seed = playerId.split('').reduce((n, ch) => n + ch.charCodeAt(0), 0);
  const frame = Math.floor(t * CAT_WALK_FPS + seed) % CAT_WALK_COLS;
  const destH = radius * 8;
  const destW = destH * (fw / fh);
  const face = facingFor(playerId, x, y);

  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.5;
  ctx.beginPath();
  ctx.ellipse(0, destH * 0.28, destW * 0.36, destH * 0.08, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.scale(face, 1);
  ctx.drawImage(sheet, frame * fw, 0, fw, fh, -destW / 2, -destH * 0.72, destW, destH);
  ctx.restore();
}

/** Canvas 上的小鱼干剪影 */
function drawFishIcon(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.save();
  ctx.translate(x, y);
  const s = size / 8;
  ctx.scale(s, s);
  ctx.fillStyle = '#ff8fab';
  ctx.beginPath();
  ctx.ellipse(0, 0, 8, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(7, 0);
  ctx.lineTo(12, -5);
  ctx.lineTo(12, 5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3a2f38';
  ctx.beginPath();
  ctx.arc(-3.5, -0.5, 1.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFishBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  count: number,
  scale = 1
) {
  ctx.save();
  drawFishIcon(ctx, x - 7 * scale, y, 7 * scale);
  ctx.fillStyle = '#2b2622';
  ctx.font = `bold ${Math.round(11 * scale)}px "Noto Sans SC", sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(count), x + 1 * scale, y + 0.5);
  ctx.restore();
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
