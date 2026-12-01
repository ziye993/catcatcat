import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject, type PointerEvent } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { CatState, Point, RoomState, SupplyRuntime } from '@catcatcat/shared';
import { pathLength, startingFishAfterRoute } from '@catcatcat/shared';
import {
  CatMarker,
  GAME_CONFIG,
  SPAWN_HIT_RADIUS,
  TERRAIN_BOUNDS,
  TownMapBase,
  TownSpritesLayer,
  RiverStroke,
  createTownScene,
  distance,
  simplifyPath,
  parseTownLayout,
  useTownLayout,
  world,
  FishMark,
  type TownScene,
} from '../core';
import { coreToRoom, roomLenToCore, roomToCore } from './playCoords';
import { applyCoastToIsland } from '../core/mapData';
import { TerrainPaint } from '../core/TerrainPaint';
import { terrainPaintBounds, resolveIslands } from '../core/terrain';
import { layoutHasBakedTownArt } from '../core/townLayout';
import { FishIcon } from './FishIcon';
import type { CatPose } from '../core/CatMarker';
import { preloadCatAssets } from '../core/catAssets';
import styles from './CorePlayCanvas.module.css';

type Props = {
  state: RoomState;
  draftEnabled: boolean;
  spawnRace?: boolean;
  draftColor?: string;
  mySpawnId?: string | null;
  cats?: CatState[];
  catsLiveRef?: MutableRefObject<CatState[] | undefined>;
  supplies?: SupplyRuntime[];
  suppliesLiveRef?: MutableRefObject<SupplyRuntime[] | undefined>;
  onRouteCommit?: (points: Point[]) => void;
  onRouteClear?: () => void;
  onClaimSpawn?: (spawnId: string) => void;
  followTarget?: { x: number; y: number } | null;
  followPlayerId?: string | null;
  followEnabled?: boolean;
  compactDraftBar?: boolean;
};

type Draft = { path: Point[]; complete: boolean };

function emptyDraft(spawn: Point | null): Draft {
  return { path: spawn ? [{ ...spawn }] : [], complete: false };
}

