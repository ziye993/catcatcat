import { useEffect, useMemo, useRef, useState } from 'react';
import type { Point, RoomState, CatState, SupplyRuntime } from '@catcatcat/shared';
import {
  isWaypointDecor,
  mapItemDef,
  pathLength,
  pointOnCircleEdge,
  startingFishAfterRoute,
} from '@catcatcat/shared';
import { prefetchMapAssets } from './assets';
import { drawScene, invalidateWorldCache, type SnapPulse } from './drawMap';
import { FishIcon } from './FishIcon';
import { Minimap } from './Minimap';
import {
  type Cam,
  centerCamOn,
  clampCam,
  panCam,
  screenToWorld,
} from './mapCamera';
import styles from './RouteCanvas.module.css';

type Props = {
  state: RoomState;
  draftEnabled: boolean;
  spawnRace?: boolean;
  draftColor?: string;
  mySpawnId?: string | null;
  cats?: CatState[];
  supplies?: SupplyRuntime[];
  onRouteCommit?: (points: Point[]) => void;
  onRouteClear?: () => void;
  onClaimSpawn?: (spawnId: string) => void;
  /** Follow this world point while running (player cat). */
  followTarget?: { x: number; y: number } | null;
  followEnabled?: boolean;
  /** Skip rAF paint while a full-screen overlay covers the map (prep / countdown). */
  paintPaused?: boolean;
  /** Figma bottom toolbar: route ready controls (chrome only). */
  draftReady?: {
    ready: boolean;
    canReady: boolean;
    onReady: () => void;
    onCancel: () => void;
  };
  /** Hide clear/ready — those live on the planning chrome. */
  compactDraftBar?: boolean;
};

const SPAWN_RADIUS = 14;
const CLICK_PAD = 10;

type ChainNode = {
  id: string;
  x: number;
  y: number;
  radius: number;
  kind: 'spawn' | 'supply' | 'finish' | 'decor' | 'waypoint';
};

/**
 * Large-map viewport:
 * - drag / wheel to pan (no scrollbars)
 * - Ctrl+LMB place route, Ctrl+RMB undo
 * - Space resumes camera follow
 */