export const CorePlayCanvas = memo(function CorePlayCanvas({
  state,
  draftEnabled,
  spawnRace = false,
  draftColor,
  mySpawnId,
  cats,
  catsLiveRef,
  supplies,
  suppliesLiveRef,
  onRouteCommit,
  onRouteClear,
  onClaimSpawn,
  followTarget = null,
  followPlayerId = null,
  followEnabled = false,
  compactDraftBar = false,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<SVGSVGElement>(null);
  const sceneRef = useRef<TownScene | null>(null);
  const latest = useRef({
    state,
    draftEnabled,
    spawnRace,
    draftColor,
    mySpawnId,
    cats,
    catsLiveRef,
    supplies,
    suppliesLiveRef,
    followTarget,
    followPlayerId,
    followEnabled,
    onRouteCommit,
    onRouteClear,
    onClaimSpawn,
  });
  latest.current = {
    state,
    draftEnabled,
    spawnRace,
    draftColor,
    mySpawnId,
    cats,
    catsLiveRef,
    supplies,
    suppliesLiveRef,
    followTarget,
    followPlayerId,
    followEnabled,
    onRouteCommit,
    onRouteClear,
    onClaimSpawn,
  };
  const lastUiTick = useRef(0);

  const { layout: fallbackLayout } = useTownLayout();
  const layout = useMemo(
    () => parseTownLayout(state.elements.layout) ?? fallbackLayout,
    [state.elements.layout, fallbackLayout],
  );
  useLayoutEffect(() => {
    if (layout.coast) applyCoastToIsland(layout.coast);
  }, [layout]);
  const [bootError, setBootError] = useState('');
  const [hint, setHint] = useState('');
  const [viewMode, setViewMode] = useState(false);
  const [animated, setAnimated] = useState(() => {
    const saved = localStorage.getItem('cat-core-map-idle');
    return saved ? saved !== 'off' : !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [following, setFollowing] = useState(true);
  const [cameraAngle, setCameraAngle] = useState(-Math.PI / 2);
  const [tick, setTick] = useState(0);
  const gesture = useRef<{ id: number; x: number; y: number; mode: 'draw' | 'rotate' | 'pan'; rotateDrag: number } | null>(null);
  const followingRef = useRef(following);
  followingRef.current = following;
  const endStrokeRef = useRef(() => {});
  const draftRef = useRef<Draft>(emptyDraft(null));
  const prevCat = useRef(new Map<string, CatPose>());

  function syncLiveCats() {
    const cur = latest.current;
    const list = cur.catsLiveRef?.current ?? cur.cats;
    if (!list?.length) return;
    const w = cur.state.width;
    const h = cur.state.height;
    for (const cat of list) {
      const p = roomToCore(cat, w, h);
      const prev = prevCat.current.get(cat.playerId);
      const moved = prev ? Math.hypot(p.x - prev.x, p.y - prev.y) : 0;
      const angle = moved > 0.4 ? Math.atan2(p.y - prev!.y, p.x - prev!.x) : prev?.angle ?? 0;
      prevCat.current.set(cat.playerId, {
        x: p.x,
        y: p.y,
        angle: Number.isFinite(angle) ? angle : prev?.angle ?? 0,
        status: cat.status,
        fish: cat.fish,
        speedBoostPercent: cat.speedBoostPercent,
      });
    }
  }

  const mySpawn = state.elements.spawns.find((s) => s.id === mySpawnId) ?? null;
  const me = state.players.find((p) => p.spawnId === mySpawnId) ?? null;
  const heroRoster = state.players.map(player => `${player.id}:${player.heroId}`).join(',');
  useEffect(() => {
    void preloadCatAssets(state.players.map(player => player.heroId));
    const active = new Set(state.players.map(player => player.id));
    for (const id of prevCat.current.keys()) if (!active.has(id)) prevCat.current.delete(id);
  }, [heroRoster, state.players.length]);

  function collectRoutes() {
    const cur = latest.current;
    const w = cur.state.width;
    const h = cur.state.height;
    const draft = draftRef.current;
    const self = cur.state.players.find((p) => p.spawnId === cur.mySpawnId);
    return Object.entries(cur.state.routes ?? {}).flatMap(([playerId, points], index) => {
      const player = cur.state.players.find((p) => p.id === playerId);
      const mark = ((player ? cur.state.players.indexOf(player) : index) % 2 === 1 ? 2 : 1) as 1 | 2;
      if (self?.id === playerId && draft.path.length > 1) return [];
      return points.length > 1
        ? [{
            points: points.map((p) => roomToCore(p, w, h)),
            color: mark === 1 ? '#e77e3f' : '#9a513a',
            mark,
          }]
        : [];
    }).concat(
      draft.path.length > 1
        ? [{
            points: draft.path,
            color: (self && cur.state.players.indexOf(self) % 2 === 1) ? '#9a513a' : '#e77e3f',
            mark: (self && cur.state.players.indexOf(self) % 2 === 1 ? 2 : 1) as 1 | 2,
          }]
        : [],
    );
  }

  function refreshRoutes() {
    sceneRef.current?.setRoutes(collectRoutes());
  }

  function bumpUi(force = false) {
    const now = performance.now();
    if (!force && now - lastUiTick.current < 80) return;
    lastUiTick.current = now;
    setTick((n) => n + 1);
  }

  useEffect(() => {
    if (!mySpawn) {
      draftRef.current = emptyDraft(null);
      setTick((n) => n + 1);
      refreshRoutes();
      return;
    }
    const coreSpawn = roomToCore(mySpawn, state.width, state.height);
    const existing = me?.id ? state.routes?.[me.id] : undefined;
    if (existing && existing.length >= 2) {
      draftRef.current = {
        path: existing.map((p) => roomToCore(p, state.width, state.height)),
        complete: true,
      };
    } else if (draftRef.current.complete || draftRef.current.path.length <= 1) {
      draftRef.current = emptyDraft(coreSpawn);
    }
    setHint('');
    setTick((n) => n + 1);
    refreshRoutes();
  }, [draftEnabled, mySpawnId, mySpawn?.x, mySpawn?.y, me?.id, state.width, state.height]);

  useEffect(() => {
    if (!canvasRef.current || !overlayRef.current) return;
    let town: TownScene;
    try {
      town = createTownScene(canvasRef.current, overlayRef.current);
    } catch {
      queueMicrotask(() => setBootError('无法启动 3D 场景，请启用浏览器硬件加速后刷新。'));
      return;
    }
    sceneRef.current = town;
    refreshRoutes();
    const canvas = canvasRef.current;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      followingRef.current = false;
      setFollowing(false);
      town.zoom(Math.exp(event.deltaY * 0.001));
    };
    canvas.addEventListener('wheel', wheel, { passive: false });
    town.setOnFrame(() => {
      const cur = latest.current;
      syncLiveCats();
      if (!cur.followEnabled || !followingRef.current) return;
      const live = cur.catsLiveRef?.current ?? cur.cats;
      const followed =
        (cur.followPlayerId && live?.find((c) => c.playerId === cur.followPlayerId)) ||
        cur.followTarget;
      if (!followed) return;
      const p = roomToCore(followed, cur.state.width, cur.state.height);
      town.camera.setTarget(world(p.x, p.y), false, false, true);
    });
    return () => {
      if (gesture.current?.mode === 'draw') endStrokeRef.current();
      gesture.current = null;
      canvas.removeEventListener('wheel', wheel);
      town.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    sceneRef.current?.setLayout(layout);
  }, [layout]);

  useEffect(() => {
    sceneRef.current?.setAnimated(animated);
  }, [animated]);

  useEffect(() => {
    setViewMode(!(draftEnabled || spawnRace));
  }, [draftEnabled, spawnRace]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (latest.current.followEnabled) setFollowing(true);
        return;
      }
      if (e.code !== 'KeyQ' && e.code !== 'KeyE') return;
      const town=sceneRef.current;
      if (!town) return;
      e.preventDefault();
      const step=e.code==='KeyQ'?-Math.PI/4:Math.PI/4;
      town.camera.alpha=Math.round(town.camera.alpha/(Math.PI/4))*(Math.PI/4)+step;
      setCameraAngle(town.camera.alpha);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const takenSpawnIds = state.players.map((p) => p.spawnId).filter((id): id is string => Boolean(id));
  const takenKey = takenSpawnIds.join(',');
  const supplySource = supplies ?? state.supplies ?? state.elements.supplies;
  const supplyKey = supplySource.map((s) => `${s.id}:${'remaining' in s ? s.remaining : s.fish}`).join(',');
  const paint = useMemo(() => {
    const w = state.width;
    const h = state.height;
    const supplyList = supplySource.map((s) => ({
      ...s,
      remaining: 'remaining' in s ? s.remaining : s.fish,
      capacity: 'capacity' in s ? s.capacity : s.fish,
    }));
    const finish = roomToCore(state.elements.finish, w, h);
    const finishR = roomLenToCore(state.config.finishRadius, w, h);
    const marks = renderToStaticMarkup(
      <>
        <g transform={`translate(${finish.x} ${finish.y})`}>
          <circle r={Math.max(18, finishR)} fill="rgba(251, 113, 133, 0.12)" stroke="#fb7185" strokeWidth="3" strokeDasharray="8 8" />
          <circle r="16" fill="#fb7185" stroke="#9f1239" strokeWidth="3" />
          <text y="5" textAnchor="middle" fill="#fff7ed" fontSize="11" fontWeight="800">终</text>
        </g>
        {state.elements.spawns.map((spawn) => {
          const taken = takenSpawnIds.includes(spawn.id);
          const active = spawn.id === mySpawnId;
          if (!(spawnRace && !taken) && !active && !taken) return null;
          const p = roomToCore(spawn, w, h);
          const owner = state.players.find((pl) => pl.spawnId === spawn.id);
          const fill = owner?.color ?? (active ? '#fff8e9' : 'rgba(246,241,216,.78)');
          return (
            <g key={spawn.id} transform={`translate(${p.x} ${p.y})`}>
              {active ? <circle r="25" fill="rgba(236,157,78,.12)" stroke="#df8a3d" strokeWidth="2.5" /> : null}
              <circle
                r={active ? 13 : 10}
                fill={fill}
                stroke={active ? '#cf702d' : '#6f9067'}
                strokeWidth={active ? 3 : 2}
                opacity={active ? 1 : 0.88}
              />
              <circle r={active ? 4 : 3} fill={active ? '#df7f32' : '#79986d'} />
            </g>
          );
        })}
        {supplyList.map((supply) => {
          const p = roomToCore(supply, w, h);
          return (
            <g key={supply.id} transform={`translate(${p.x} ${p.y}) scale(.65)`}>
              <FishMark empty={supply.remaining <= 0} dim={supply.remaining / Math.max(1, supply.capacity)} />
            </g>
          );
        })}
      </>,
    );
    const b = terrainPaintBounds(resolveIslands(layout));
    const bw = b.right - b.x;
    const bh = b.bottom - b.y;
    const base = renderToStaticMarkup(
      <svg>
        {layout.islands ? <TerrainPaint islands={layout.islands}><TownSpritesLayer sprites={layout.sprites} pieces="only" /></TerrainPaint>
          : <><TownMapBase surfaceOnly decorate={layoutHasBakedTownArt(layout)} /><TownSpritesLayer sprites={layout.sprites} pieces="only" /></>}
        {layout.rivers.map((river) => (
          <RiverStroke key={river.uid} river={river} />
        ))}
      </svg>,
    ).replace(/^<svg>|<\/svg>$/g, '');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${bw}" height="${bh}" viewBox="${b.x} ${b.y} ${bw} ${bh}">${base}${marks}</svg>`;
  }, [
    layout,
    state.width,
    state.height,
    state.elements.finish,
    state.config.finishRadius,
    state.elements.spawns,
    state.elements.supplies,
    state.players,
    supplyKey,
    spawnRace,
    mySpawnId,
    takenKey,
  ]);

  useEffect(() => {
    sceneRef.current?.paint(paint);
  }, [paint]);

  useEffect(() => {
    refreshRoutes();
  }, [state.routes, draftColor, me?.id, me?.color, state.players]);

  function toRoomPath(path: Point[], complete: boolean): Point[] {
    if (!mySpawn || path.length === 0) return [];
    const room = path.map((p) => coreToRoom(p, state.width, state.height));
    room[0] = { x: mySpawn.x, y: mySpawn.y };
    if (complete) {
      room[room.length - 1] = { x: state.elements.finish.x, y: state.elements.finish.y };
    }
    return room;
  }

  function commitIfReady(path: Point[], complete: boolean) {
    if (!complete) return;
    latest.current.onRouteCommit?.(toRoomPath(path, true));
  }

  function beginStroke(point: Point) {
    if (!draftEnabled) return false;
    const draft = draftRef.current;
    if (!mySpawn || draft.complete) return false;
    const last = draft.path[draft.path.length - 1];
    if (!last) return false;
    const reach = draft.path.length <= 1 ? GAME_CONFIG.continueDrawRadius * 2 : GAME_CONFIG.continueDrawRadius;
    if (distance(last, point) > reach) {
      setHint('从路线末端接着画');
      return false;
    }
    setHint('');
    return true;
  }

  function extendStroke(point: Point) {
    if (!draftEnabled) return;
    const draft = draftRef.current;
    if (!mySpawn || draft.complete) return;
    const last = draft.path[draft.path.length - 1];
    if (!last) return;
    if (distance(last, point) < GAME_CONFIG.drawMinStep) return;
    const nextPath = [...draft.path, point];
    const roomPath = toRoomPath(nextPath, false);
    const maxLen = state.config.initialFish * state.config.pxPerFish;
    if (pathLength(roomPath) > maxLen) {
      setHint('路线太长了，换条近路');
      return;
    }
    const finish = roomToCore(state.elements.finish, state.width, state.height);
    const finishR = roomLenToCore(state.config.finishRadius, state.width, state.height);
    const reached = distance(point, finish) <= finishR;
    const finishedPath = reached ? simplifyPath([...nextPath, finish], GAME_CONFIG.drawMinStep) : nextPath;
    draftRef.current = { path: finishedPath, complete: reached };
    if (hint) setHint('');
    refreshRoutes();
    bumpUi(finishedPath.length <= 3);
  }

  function endStroke() {
    if (!draftEnabled) return;
    const draft = draftRef.current;
    if (!mySpawn || draft.path.length < 2) return;
    const simplified = simplifyPath(draft.path, GAME_CONFIG.drawMinStep);
    draftRef.current = { ...draft, path: simplified };
    refreshRoutes();
    bumpUi(true);
    commitIfReady(simplified, draft.complete);
  }
  endStrokeRef.current = endStroke;

  function hitSpawn(point: Point) {
    const r = roomLenToCore(SPAWN_HIT_RADIUS, state.width, state.height);
    let best: string | null = null;
    let bestDist = r;
    for (const spawn of state.elements.spawns) {
      if (takenSpawnIds.includes(spawn.id)) continue;
      const p = roomToCore(spawn, state.width, state.height);
      const d = Math.hypot(p.x - point.x, p.y - point.y);
      if (d < bestDist) {
        best = spawn.id;
        bestDist = d;
      }
    }
    return best;
  }

  function down(event: PointerEvent<HTMLCanvasElement>) {
    if (gesture.current || !sceneRef.current) return;
    let mode: 'draw' | 'rotate' | 'pan' = event.button === 1 || event.shiftKey ? 'pan' : 'rotate';
    if (event.button === 0 && !viewMode && !event.shiftKey) {
      const point = sceneRef.current.pick(event.clientX, event.clientY);
      if (!point) return;
      if (spawnRace) {
        const spawnId = hitSpawn(point);
        if (spawnId) latest.current.onClaimSpawn?.(spawnId);
        return;
      }
      if (!draftEnabled || !beginStroke(point)) return;
      extendStroke(point);
      mode = 'draw';
    }
    event.preventDefault();
    setFollowing(false);
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, mode, rotateDrag: 0 };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function move(event: PointerEvent<HTMLCanvasElement>) {
    const g = gesture.current;
    const town = sceneRef.current;
    if (!g || g.id !== event.pointerId || !town) return;
    const dx = event.clientX - g.x;
    const dy = event.clientY - g.y;
    if (g.mode === 'draw') {
      const p = town.pick(event.clientX, event.clientY);
      if (p) extendStroke(p);
    } else if (g.mode === 'rotate') {
      g.rotateDrag += dx;
      const steps=Math.trunc(g.rotateDrag/48);
      if (steps) {
        town.camera.alpha=Math.round(town.camera.alpha/(Math.PI/4))*(Math.PI/4)-steps*Math.PI/4;
        g.rotateDrag-=steps*48;
        setCameraAngle(town.camera.alpha);
      }
      if (dy) {
        const a = town.camera.alpha;
        const scale = town.camera.radius / event.currentTarget.clientHeight;
        const target = town.camera.target.clone();
        target.x += -Math.cos(a) * dy * scale;
        target.z += -Math.sin(a) * dy * scale;
        town.camera.setTarget(target, false, false, true);
      }
    } else {
      const a = town.camera.alpha;
      const scale = town.camera.radius / event.currentTarget.clientHeight;
      const target = town.camera.target.clone();
      target.x += (Math.sin(a) * dx - Math.cos(a) * dy) * scale;
      target.z += (-Math.cos(a) * dx - Math.sin(a) * dy) * scale;
      town.camera.setTarget(target, false, false, true);
    }
    g.x = event.clientX;
    g.y = event.clientY;
  }

  function up(event: PointerEvent<HTMLCanvasElement>) {
    if (!gesture.current || gesture.current.id !== event.pointerId) return;
    if (gesture.current.mode === 'draw') endStroke();
    gesture.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function clearDraft() {
    if (!mySpawn) return;
    const wasComplete = draftRef.current.complete;
    draftRef.current = emptyDraft(roomToCore(mySpawn, state.width, state.height));
    setHint('');
    refreshRoutes();
    bumpUi(true);
    if (wasComplete) latest.current.onRouteClear?.();
  }

  const catRosterKey = (cats ?? []).map((c) => c.playerId).join(',') || state.players.map((p) => p.id).join(',');
  const catStatusKey = (cats ?? []).map((c) => `${c.playerId}:${c.status}`).join(',');
  const overlayCats = useMemo(() => {
    const w = state.width;
    const h = state.height;
    const moving = state.phase === 'running';
    if (moving || (cats && cats.length)) {
      const ids = cats?.length
        ? cats.map((c) => c.playerId)
        : state.players.filter((p) => p.spawnId).map((p) => p.id);
      return ids.map((playerId, i) => {
        const player = state.players.find((pl) => pl.id === playerId);
        const pose = prevCat.current.get(playerId);
        const spawn = state.elements.spawns.find((s) => s.id === player?.spawnId);
        const fallback = spawn ? roomToCore(spawn, w, h) : { x: 0, y: 0 };
        const live = cats?.find((c) => c.playerId === playerId);
        return {
          key: playerId,
          playerId,
          x: pose?.x ?? fallback.x,
          y: pose?.y ?? fallback.y,
          angle: pose?.angle ?? 0,
          moving,
          mark: i + 1,
          color: player?.color,
          heroId: player?.heroId,
          nickname: player?.nickname,
          isSelf: playerId === (me?.id ?? followPlayerId),
          fish: live?.fish,
          speedBoostPercent: live?.speedBoostPercent,
          status: live?.status ?? pose?.status ?? 'moving',
        };
      });
    }
    return state.players.flatMap((player, i) => {
      const spawn = state.elements.spawns.find((s) => s.id === player.spawnId);
      if (!spawn) return [];
      const source =
        me?.id === player.id && draftRef.current.path[0]
          ? draftRef.current.path[0]
          : roomToCore(spawn, w, h);
      return [
        {
          key: player.id,
          playerId: player.id,
          x: source.x,
          y: source.y,
          angle: 0,
          moving: false,
          mark: i + 1,
          color: player.color,
          heroId: player.heroId,
          nickname: player.nickname,
          isSelf: player.id === (me?.id ?? followPlayerId),
          status: 'moving' as const,
        },
      ];
    });
  }, [catRosterKey, catStatusKey, state.phase, state.players, state.elements.spawns, state.width, state.height, me?.id, followPlayerId]);

  const maxLen = state.config.initialFish * state.config.pxPerFish;
  const routePx = pathLength(toRoomPath(draftRef.current.path, draftRef.current.complete));
  const fishInfo = startingFishAfterRoute({
    initialFish: state.config.initialFish,
    routeLengthPx: routePx,
    pxPerFish: state.config.pxPerFish,
  });
  const budgetPct = Math.min(100, Math.round((fishInfo.used / Math.max(1, state.config.initialFish)) * 100));
  const cursor = viewMode ? 'grab' : draftEnabled ? 'crosshair' : 'default';

  return (
    <div className={styles.stage} data-map-engine="babylonjs">
      {draftEnabled && compactDraftBar && (
        <div className={styles.draftBar} data-budget-tick={tick}>
          <div className={styles.budgetHead}>
            <span className={styles.budgetTitle}>🐟 鱼干预算</span>
            <span className={styles.budgetNums}>
              已用 {fishInfo.used} / 剩余 {fishInfo.remaining}
            </span>
          </div>
          <div className={styles.budgetTrack} aria-hidden>
            <div className={styles.budgetFill} style={{ width: `${budgetPct}%` }} />
          </div>
          <p className={styles.budgetHint}>
            路线 {Math.round(routePx)} / {Math.round(maxLen)} px
            {draftRef.current.complete ? ' · 已到终点' : ' · 从末端按住拖到中央终点'}
          </p>
        </div>
      )}
      <div className={`${styles.viewport} map-viewport`}>
        <canvas
          ref={canvasRef}
          className={`${styles.canvas} map-viewport-canvas`}
          aria-label="猫猫镇 3D 地图"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onLostPointerCapture={up}
          onContextMenu={(e) => e.preventDefault()}
          style={{ cursor }}
        />
        <svg ref={overlayRef} className={styles.overlay} aria-label="猫咪角色">
          {[...overlayCats].sort((a, b) => Number(a.isSelf) - Number(b.isSelf) || a.y - b.y).map(({ key, playerId, ...cat }) => (
            <CatMarker key={key} playerId={playerId} cameraAngle={cameraAngle} posesRef={prevCat} crowded={overlayCats.length > 15} animated={animated} {...cat} />
          ))}
        </svg>
        <div className={styles.tools}>
          <button
            type="button"
            aria-pressed={animated}
            onClick={() =>
              setAnimated((value) => {
                localStorage.setItem('cat-core-map-idle', value ? 'off' : 'on');
                return !value;
              })
            }
          >
            {animated ? '暂停环境动画' : '开启环境动画'}
          </button>
          <button type="button" aria-pressed={viewMode} onClick={() => setViewMode((v) => !v)}>
            {viewMode ? '返回画线' : '移动视角'}
          </button>
          <button type="button" onClick={() => {sceneRef.current?.reset();setCameraAngle(-Math.PI/2);}}>
            复位视角
          </button>
          <button type="button" aria-label="放大地图" onClick={() => sceneRef.current?.zoom(0.8)}>
            ＋
          </button>
          <button type="button" aria-label="缩小地图" onClick={() => sceneRef.current?.zoom(1.25)}>
            −
          </button>
          {draftEnabled && (
            <button type="button" onClick={clearDraft} disabled={draftRef.current.path.length <= 1}>
              重画
            </button>
          )}
        </div>
        <div className={styles.help}>
          <span className={styles.wide}>左键画线 · Q/E 或右键拖动旋转 45° · 中键 / Shift 拖动平移 · 滚轮缩放</span>
          <span className={styles.narrow}>{viewMode ? '单指拖动旋转 · ＋ / − 缩放' : '单指画线 · 点击「移动视角」旋转'}</span>
        </div>
        {followEnabled && (
          <div className={styles.followPill}>
            {following ? '视角跟随中 · 拖动可解锁' : '视角已解锁 · 按空格重新跟随'}
          </div>
        )}
        {hint && (
          <div className={styles.error} role="status">
            {hint === 'FISH_SHORT' ? (
              <>
                <FishIcon size={15} /> 不够，路线太长了
              </>
            ) : (
              hint
            )}
          </div>
        )}
      </div>
      {bootError && (
        <div role="alert" className={styles.bootError}>
          {bootError}
        </div>
      )}
    </div>
  );
});