export function RouteCanvas({
  state,
  draftEnabled,
  spawnRace = false,
  draftColor,
  mySpawnId,
  cats,
  supplies,
  onRouteCommit,
  onRouteClear,
  onClaimSpawn,
  followTarget = null,
  followEnabled = false,
  paintPaused = false,
  draftReady,
  compactDraftBar = false,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [uiTick, setUiTick] = useState(0);
  const [error, setError] = useState('');
  const [cam, setCam] = useState<Cam>({ x: 0, y: 0 });
  const [viewSize, setViewSize] = useState({ w: 500, h: 500 });
  const [following, setFollowing] = useState(true);

  const chainRef = useRef<ChainNode[]>([]);
  const legsRef = useRef<Point[][]>([]);
  const pulses = useRef<SnapPulse[]>([]);
  const finishedRef = useRef(false);
  const cursorRef = useRef<Point | null>(null);
  const previewBlockedRef = useRef(false);
  const smoothCatsRef = useRef(new Map<string, { x: number; y: number }>());
  const lastPaintRef = useRef(performance.now());
  const camRef = useRef(cam);
  const viewRef = useRef(viewSize);
  const followingRef = useRef(following);
  const hoverIdRef = useRef<string | null>(null);
  const panDrag = useRef<{
    px: number;
    py: number;
    cx: number;
    cy: number;
    moved: boolean;
  } | null>(null);

  viewRef.current = viewSize;
  followingRef.current = following;
  if (!panDrag.current) camRef.current = cam;

  const stateRef = useRef(state);
  const catsRef = useRef(cats);
  const suppliesRef = useRef(supplies);
  const draftEnabledRef = useRef(draftEnabled);
  const draftColorRef = useRef(draftColor);
  const mySpawnIdRef = useRef(mySpawnId);
  const onRouteCommitRef = useRef(onRouteCommit);
  const onRouteClearRef = useRef(onRouteClear);
  const followTargetRef = useRef(followTarget);
  const followEnabledRef = useRef(followEnabled);
  const paintPausedRef = useRef(paintPaused);
  const lastCamUiRef = useRef(0);

  stateRef.current = state;
  catsRef.current = cats;
  suppliesRef.current = supplies;
  draftEnabledRef.current = draftEnabled;
  draftColorRef.current = draftColor;
  mySpawnIdRef.current = mySpawnId;
  onRouteCommitRef.current = onRouteCommit;
  onRouteClearRef.current = onRouteClear;
  followTargetRef.current = followTarget;
  followEnabledRef.current = followEnabled;
  paintPausedRef.current = paintPaused;

  const mySpawn = state.elements.spawns.find((s) => s.id === mySpawnId) ?? null;

  useEffect(() => {
    prefetchMapAssets(
      state.elements.decors.map((d) => d.kind),
      state.config.backgroundUrl
    );
  }, [state.elements.decors, state.config.backgroundUrl]);

  useEffect(() => {
    if (!draftEnabled || !mySpawn) return;
    reset(mySpawn);
    setUiTick((n) => n + 1);
  }, [draftEnabled, mySpawnId, mySpawn?.x, mySpawn?.y]);

  // Measure viewport
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const apply = () => {
      const r = el.getBoundingClientRect();
      const w = Math.max(500, Math.floor(r.width));
      const h = Math.max(500, Math.floor(r.height));
      setViewSize({ w, h });
      setCam((c) => clampCam(c, state.width, state.height, w, h));
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => ro.disconnect();
  }, [state.width, state.height]);

  // Center on my spawn when entering draft / spawn race
  useEffect(() => {
    if (mySpawn) {
      setCam(centerCamOn(mySpawn, state.width, state.height, viewSize.w, viewSize.h));
    }
  }, [mySpawnId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Camera follow — write camRef in paint loop; throttle React state for Minimap only
  useEffect(() => {
    if (!followEnabled || !following || !followTarget) return;
    const next = centerCamOn(
      followTarget,
      state.width,
      state.height,
      viewSize.w,
      viewSize.h
    );
    camRef.current = next;
  }, [followEnabled, following, followTarget?.x, followTarget?.y, viewSize.w, viewSize.h, state.width, state.height]);

  // One paint when overlay lifts so the map isn't stale
  useEffect(() => {
    if (paintPaused) return;
    paint(performance.now());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paintPaused]);

  // Space = resume follow
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) {
        return;
      }
      e.preventDefault();
      if (followEnabledRef.current) {
        setFollowing(true);
        const ft = followTargetRef.current;
        if (ft) {
          setCam(
            centerCamOn(
              ft,
              stateRef.current.width,
              stateRef.current.height,
              viewRef.current.w,
              viewRef.current.h
            )
          );
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  function reset(spawn: Point & { id: string }) {
    chainRef.current = [
      {
        id: `spawn:${spawn.id}`,
        x: spawn.x,
        y: spawn.y,
        radius: SPAWN_RADIUS,
        kind: 'spawn',
      },
    ];
    legsRef.current = [];
    finishedRef.current = false;
    pulses.current = [];
    cursorRef.current = null;
    previewBlockedRef.current = false;
    hoverIdRef.current = null;
    setError('');
  }

  useEffect(() => {
    let alive = true;
    let raf = 0;
    const tick = (now: number) => {
      if (!alive) return;
      if (pulses.current.length) {
        pulses.current = pulses.current
          .map((p) => ({ ...p, t: p.t + 0.05 }))
          .filter((p) => p.t < 1);
      }
      if (!paintPausedRef.current) {
        // Follow camera at paint rate without React setState every tick
        if (followEnabledRef.current && followingRef.current && followTargetRef.current) {
          const ft = followTargetRef.current;
          const s = stateRef.current;
          const v = viewRef.current;
          camRef.current = centerCamOn(ft, s.width, s.height, v.w, v.h);
          if (now - lastCamUiRef.current > 120) {
            lastCamUiRef.current = now;
            setCam(camRef.current);
          }
        }
        paint(now);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
  }, []);

  function currentAnchor(): ChainNode | null {
    return chainRef.current[chainRef.current.length - 1] ?? null;
  }

  function specialNodes(): ChainNode[] {
    const s = stateRef.current;
    const visited = new Set(
      chainRef.current
        .filter(
          (n) =>
            n.kind === 'supply' || n.kind === 'finish' || n.kind === 'decor'
        )
        .map((n) => n.id)
    );
    const list: ChainNode[] = [];
    for (const sup of s.elements.supplies) {
      if (visited.has(sup.id)) continue;
      list.push({
        id: sup.id,
        x: sup.x,
        y: sup.y,
        radius: s.config.supplyRadius,
        kind: 'supply',
      });
    }
    for (const d of s.elements.decors) {
      if (!isWaypointDecor(d.kind)) continue;
      if (visited.has(`decor:${d.id}`)) continue;
      const def = mapItemDef(d.kind);
      const r = Math.max(
        16,
        Math.min(d.w ?? def?.defaultW ?? 40, d.h ?? def?.defaultH ?? 40) / 2
      );
      list.push({
        id: `decor:${d.id}`,
        x: d.x,
        y: d.y,
        radius: r,
        kind: 'decor',
      });
    }
    if (!visited.has('finish')) {
      const f = s.elements.finish;
      list.push({
        id: 'finish',
        x: f.x,
        y: f.y,
        radius: s.config.finishRadius,
        kind: 'finish',
      });
    }
    return list;
  }

  function hitSpecial(p: Point): ChainNode | null {
    let best: ChainNode | null = null;
    let bestDist = Infinity;
    for (const n of specialNodes()) {
      const d = Math.hypot(n.x - p.x, n.y - p.y);
      if (d <= n.radius + CLICK_PAD && d < bestDist) {
        best = n;
        bestDist = d;
      }
    }
    return best;
  }

  function isLooseNode(n: ChainNode): boolean {
    return n.kind === 'waypoint';
  }

  function visualLeg(from: ChainNode, to: ChainNode): Point[] {
    if (isLooseNode(from) && isLooseNode(to)) {
      return [
        { x: from.x, y: from.y },
        { x: to.x, y: to.y },
      ];
    }
    if (isLooseNode(from)) {
      return [
        { x: from.x, y: from.y },
        pointOnCircleEdge(to, from, to.radius),
      ];
    }
    if (isLooseNode(to)) {
      return [
        pointOnCircleEdge(from, to, from.radius),
        { x: to.x, y: to.y },
      ];
    }
    return [
      pointOnCircleEdge(from, to, from.radius),
      pointOnCircleEdge(to, from, to.radius),
    ];
  }

  function centerPath(): Point[] {
    return chainRef.current.map((n) => ({ x: n.x, y: n.y }));
  }

  function canPlace(_from: ChainNode, to: Point): { ok: true } | { ok: false; error: string } {
    const s = stateRef.current;
    const maxLen = s.config.initialFish * s.config.pxPerFish;
    const nextLen = pathLength([...centerPath(), to]);
    if (nextLen > maxLen) {
      return { ok: false, error: 'FISH_SHORT' };
    }
    return { ok: true };
  }

  function displayCats(now: number): CatState[] | undefined {
    const list = catsRef.current;
    if (!list) return undefined;
    const dt = Math.min(0.05, (now - lastPaintRef.current) / 1000);
    lastPaintRef.current = now;
    const store = smoothCatsRef.current;
    const ids = new Set(list.map((c) => c.playerId));
    for (const id of store.keys()) {
      if (!ids.has(id)) store.delete(id);
    }
    const follow = 16;
    const a = 1 - Math.exp(-follow * dt);
    return list.map((c) => {
      let s = store.get(c.playerId);
      if (!s) {
        s = { x: c.x, y: c.y };
        store.set(c.playerId, s);
      } else {
        s.x += (c.x - s.x) * a;
        s.y += (c.y - s.y) * a;
      }
      return { ...c, x: s.x, y: s.y };
    });
  }

  function paint(now = performance.now()) {
    const canvas = canvasRef.current;
    const s = stateRef.current;
    const vs = viewRef.current;
    const c = camRef.current;
    if (!canvas) return;
    if (canvas.width !== vs.w) canvas.width = vs.w;
    if (canvas.height !== vs.h) canvas.height = vs.h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const anchor = currentAnchor();
    const previewLegs = [...legsRef.current];
    let previewColor = draftColorRef.current;

    if (
      draftEnabledRef.current &&
      !finishedRef.current &&
      anchor &&
      cursorRef.current
    ) {
      const special = hoverIdRef.current
        ? specialNodes().find((n) => n.id === hoverIdRef.current) ?? null
        : null;
      const toNode: ChainNode = special ?? {
        id: 'cursor',
        x: cursorRef.current.x,
        y: cursorRef.current.y,
        radius: 0,
        kind: 'waypoint',
      };
      const check = canPlace(anchor, { x: toNode.x, y: toNode.y });
      previewBlockedRef.current = !check.ok;
      if (!check.ok) previewColor = '#c0392b';
      previewLegs.push(visualLeg(anchor, toNode));
    }

    drawScene(ctx, s, {
      cats: displayCats(now),
      supplies: suppliesRef.current,
      draftLegs: draftEnabledRef.current ? previewLegs : undefined,
      draftColor: previewColor,
      showAllRoutes: true,
      mySpawnId: mySpawnIdRef.current,
      hoverSnapId: hoverIdRef.current ?? (anchor && !finishedRef.current ? anchor.id : null),
      pulses: pulses.current,
      cursorHint: null,
      cursorFrom: null,
      view: { x: c.x, y: c.y, w: vs.w, h: vs.h },
      backgroundUrl: s.config.backgroundUrl,
      onAssetsLoad: invalidateWorldCache,
    });

    if (draftEnabledRef.current) {
      for (const n of chainRef.current) {
        if (n.kind !== 'waypoint') continue;
        const sx = n.x - c.x;
        const sy = n.y - c.y;
        ctx.fillStyle = draftColorRef.current ?? '#e07a5f';
        ctx.beginPath();
        ctx.arc(sx, sy, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    if (draftEnabledRef.current && anchor && !finishedRef.current) {
      const t = (performance.now() / 400) % (Math.PI * 2);
      const r = Math.max(anchor.radius, 8) + 4 + Math.sin(t) * 3;
      ctx.strokeStyle = previewBlockedRef.current
        ? '#c0392b'
        : draftColorRef.current ?? '#e07a5f';
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(anchor.x - c.x, anchor.y - c.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      ctx.fillStyle = draftColorRef.current ?? '#e07a5f';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        'Ctrl+左键连线 · Ctrl+右键撤销 · 拖动平移',
        anchor.x - c.x,
        anchor.y - c.y - Math.max(anchor.radius, 8) - 14
      );
    }
  }

  function toWorld(e: React.PointerEvent<HTMLCanvasElement>): Point {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    return screenToWorld(
      sx,
      sy,
      camRef.current,
      rect.width,
      rect.height,
      viewRef.current.w,
      viewRef.current.h
    );
  }

  function triggerPulse(id: string) {
    pulses.current = [...pulses.current.filter((p) => p.id !== id), { id, t: 0 }];
  }

  function appendNode(node: ChainNode, withPulse: boolean) {
    const anchor = currentAnchor();
    if (!anchor || finishedRef.current) return;

    const check = canPlace(anchor, { x: node.x, y: node.y });
    if (!check.ok) {
      setError(check.error);
      return;
    }

    setError('');
    legsRef.current = [...legsRef.current, visualLeg(anchor, node)];
    chainRef.current = [...chainRef.current, node];
    if (withPulse) triggerPulse(node.id);

    if (node.kind === 'finish') {
      finishedRef.current = true;
      onRouteCommitRef.current?.(centerPath());
    }
    setUiTick((n) => n + 1);
  }

  function breakFollow() {
    if (followEnabledRef.current && followingRef.current) {
      setFollowing(false);
    }
  }

  function flushCamUi() {
    const next = camRef.current;
    lastCamUiRef.current = performance.now();
    setCam((prev) => (prev.x === next.x && prev.y === next.y ? prev : { ...next }));
  }

  function applyCam(next: Cam) {
    const clamped = clampCam(
      next,
      stateRef.current.width,
      stateRef.current.height,
      viewRef.current.w,
      viewRef.current.h
    );
    camRef.current = clamped;
    const now = performance.now();
    if (now - lastCamUiRef.current > 80) flushCamUi();
  }

  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (panDrag.current) {
      const d = panDrag.current;
      const dx = e.clientX - d.px;
      const dy = e.clientY - d.py;
      if (Math.hypot(dx, dy) > 3) d.moved = true;
      applyCam({ x: d.cx - dx, y: d.cy - dy });
      return;
    }

    if (!draftEnabled || finishedRef.current) {
      cursorRef.current = null;
      hoverIdRef.current = null;
      return;
    }
    if (!e.ctrlKey) {
      cursorRef.current = null;
      hoverIdRef.current = null;
      return;
    }
    const p = toWorld(e);
    cursorRef.current = p;
    hoverIdRef.current = hitSpecial(p)?.id ?? null;
  }

  function hitSpawn(p: Point): string | null {
    let best: string | null = null;
    let bestDist = Infinity;
    for (const sp of stateRef.current.elements.spawns) {
      const taken = stateRef.current.players.some((pl) => pl.spawnId === sp.id);
      if (taken) continue;
      const d = Math.hypot(sp.x - p.x, sp.y - p.y);
      if (d <= SPAWN_RADIUS + CLICK_PAD && d < bestDist) {
        best = sp.id;
        bestDist = d;
      }
    }
    return best;
  }

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    // Ctrl + path tools
    if (e.ctrlKey && draftEnabled && mySpawn) {
      if (e.button === 2) {
        e.preventDefault();
        undoLast();
        return;
      }
      if (e.button === 0 && !finishedRef.current) {
        const p = toWorld(e);
        const special = hitSpecial(p);
        if (special) {
          appendNode(special, true);
          return;
        }
        appendNode(
          {
            id: `wp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            x: p.x,
            y: p.y,
            radius: 0,
            kind: 'waypoint',
          },
          false
        );
        return;
      }
    }

    // Spawn claim: plain click (not ctrl)
    if (spawnRace && e.button === 0 && !e.ctrlKey) {
      const sid = hitSpawn(toWorld(e));
      if (sid) {
        onClaimSpawn?.(sid);
        return;
      }
    }

    // Pan with L/R mouse
    if (e.button === 0 || e.button === 2) {
      if (e.button === 2) e.preventDefault();
      breakFollow();
      panDrag.current = {
        px: e.clientX,
        py: e.clientY,
        cx: camRef.current.x,
        cy: camRef.current.y,
        moved: false,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  }

  function onPointerUp(e: React.PointerEvent<HTMLCanvasElement>) {
    panDrag.current = null;
    flushCamUi();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  }

  function onContextMenu(e: React.MouseEvent<HTMLCanvasElement>) {
    e.preventDefault();
  }

  function onPointerLeave() {
    cursorRef.current = null;
    hoverIdRef.current = null;
  }

  function onWheel(e: React.WheelEvent<HTMLCanvasElement>) {
    e.preventDefault();
    breakFollow();
    const speed = 1;
    if (e.shiftKey) {
      applyCam(
        panCam(
          camRef.current,
          e.deltaY * speed,
          0,
          stateRef.current.width,
          stateRef.current.height,
          viewRef.current.w,
          viewRef.current.h
        )
      );
    } else {
      applyCam(
        panCam(
          camRef.current,
          e.deltaX * speed,
          e.deltaY * speed,
          stateRef.current.width,
          stateRef.current.height,
          viewRef.current.w,
          viewRef.current.h
        )
      );
    }
  }

  function undoLast() {
    if (chainRef.current.length <= 1) return;
    const wasFinished = finishedRef.current;
    finishedRef.current = false;
    chainRef.current = chainRef.current.slice(0, -1);
    legsRef.current = legsRef.current.slice(0, -1);
    if (wasFinished) onRouteClearRef.current?.();
    setError('');
    setUiTick((n) => n + 1);
  }

  function clearAll() {
    if (!mySpawn) return;
    const wasFinished = finishedRef.current;
    reset(mySpawn);
    if (wasFinished) onRouteClearRef.current?.();
    setUiTick((n) => n + 1);
  }

  const maxLen = state.config.initialFish * state.config.pxPerFish;
  const routePx = pathLength(centerPath());
  const hops = Math.max(0, chainRef.current.length - 1);
  const fishInfo = startingFishAfterRoute({
    initialFish: state.config.initialFish,
    routeLengthPx: routePx,
    pxPerFish: state.config.pxPerFish,
  });

  const markers = [
    ...state.elements.spawns.map((s) => ({
      x: s.x,
      y: s.y,
      color: state.players.find((p) => p.spawnId === s.id)?.color ?? '#888',
    })),
    ...state.elements.supplies.map((s) => ({ x: s.x, y: s.y, color: '#f2cc8f' })),
    {
      x: state.elements.finish.x,
      y: state.elements.finish.y,
      color: '#e07a5f',
    },
  ];

  const myCat = cats?.find((c) => c.playerId === (mySpawnId ? state.players.find((p) => p.spawnId === mySpawnId)?.id : undefined));
  // better: find by nickname via parent — use followTarget as me marker
  const meMarker = followTarget
    ? { x: followTarget.x, y: followTarget.y, color: draftColor ?? '#e07a5f' }
    : mySpawn
      ? { x: mySpawn.x, y: mySpawn.y, color: draftColor ?? '#e07a5f' }
      : null;

  void myCat;

  const budgetPct = Math.min(100, Math.round((fishInfo.used / Math.max(1, state.config.initialFish)) * 100));

  return (
    <div className={`${styles.stage}${compactDraftBar ? ` ${styles.stageFill}` : ''}`}>
      {draftEnabled && (
        <div className={styles.draftBar}>
          <div className={styles.budget}>
            <div className={styles.budgetHead}>
              <span className={styles.budgetTitle}>🐟 鱼干预算</span>
              <span className={styles.budgetNums}>
                已用 {fishInfo.used} / 剩余 {fishInfo.remaining} / 携{fishInfo.startFish}
              </span>
            </div>
            <div className={styles.budgetTrack} aria-hidden>
              <div className={styles.budgetFill} style={{ width: `${budgetPct}%` }} />
            </div>
            <p className={styles.budgetHint}>
              路线 {Math.round(routePx)} / {Math.round(maxLen)} px
              {hops > 0 ? ` · ${hops} 折点` : ''}
              {finishedRef.current ? ' · 已到终点' : ' · Ctrl+左键加点 / Ctrl+右键撤销'}
              <span style={{ display: 'none' }}>{uiTick}</span>
            </p>
          </div>
          <div className={styles.draftActions}>
            <button type="button" className="cozy-ghost" onClick={undoLast} disabled={hops === 0}>
              ↩️ 撤销
            </button>
            {!compactDraftBar && (
              <button type="button" className="cozy-ghost" onClick={clearAll}>
                🗑 清除路线
              </button>
            )}
            {!compactDraftBar && draftReady && !draftReady.ready && (
              <button
                type="button"
                className="cozy-cta"
                disabled={!draftReady.canReady}
                onClick={draftReady.onReady}
              >
                路线就绪 🐾
              </button>
            )}
            {!compactDraftBar && draftReady?.ready && (
              <button type="button" className="cozy-ghost" onClick={draftReady.onCancel}>
                取消就绪
              </button>
            )}
          </div>
        </div>
      )}
      {followEnabled && (
        <div className={styles.followPill}>
          {following ? '视角跟随中 · 拖动可解锁' : '视角已解锁 · 按空格重新跟随'}
        </div>
      )}
      {error && (
        <div className={`error ${styles.routeError}`}>
          {error === 'FISH_SHORT' ? (
            <>
              <FishIcon size={15} /> 不够，路线太长了
            </>
          ) : (
            error
          )}
        </div>
      )}
      <div className="map-viewport" ref={wrapRef}>
        <canvas
          ref={canvasRef}
          className="map-viewport-canvas"
          style={{
            cursor: panDrag.current ? 'grabbing' : 'grab',
            width: '100%',
            height: '100%',
          }}
          onPointerMove={onPointerMove}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerLeave={onPointerLeave}
          onContextMenu={onContextMenu}
          onWheel={onWheel}
        />
        <Minimap
          worldW={state.width}
          worldH={state.height}
          viewW={viewSize.w}
          viewH={viewSize.h}
          cam={cam}
          onCamChange={(c) => {
            breakFollow();
            applyCam(c);
          }}
          markers={markers}
          myMarker={meMarker}
        />
      </div>
    </div>
  );
}
