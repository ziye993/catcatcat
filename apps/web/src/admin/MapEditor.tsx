import { useEffect, useMemo, useRef, useState, type ButtonHTMLAttributes, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { useNavigate } from 'react-router-dom';
import {
  DEFAULT_MAP_CONFIG,
  resolveAtlasDisplayArt,
  type GameMap,
  type MapConfig,
  type MapElements,
  type UpsertMapRequest,
} from '@catcatcat/shared';
import { fetchAtlasEntries } from '../api';
import {
  defaultRiverKnots,
  hitRiverControls,
  insertOnLongest,
  insertOnRiver,
  moveAnchor,
  moveHandle,
  polylineToSmoothKnots,
  removeKnot,
  riverDistance,
  simplifyPolyline,
  translateKnots,
} from '../core/bezier';
import { clientToSvgPoint, distance, simplifyPath } from '../core/geometry';
import { coastPath, defaultCoast } from '../core/coastSettings';
import { applyCoastToIsland, DEFAULT_ISLAND_SHAPE, ISLAND_SHAPE, MAP_HEIGHT, MAP_WIDTH, TERRAIN_BOUNDS } from '../core/mapData';
import { RiverBezierEditor } from '../core/RiverBezierEditor';
import { TerrainEditor } from './TerrainEditor';
import { TerrainPaint } from '../core/TerrainPaint';
import { knotsOf, resolveIslands, terrainPaintBounds } from '../core/terrain';
import {
  InlinePieceContour,
  defaultPieceContour,
  insertPieceContourKnot,
  isContourPiece,
} from '../core/InlinePieceContour';
import { RiverDraftStroke, RiverStroke, TownMapBase, TownSpritesLayer, PlacedSpriteArt } from '../core/TownMapArt';
import { PIECE_VIEWBOX, RiverEditorArt, RoadArt, TownPieceGraphic, isTownPiece } from '../core/townPieces';
import {
  PALETTE_GROUPS,
  SPRITE_NAMES,
  blankTownLayout,
  cloneLayout,
  defaultTownLayout,
  insertPlacedSprite,
  layoutFinish,
  layoutHasBakedTownArt,
  layoutSpawns,
  newUid,
  parseTownLayout,
  type PaletteItem,
  type TownLayout,
} from '../core/townLayout';
import {
  nativeSize,
  pointInSprite,
  rotateHandlePos,
  ROTATE_8,
  snapRotate8,
  spriteBox,
  spriteCenter,
} from '../core/townSprites';
import { createTownScene, type TownScene } from '../core/townScene';
import { quadMatrix3d } from '../core/homography';
import './arrange.css';

type Tool = 'select' | 'stamp' | 'river' | 'road' | 'pan';
const ADMIN_ICON = 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/admin';
const PALETTE_GROUP_UI: Record<string, string> = {
  起止点: '📍 起点 / 终点',
  地基元素: '🧱 基础地基',
  线路: '🛤️ 道路与河道',
  建筑: '🏡 图鉴建筑',
};
const ROTATE_COMPASS = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'] as const;
type CanvasTab = 'place' | 'coast';
type Selection = { kind: 'sprite' | 'river'; uid: string } | null;
type Drag =
  | {
      mode: 'move';
      kind: 'sprite' | 'river';
      uid: string;
      ox: number;
      oy: number;
      start: TownLayout;
    }
  | {
      mode: 'rotate';
      uid: string;
      cx: number;
      cy: number;
      startAngle: number;
      startRotate: number;
      start: TownLayout;
    }
  | {
      mode: 'river-anchor';
      uid: string;
      index: number;
      start: TownLayout;
    }
  | {
      mode: 'river-handle';
      uid: string;
      index: number;
      which: 'in' | 'out';
      keepSmooth: boolean;
      start: TownLayout;
    };

const ROTATE_HANDLE_R = 44;

function cn(...parts: Array<string | false | undefined | null>) {
  return parts.filter(Boolean).join(' ');
}

function Chip({
  active,
  strong,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean; strong?: boolean }) {
  return (
    <button
      type="button"
      className={cn('arrange-chip', strong && 'arrange-chip-strong', active && 'arrange-chip-active', className)}
      {...props}
    />
  );
}

function AdminIcon({ name }: { name: string }) {
  return <img src={`${ADMIN_ICON}/${name}`} alt="" />;
}

function PanelCard({
  title,
  open,
  onToggle,
  children,
}: {
  title: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className="arrange-card">
      <button type="button" className={cn('arrange-card-head', !open && 'arrange-card-collapsed')} onClick={onToggle}>
        <span>{title}</span>
        <AdminIcon name="icon-chevron-down.svg" />
      </button>
      {open ? <div className="arrange-card-body">{children}</div> : null}
    </div>
  );
}

function PropRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="arrange-prop-row">
      <span className="arrange-prop-label">{label}</span>
      <span>{value}</span>
    </div>
  );
}

function StampThumb({ item }: { item: PaletteItem }) {
  if (item.kind === 'river') {
    return (
      <svg viewBox="-90 -50 180 100">
        <RiverEditorArt />
      </svg>
    );
  }
  if (item.kind === 'road') {
    return (
      <svg viewBox="-90 -40 180 80">
        <RoadArt />
      </svg>
    );
  }
  if (item.kind === 'piece') {
    return (
      <svg viewBox={PIECE_VIEWBOX[item.id] ?? '-100 -100 200 200'}>
        <TownPieceGraphic id={item.id} uid={`pal-${item.id}`} />
      </svg>
    );
  }
  return <img src={item.src || `https://ziye993.cn:40014/static/share/CatCatCat/media/atlas/${item.id}.png`} alt="" />;
}

function loadEditorLayout(initial?: GameMap | null): TownLayout {
  const parsed = initial ? parseTownLayout(initial.elements.layout) : null;
  const layout = parsed ?? (initial ? defaultTownLayout() : blankTownLayout());
  if (layout.coast) applyCoastToIsland(layout.coast);
  return {
    ...layout,
    islands: resolveIslands(layout),
    sprites: layout.sprites.map((sprite) => ({ ...sprite, rotate: snapRotate8(sprite.rotate ?? 0) })),
  };
}

function elementsFromLayout(layout: TownLayout, prev?: MapElements): MapElements {
  const starts = layoutSpawns(layout);
  const finish = layoutFinish(layout);
  return {
    spawns: starts.map((spawn) => ({ id: spawn.id, x: spawn.x, y: spawn.y })),
    supplies: prev?.supplies ?? [],
    finish: { x: finish.x, y: finish.y },
    decors: prev?.decors ?? [],
    layout: {
      sprites: layout.sprites.map((sprite) => ({
        ...sprite,
        rotate: snapRotate8(sprite.rotate ?? 0),
      })),
      rivers: layout.rivers,
      coast: layout.coast,
      islands: layout.islands,
    },
  };
}

type Props = {
  initial?: GameMap | null;
  onSave: (body: UpsertMapRequest) => Promise<void>;
  onCancel: () => void;
};

export function MapEditor({ initial, onSave, onCancel }: Props) {
  const navigate = useNavigate();
  const [layout, setLayout] = useState<TownLayout>(() => loadEditorLayout(initial));
  const [name, setName] = useState(initial?.name ?? '新地图');
  const [maxPlayers, setMaxPlayers] = useState(initial?.maxPlayers ?? 4);
  const [config, setConfig] = useState<MapConfig>({
    ...DEFAULT_MAP_CONFIG,
    ...(initial?.config ?? {}),
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const svgRef = useRef<SVGSVGElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneOverlayRef = useRef<SVGSVGElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<TownScene | null>(null);
  const viewDragRef = useRef<{ id: number; x: number; y: number; mode: 'rotate' | 'pan' } | null>(null);
  const undoRef = useRef<TownLayout[]>([]);
  const redoRef = useRef<TownLayout[]>([]);
  const spaceHeldRef = useRef(false);
  const dragRef = useRef<Drag | null>(null);
  const drawingRef = useRef(false);
  const [tool, setTool] = useState<Tool>('select');
  const [stamp, setStamp] = useState<PaletteItem | null>(null);
  const [selected, setSelected] = useState<Selection>(null);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const [draftRiver, setDraftRiver] = useState<{ x: number; y: number }[]>([]);
  const [selectedKnot, setSelectedKnot] = useState<number | null>(null);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [openPanels, setOpenPanels] = useState({ map: true, selected: true, sea: true });
  const [canvasTab, setCanvasTab] = useState<CanvasTab>('place');
  const canvasTabRef = useRef(canvasTab);
  canvasTabRef.current = canvasTab;
  const [editingPiece, setEditingPiece] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedContourKnot, setSelectedContourKnot] = useState(0);
  const [sceneError, setSceneError] = useState('');
  const [atlasBuildings, setAtlasBuildings] = useState<PaletteItem[]>([]);

  useEffect(() => {
    fetchAtlasEntries('building')
      .then((res) => {
        const byId = new Map<string, (typeof res.entries)[number]>();
        for (const entry of res.entries) {
          byId.set(entry.code, entry);
          byId.set(entry.code.replace(/_/g, '-'), entry);
        }
        setAtlasBuildings(
          res.entries.map((e) => {
            const id = e.code.replace(/_/g, '-');
            const native = nativeSize(id);
            return {
              id,
              name: e.name,
              width: native ? Math.min(220, native.w) : 140,
              kind: 'sprite' as const,
              ...(e.coverUrl ? { src: e.coverUrl } : {}),
            };
          }),
        );
        setLayout((current) => ({
          ...current,
          sprites: current.sprites.map((sprite) => {
            const entry = byId.get(sprite.id) ?? byId.get(sprite.id.replace(/-/g, '_'));
            if (!entry) return sprite;
            const art = resolveAtlasDisplayArt(entry, sprite.rotate ?? 180);
            return art.src ? { ...sprite, src: art.src, assetAnimated: art.animated } : sprite;
          }),
        }));
      })
      .catch(() => setAtlasBuildings([]));
  }, []);

  function toPoint(event: { clientX: number; clientY: number }) {
    const town = sceneRef.current;
    if (town) return town.pick(event.clientX, event.clientY);
    const svg = svgRef.current;
    if (!svg) return null;
    return clientToSvgPoint(event.clientX, event.clientY, svg);
  }

  // The projected SVG only covers the original map rectangle. Route input through
  // the whole stage so enlarged islands and buildings outside it stay editable.
  function isCanvasTarget(target: EventTarget) {
    return target instanceof Node && (
      target === wrapRef.current || target === canvasRef.current || svgRef.current?.contains(target)
    );
  }

  function startViewDrag(event: PointerEvent) {
    const town = sceneRef.current;
    if (!town || canvasTab !== 'place' || viewDragRef.current) return false;
    const pan = event.button === 1 || event.shiftKey || tool === 'pan' || spaceHeldRef.current;
    const mode = pan ? 'pan' : 'rotate';
    viewDragRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY, mode };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
    return true;
  }

  function moveViewDrag(event: PointerEvent) {
    const drag = viewDragRef.current;
    const town = sceneRef.current;
    if (!drag || drag.id !== event.pointerId || !town) return false;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    const height = wrapRef.current?.clientHeight || 1;
    if (drag.mode === 'rotate') {
      town.camera.alpha -= dx * 0.006;
      const minBeta = town.camera.lowerBetaLimit ?? 0.01;
      const maxBeta = town.camera.upperBetaLimit ?? Math.PI - 0.01;
      town.camera.beta = Math.min(maxBeta, Math.max(minBeta, town.camera.beta + dy * 0.006));
    } else {
      const alpha = town.camera.alpha;
      const scale = town.camera.radius / height;
      const target = town.camera.target.clone();
      target.x += (Math.sin(alpha) * dx - Math.cos(alpha) * dy) * scale;
      target.z += (-Math.cos(alpha) * dx - Math.sin(alpha) * dy) * scale;
      town.camera.setTarget(target, false, false, true);
    }
    drag.x = event.clientX;
    drag.y = event.clientY;
    return true;
  }

  function endViewDrag(event: PointerEvent) {
    if (!viewDragRef.current || viewDragRef.current.id !== event.pointerId) return false;
    viewDragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    return true;
  }

  function pushUndo(snapshot: TownLayout) {
    undoRef.current = [...undoRef.current.slice(-29), cloneLayout(snapshot)];
    redoRef.current = [];
    setCanUndo(true);
    setCanRedo(false);
  }

  function undo() {
    const prev = undoRef.current.pop();
    if (!prev) return;
    redoRef.current = [...redoRef.current, cloneLayout(layout)];
    setCanUndo(undoRef.current.length > 0);
    setCanRedo(true);
    setLayout(prev);
    setSelected(null);
    setSelectedKnot(null);
  }

  function redo() {
    const next = redoRef.current.pop();
    if (!next) return;
    undoRef.current = [...undoRef.current, cloneLayout(layout)];
    setCanUndo(true);
    setCanRedo(redoRef.current.length > 0);
    setLayout(next);
    setSelected(null);
    setSelectedKnot(null);
  }

  function hitTest(point: { x: number; y: number }): Selection {
    for (let i = layout.sprites.length - 1; i >= 0; i -= 1) {
      const sprite = layout.sprites[i];
      if (pointInSprite(point, sprite)) {
        return { kind: 'sprite', uid: sprite.uid };
      }
    }
    for (let i = layout.rivers.length - 1; i >= 0; i -= 1) {
      const river = layout.rivers[i];
      if (riverDistance(point, river.knots) <= river.width * (river.style === 'road' ? 0.5 : 1.15) + 10) {
        return { kind: 'river', uid: river.uid };
      }
    }
    return null;
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button === 1 || event.button === 2 || tool === 'pan' || spaceHeldRef.current) {
      startViewDrag(event);
      return;
    }
    if (event.button !== 0) return;
    const point = toPoint(event);
    if (!point) return;

    if (tool === 'stamp' && stamp) {
      pushUndo(layout);
      if (stamp.kind === 'river' || stamp.kind === 'road') {
        const river = {
          uid: newUid(),
          width: stamp.kind === 'road' ? 18 : 28,
          style: stamp.kind,
          knots: defaultRiverKnots(point, stamp.width),
        };
        setLayout({ ...layout, rivers: [...layout.rivers, river] });
        setSelected({ kind: 'river', uid: river.uid });
        setSelectedKnot(null);
        setTool('select');
        setStamp(null);
        return;
      }
      const native = nativeSize(stamp.id);
      const height = native ? (stamp.width * native.h) / native.w : stamp.width;
      const placed = {
        uid: newUid(),
        id: stamp.id,
        x: point.x - stamp.width / 2,
        y: point.y - height * 0.62,
        width: stamp.width,
        rotate: 0,
        ...(stamp.src ? { src: stamp.src } : {}),
      };
      setLayout(insertPlacedSprite(layout, placed, stamp.kind === 'piece'));
      setSelected({ kind: 'sprite', uid: placed.uid });
      setSelectedKnot(null);
      return;
    }

    if (tool === 'river' || tool === 'road') {
      drawingRef.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      setDraftRiver([point]);
      setSelected(null);
      setSelectedKnot(null);
      return;
    }

    const selectedRiverNow =
      selected?.kind === 'river' ? layout.rivers.find((item) => item.uid === selected.uid) : null;
    if (tool === 'select' && selectedRiverNow && event.detail >= 2) {
      return;
    }
    if (tool === 'select' && selectedRiverNow && event.altKey) {
      const inserted = insertOnRiver(selectedRiverNow.knots, point);
      if (inserted && inserted.dist <= selectedRiverNow.width / 2 + 24) {
        pushUndo(layout);
        patchRiver(selectedRiverNow.uid, inserted.knots);
        setSelectedKnot(inserted.index);
        return;
      }
    }
    if (tool === 'select' && selectedRiverNow) {
      const control = hitRiverControls(selectedRiverNow.knots, point, {
        width: selectedRiverNow.width,
        includePath: false,
      });
      if (control?.kind === 'handle') {
        drawingRef.current = false;
        setSelectedKnot(control.index);
        dragRef.current = {
          mode: 'river-handle',
          uid: selectedRiverNow.uid,
          index: control.index,
          which: control.which,
          keepSmooth: selectedRiverNow.knots[control.index].smooth && !event.altKey,
          start: cloneLayout(layout),
        };
        event.currentTarget.setPointerCapture(event.pointerId);
        return;
      }
      if (control?.kind === 'anchor') {
        drawingRef.current = false;
        setSelectedKnot(control.index);
        dragRef.current = {
          mode: 'river-anchor',
          uid: selectedRiverNow.uid,
          index: control.index,
          start: cloneLayout(layout),
        };
        event.currentTarget.setPointerCapture(event.pointerId);
        return;
      }
    }

    const selectedSpriteNow =
      selected?.kind === 'sprite' ? layout.sprites.find((item) => item.uid === selected.uid) : null;
    if (tool === 'select' && selectedSpriteNow) {
      const handle = rotateHandlePos(selectedSpriteNow);
      if (distance(point, handle) <= ROTATE_HANDLE_R) {
        const center = spriteCenter(selectedSpriteNow);
        drawingRef.current = false;
        dragRef.current = {
          mode: 'rotate',
          uid: selectedSpriteNow.uid,
          cx: center.x,
          cy: center.y,
          startAngle: angleAt(point, center),
          startRotate: selectedSpriteNow.rotate ?? 0,
          start: cloneLayout(layout),
        };
        event.currentTarget.setPointerCapture(event.pointerId);
        return;
      }
    }

    const hit = hitTest(point);
    const picked = sceneRef.current?.pickSprite(event.clientX, event.clientY);
    const next =
      picked && layout.sprites.some((sprite) => sprite.uid === picked)
        ? ({ kind: 'sprite', uid: picked } as Selection)
        : hit;
    setSelected(next);
    if (next?.kind !== 'river') setSelectedKnot(null);
    if (!next) return;
    drawingRef.current = false;
    dragRef.current = {
      mode: 'move',
      kind: next.kind,
      uid: next.uid,
      ox: point.x,
      oy: point.y,
      start: cloneLayout(layout),
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function angleAt(point: { x: number; y: number }, center: { x: number; y: number }) {
    return (Math.atan2(point.y - center.y, point.x - center.x) * 180) / Math.PI;
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (moveViewDrag(event)) return;
    const point = toPoint(event);
    if (point) setCursor(point);

    if ((tool === 'river' || tool === 'road') && drawingRef.current && point) {
      setDraftRiver((prev) => {
        const last = prev[prev.length - 1];
        if (last && distance(last, point) < 5) return prev;
        return [...prev, point];
      });
      return;
    }

    const drag = dragRef.current;
    if (!drag || !point) return;
    if (drag.mode === 'rotate') {
      if (distance(point, { x: drag.cx, y: drag.cy }) < 16) return;
      const next = snapRotate8(drag.startRotate + (angleAt(point, { x: drag.cx, y: drag.cy }) - drag.startAngle));
      setLayout({
        ...drag.start,
        sprites: drag.start.sprites.map((sprite) =>
          sprite.uid === drag.uid ? { ...sprite, rotate: next } : sprite,
        ),
      });
      return;
    }
    if (drag.mode === 'river-anchor') {
      const river = drag.start.rivers.find((item) => item.uid === drag.uid);
      if (!river) return;
      setLayout({
        ...drag.start,
        rivers: drag.start.rivers.map((item) =>
          item.uid === drag.uid ? { ...item, knots: moveAnchor(river.knots, drag.index, point) } : item,
        ),
      });
      return;
    }
    if (drag.mode === 'river-handle') {
      const river = drag.start.rivers.find((item) => item.uid === drag.uid);
      if (!river) return;
      setLayout({
        ...drag.start,
        rivers: drag.start.rivers.map((item) =>
          item.uid === drag.uid
            ? {
                ...item,
                knots: moveHandle(river.knots, drag.index, drag.which, point, drag.keepSmooth),
              }
            : item,
        ),
      });
      return;
    }
    const dx = point.x - drag.ox;
    const dy = point.y - drag.oy;
    if (drag.kind === 'sprite') {
      setLayout({
        ...drag.start,
        sprites: drag.start.sprites.map((sprite) =>
          sprite.uid === drag.uid ? { ...sprite, x: sprite.x + dx, y: sprite.y + dy } : sprite,
        ),
      });
    } else {
      setLayout({
        ...drag.start,
        rivers: drag.start.rivers.map((river) =>
          river.uid === drag.uid ? { ...river, knots: translateKnots(river.knots, dx, dy) } : river,
        ),
      });
    }
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    if (endViewDrag(event)) return;
    if ((tool === 'river' || tool === 'road') && drawingRef.current) {
      drawingRef.current = false;
      const points = simplifyPath(draftRiver, 4);
      setDraftRiver([]);
      if (points.length >= 2) {
        pushUndo(layout);
        const river = {
          uid: newUid(),
          width: tool === 'road' ? 18 : 28,
          style: tool === 'road' ? 'road' : 'river',
          knots: polylineToSmoothKnots(simplifyPolyline(points, 22)),
        } as const;
        setLayout({ ...layout, rivers: [...layout.rivers, river] });
        setSelected({ kind: 'river', uid: river.uid });
      }
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {
        /* already released */
      }
      return;
    }

    if (dragRef.current) {
      pushUndo(dragRef.current.start);
      dragRef.current = null;
    }
    drawingRef.current = false;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      /* already released */
    }
  }

  function handleWheel(event: { preventDefault: () => void; altKey: boolean; shiftKey: boolean; deltaY: number }) {
    event.preventDefault();
    if (event.altKey && selected) {
      if (selected.kind === 'river') {
        const river = layout.rivers.find((item) => item.uid === selected.uid);
        if (!river) return;
        const nextWidth = Math.max(12, Math.min(72, river.width + (event.deltaY < 0 ? 2 : -2)));
        setLayout({
          ...layout,
          rivers: layout.rivers.map((item) => (item.uid === selected.uid ? { ...item, width: nextWidth } : item)),
        });
        return;
      }
      const sprite = layout.sprites.find((item) => item.uid === selected.uid);
      if (!sprite) return;
      if (event.shiftKey) {
        const next = snapRotate8((sprite.rotate ?? 0) + (event.deltaY < 0 ? -45 : 45));
        setLayout({
          ...layout,
          sprites: layout.sprites.map((item) =>
            item.uid === selected.uid ? { ...item, rotate: next } : item,
          ),
        });
        return;
      }
      const factor = event.deltaY < 0 ? 1.08 : 0.92;
      const nextWidth = Math.max(8, Math.min(10000, sprite.width * factor));
      pushUndo(layout);
      setLayout({
        ...layout,
        sprites: layout.sprites.map((item) =>
          item.uid === selected.uid ? { ...item, width: nextWidth } : item,
        ),
      });
      return;
    }
    sceneRef.current?.zoom(Math.exp(event.deltaY * 0.001));
  }

  function patchRiver(uid: string, knots: TownLayout['rivers'][number]['knots']) {
    setLayout({
      ...layout,
      rivers: layout.rivers.map((river) => (river.uid === uid ? { ...river, knots } : river)),
    });
  }

  function currentRiver() {
    return selected?.kind === 'river' ? layout.rivers.find((item) => item.uid === selected.uid) ?? null : null;
  }

  function handleDoubleClick(event: MouseEvent<HTMLDivElement>) {
    if (tool !== 'select') return;
    const point = toPoint(event);
    const river = currentRiver();
    if (!point || !river) return;
    const inserted = insertOnRiver(river.knots, point);
    if (!inserted || inserted.dist > river.width / 2 + 28) return;
    event.preventDefault();
    pushUndo(layout);
    patchRiver(river.uid, inserted.knots);
    setSelectedKnot(inserted.index);
  }

  function addRiverPoint() {
    const river = currentRiver();
    if (!river) return;
    const inserted = insertOnLongest(river.knots);
    if (!inserted) return;
    pushUndo(layout);
    patchRiver(river.uid, inserted.knots);
    setSelectedKnot(inserted.index);
  }

  function rotateSelected(delta: number) {
    if (!selected || selected.kind !== 'sprite') return;
    const sprite = layout.sprites.find((item) => item.uid === selected.uid);
    if (!sprite) return;
    pushUndo(layout);
    setLayout({
      ...layout,
      sprites: layout.sprites.map((item) =>
        item.uid === selected.uid ? { ...item, rotate: snapRotate8((item.rotate ?? 0) + delta) } : item,
      ),
    });
  }

  function setSpriteRotate(rotate: number) {
    if (!selected || selected.kind !== 'sprite') return;
    pushUndo(layout);
    setLayout({
      ...layout,
      sprites: layout.sprites.map((item) =>
        item.uid === selected.uid ? { ...item, rotate: snapRotate8(rotate) } : item,
      ),
    });
  }

  function setSpriteWidth(width: number) {
    if (!selected || selected.kind !== 'sprite') return;
    if(!Number.isFinite(width))return;
    const nextWidth = Math.max(8, Math.min(10000, width));
    pushUndo(layout);
    setLayout({
      ...layout,
      sprites: layout.sprites.map((item) =>
        item.uid === selected.uid ? { ...item, width: nextWidth } : item,
      ),
    });
  }

  function removeSelected() {
    if (!selected) return;
    const river = currentRiver();
    if (selected.kind === 'river' && selectedKnot !== null && river && river.knots.length > 2) {
      pushUndo(layout);
      patchRiver(selected.uid, removeKnot(river.knots, selectedKnot));
      setSelectedKnot(Math.max(0, selectedKnot - 1));
      return;
    }
    pushUndo(layout);
    if (selected.kind === 'sprite') {
      setLayout({ ...layout, sprites: layout.sprites.filter((item) => item.uid !== selected.uid) });
    } else {
      setLayout({ ...layout, rivers: layout.rivers.filter((item) => item.uid !== selected.uid) });
    }
    setSelected(null);
    setSelectedKnot(null);
  }

  function nudgeLayer(dir: 1 | -1) {
    if (!selected || selected.kind !== 'sprite') return;
    const index = layout.sprites.findIndex((item) => item.uid === selected.uid);
    const next = index + dir;
    if (index < 0 || next < 0 || next >= layout.sprites.length) return;
    pushUndo(layout);
    const sprites = layout.sprites.slice();
    const [item] = sprites.splice(index, 1);
    sprites.splice(next, 0, item);
    setLayout({ ...layout, sprites });
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (canvasTab === 'coast' || editingPiece) return;
      if (event.key === 'Escape') {
        setTool('select');
        setStamp(null);
        setSelected(null);
        setSelectedKnot(null);
        return;
      }
      if ((event.key === 'q' || event.key === 'Q' || event.key === 'e' || event.key === 'E') && selected?.kind === 'sprite') {
        if (event.repeat || event.target instanceof HTMLInputElement) return;
        event.preventDefault();
        rotateSelected(event.key.toLowerCase() === 'q' ? -45 : 45);
        return;
      }
      if ((event.key === 'Delete' || event.key === 'Backspace') && selected) {
        event.preventDefault();
        removeSelected();
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if ((event.key === 'y' || event.key === 'Y') && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        redo();
        return;
      }
      if (event.code === 'Space' && !(event.target instanceof HTMLInputElement) && !(event.target instanceof HTMLTextAreaElement)) {
        spaceHeldRef.current = true;
        event.preventDefault();
      }
    }
    function onKeyUp(event: KeyboardEvent) {
      if (event.code === 'Space') spaceHeldRef.current = false;
    }
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
    };
  });

  useEffect(() => {
    setSelectedContourKnot(0);
  }, [selected?.uid]);

  const worldPaint = useMemo(() => {
    const bounds = terrainPaintBounds(resolveIslands(layout));
    const width = bounds.right - bounds.x;
    const height = bounds.bottom - bounds.y;
    return renderToStaticMarkup(
      <svg xmlns="http://www.w3.org/2000/svg" width={width} height={height} viewBox={`${bounds.x} ${bounds.y} ${width} ${height}`}>
        {layout.islands ? <TerrainPaint islands={layout.islands}><TownSpritesLayer sprites={layout.sprites} pieces="only" /></TerrainPaint>
          : <><TownMapBase surfaceOnly decorate={layoutHasBakedTownArt(layout)} /><TownSpritesLayer sprites={layout.sprites} pieces="only" /></>}
        {layout.rivers.map((river) => (
          <RiverStroke key={river.uid} river={river} />
        ))}
      </svg>,
    );
  }, [layout]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const overlay = sceneOverlayRef.current;
    if (!canvas || !overlay) return;
    let town: TownScene;
    try {
      town = createTownScene(canvas, overlay, { freeOrbit: true, showMarkers: true });
    } catch {
      queueMicrotask(() => setSceneError('无法启动 3D 场景，请启用浏览器硬件加速后刷新。'));
      return;
    }
    sceneRef.current = town;
    const bounds = TERRAIN_BOUNDS;
    const width = bounds.right - bounds.x;
    const height = bounds.bottom - bounds.y;
    town.setOnFrame(() => {
      const svg = svgRef.current;
      if (!svg) return;
      if (canvasTabRef.current !== 'place') {
        svg.style.visibility = 'hidden';
        return;
      }
      const topLeft = town.project(bounds.x, bounds.y);
      const topRight = town.project(bounds.right, bounds.y);
      const bottomRight = town.project(bounds.right, bounds.bottom);
      const bottomLeft = town.project(bounds.x, bounds.bottom);
      if ([topLeft, topRight, bottomRight, bottomLeft].some((point) => point.z < 0 || point.z > 1)) {
        svg.style.visibility = 'hidden';
        return;
      }
      const srcW = svg.clientWidth || width;
      const srcH = svg.clientHeight || height;
      if (srcW < 2 || srcH < 2) {
        svg.style.visibility = 'hidden';
        return;
      }
      const matrix = quadMatrix3d(
        [
          { x: 0, y: 0 },
          { x: srcW, y: 0 },
          { x: srcW, y: srcH },
          { x: 0, y: srcH },
        ],
        [
          { x: topLeft.x, y: topLeft.y },
          { x: topRight.x, y: topRight.y },
          { x: bottomRight.x, y: bottomRight.y },
          { x: bottomLeft.x, y: bottomLeft.y },
        ],
      );
      if (!matrix) {
        svg.style.visibility = 'hidden';
        return;
      }
      svg.style.visibility = 'visible';
      svg.style.transform = matrix;
    });
    town.setLayout(layout);
    town.paint(worldPaint);
    return () => {
      town.setOnFrame(null);
      town.dispose();
      sceneRef.current = null;
    };
    // Scene stays mounted; layout/paint sync in the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    sceneRef.current?.setLayout(layout);
  }, [layout]);

  useEffect(() => {
    sceneRef.current?.paint(worldPaint);
  }, [worldPaint]);

  useEffect(() => {
    if (canvasTab !== 'place') return;
    sceneRef.current?.resize();
  }, [canvasTab]);

  const wheelRef = useRef(handleWheel);
  wheelRef.current = handleWheel;
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const onWheel = (event: globalThis.WheelEvent) => {
      if (canvasTab !== 'place') return;
      wheelRef.current(event);
    };
    wrap.addEventListener('wheel', onWheel, { passive: false });
    return () => wrap.removeEventListener('wheel', onWheel);
  }, [canvasTab]);

  const selectedSprite =
    selected?.kind === 'sprite' ? layout.sprites.find((item) => item.uid === selected.uid) : null;
  const selectedBox = selectedSprite ? spriteBox(selectedSprite) : null;
  const selectedCenter = selectedSprite ? spriteCenter(selectedSprite) : null;
  const selectedHandle = selectedSprite ? rotateHandlePos(selectedSprite) : null;
  const selectedRiver =
    selected?.kind === 'river' ? layout.rivers.find((item) => item.uid === selected.uid) : null;
  const ghost =
    tool === 'stamp' && stamp && stamp.kind !== 'river' && stamp.kind !== 'road' && cursor
      ? spriteBox({
          id: stamp.id,
          x: cursor.x - stamp.width / 2,
          y:
            cursor.y -
            ((nativeSize(stamp.id)?.h ?? 1) / (nativeSize(stamp.id)?.w ?? 1)) * stamp.width * 0.62,
          width: stamp.width,
          ...(stamp.src ? { src: stamp.src } : {}),
        })
      : null;
  const riverGhost =
    tool === 'stamp' && (stamp?.kind === 'river' || stamp?.kind === 'road') && cursor
      ? {
          uid: 'ghost',
          width: stamp.kind === 'road' ? 18 : 28,
          style: stamp.kind,
          knots: defaultRiverKnots(cursor, stamp.width),
        }
      : null;
  const paletteGroups = useMemo(() => {
    const base = [
      ...PALETTE_GROUPS.filter(group => group.group !== '地基元素'),
      ...(atlasBuildings.length
        ? [{ group: '建筑', items: atlasBuildings }]
        : []),
    ];
    const needle = query.trim().toLowerCase();
    if (!needle) return base;
    return base
      .map((group) => ({
        ...group,
        items: group.items.filter(
          (item) => item.name.toLowerCase().includes(needle) || item.id.toLowerCase().includes(needle),
        ),
      }))
      .filter((group) => group.items.length > 0);
  }, [query, atlasBuildings]);
  const selectedName = selectedSprite
    ? (SPRITE_NAMES[selectedSprite.id] ?? selectedSprite.id)
    : selectedRiver
      ? selectedRiver.style === 'road'
        ? '道路'
        : '河道'
      : '未选择';
  const selectedType = selectedSprite
    ? isTownPiece(selectedSprite.id)
      ? '地形 · piece'
      : '装饰 · sprite'
    : selectedRiver
      ? selectedRiver.style === 'road'
        ? '曲线 · road'
        : '曲线 · river'
      : '—';
  const selectedLayer = selectedSprite
    ? isTownPiece(selectedSprite.id)
      ? '底层地形'
      : '装饰层'
    : selectedRiver
      ? '路径层'
      : '—';
  const hint =
    tool === 'river'
      ? '画河 · 按住拖出手绘河道，松手后变成可编辑贝塞尔曲线'
      : tool === 'road'
        ? '画路 · 按住拖出手绘道路，松手后变成可编辑贝塞尔曲线'
        : tool === 'stamp' && stamp?.kind === 'river'
          ? '图章 · 点击地图放下一段河道，随后用方块锚点和圆形手柄改轮廓'
          : tool === 'stamp' && stamp?.kind === 'road'
            ? '图章 · 点击地图放下一段道路，随后用方块锚点和圆形手柄改轮廓'
            : tool === 'stamp' && stamp?.kind === 'piece'
              ? `图章 · 点击地图放下「${stamp.name}」，会铺在最底层。滚轮缩放，Delete 删除`
              : tool === 'stamp'
                ? `图章 · 点击地图放下「${stamp?.name ?? ''}」。滚轮缩放选中的元素，Delete 删除`
                : selectedRiver
                  ? selectedRiver.style === 'road'
                    ? '道路 · 拖方块移动锚点，拖圆点调弯度；Alt 拖手柄可折角。双击线条加点'
                    : '河道 · 拖方块移动锚点，拖圆点调弯度；Alt 拖手柄可折角。双击线条加点'
                  : selectedSprite
                    ? `已选中「${SPRITE_NAMES[selectedSprite.id] ?? selectedSprite.id}」· 拖动移动 · 顶圆八向旋转 · Alt 滚轮缩放`
                    : '右键旋转视野 · 中键平移 · 滚轮缩放 · 左键选择';

  function patchSpriteContour(uid: string, contour: TownLayout['sprites'][number]['contour']) {
    setLayout({
      ...layout,
      sprites: layout.sprites.map((item) => (item.uid === uid ? { ...item, contour } : item)),
    });
  }

  function withContourEditing(run: (sprite: NonNullable<typeof selectedSprite>) => void) {
    if (!selectedSprite || !isContourPiece(selectedSprite.id)) return;
    setEditingPiece(true);
    run(selectedSprite);
  }

  async function save() {
    setError('');
    if(layout.islands?.length === 0) { setError('请先新增至少一座岛屿再保存地图'); return; }
    const elements = elementsFromLayout(layout, initial?.elements);
    if (elements.spawns.length < 1) {
      setError('至少放置一个起点');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        name: name.trim() || '新地图',
        width: MAP_WIDTH,
        height: MAP_HEIGHT,
        maxPlayers,
        config,
        elements,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSaving(false);
    }
  }

  function setCfg<K extends keyof MapConfig>(key: K, value: MapConfig[K]) {
    setConfig((c) => ({ ...c, [key]: value }));
  }

  function patchCoast(patch: Partial<NonNullable<TownLayout['coast']>>) {
    pushUndo(layout);
    setLayout((current) => {
      const base = current.coast ?? defaultCoast(DEFAULT_ISLAND_SHAPE);
      const next = { ...base, ...patch };
      applyCoastToIsland(next);
      return { ...current, coast: next };
    });
  }

  function togglePanel(key: keyof typeof openPanels) {
    setOpenPanels((current) => ({ ...current, [key]: !current[key] }));
  }

  const coast = layout.coast ?? defaultCoast(DEFAULT_ISLAND_SHAPE);
  const selectedSize = selectedSprite ? spriteBox(selectedSprite) : null;
  const placing = canvasTab === 'place';

  return (
    <div className={cn('arrange', !placing && 'terrain-mode')}>
      <header className="arrange-header">
        <div className="arrange-header-left">
          <span className="arrange-logo">🐾 猫猫来了</span>
          <h1 className="arrange-header-title">地图编辑器 (Map Editor)</h1>
          <button type="button" aria-pressed={placing} onClick={() => setCanvasTab('place')}>建筑摆放</button>
          <button type="button" aria-pressed={!placing} onClick={() => { setCanvasTab('coast'); setSelected(null); }}>地基编辑</button>
        </div>
        <div className="arrange-header-right">
          <button type="button" disabled={saving} onClick={save}>{saving ? '保存中…' : '保存地图'}</button>
          {error && <span role="alert">{error}</span>}
          <div className="arrange-user-pill">
            <span className="arrange-user-avatar">🐾</span>
            喵星架构师
          </div>
          <button type="button" className="arrange-back" onClick={onCancel}>
            <AdminIcon name="icon-arrow-left.svg" />
            返回大厅
          </button>
        </div>
      </header>

      <div className="arrange-workspace">
      <aside className="arrange-sidebar">
        <label className="arrange-search">
          <AdminIcon name="icon-search.svg" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索物件、地基或路线..."
          />
        </label>
        <div className="arrange-palette">
          {paletteGroups.map((group) => (
            <div key={group.group} className="arrange-group">
              <div className="arrange-group-title">{PALETTE_GROUP_UI[group.group] ?? group.group}</div>
              <div className="arrange-grid">
                {group.items.map((item) => {
                  const active = stamp?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={cn('arrange-stamp', active && 'arrange-stamp-active')}
                      onClick={() => {
                        setTool('stamp');
                        setStamp(item);
                        setSelected(null);
                        setSelectedKnot(null);
                      }}
                    >
                      <div className="arrange-thumb">
                        <StampThumb item={item} />
                      </div>
                      <div className="arrange-stamp-name">{item.name}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        <button type="button" className="arrange-link" onClick={() => navigate('/admin/atlas')}>
          打开图鉴
        </button>
      </aside>

      <div className="arrange-main">
        <div
          ref={wrapRef}
          className="arrange-stage"
          style={{
            cursor:
              tool === 'pan' || spaceHeldRef.current
                ? 'grab'
                : tool === 'river' || tool === 'road' || tool === 'stamp'
                  ? 'crosshair'
                  : 'default',
          }}
          onPointerDown={(event) => {
            if (canvasTab !== 'place' || !isCanvasTarget(event.target)) return;
            handlePointerDown(event);
          }}
          onPointerMove={(event) => {
            if (canvasTab === 'place') handlePointerMove(event);
          }}
          onPointerUp={(event) => {
            if (canvasTab === 'place') handlePointerUp(event);
          }}
          onPointerCancel={(event) => {
            if (canvasTab === 'place') handlePointerUp(event);
          }}
          onPointerLeave={() => setCursor(null)}
          onDoubleClick={(event) => {
            if (canvasTab === 'place' && isCanvasTarget(event.target)) handleDoubleClick(event);
          }}
          onContextMenu={(event) => event.preventDefault()}
        >
          <canvas
            ref={canvasRef}
            className={cn('arrange-canvas', canvasTab === 'coast' && 'arrange-hidden')}
            aria-label="地图编辑 3D 画布"
          />
          <svg ref={sceneOverlayRef} className="arrange-overlay" aria-hidden />
          <svg
            ref={svgRef}
            viewBox={`${TERRAIN_BOUNDS.x} ${TERRAIN_BOUNDS.y} ${TERRAIN_BOUNDS.right - TERRAIN_BOUNDS.x} ${TERRAIN_BOUNDS.bottom - TERRAIN_BOUNDS.y}`}
            width={TERRAIN_BOUNDS.right - TERRAIN_BOUNDS.x}
            height={TERRAIN_BOUNDS.bottom - TERRAIN_BOUNDS.y}
            className={cn('arrange-svg', canvasTab === 'coast' && 'arrange-hidden')}
            style={{
              visibility: 'hidden',
            }}
          >
            <path
              d={layout.islands ? layout.islands.map(i=>coastPath(knotsOf(i))).join(' ') : ISLAND_SHAPE.sandPath}
              fill="none"
              stroke="#f8fafc"
              strokeWidth="2"
              strokeDasharray="10 10"
              opacity="0.35"
              pointerEvents="none"
            />
            {draftRiver.length > 1 ? (
              <RiverDraftStroke
                points={draftRiver}
                width={tool === 'road' ? 18 : 28}
                style={tool === 'road' ? 'road' : 'river'}
              />
            ) : null}
            {editingPiece && selectedSprite && isContourPiece(selectedSprite.id) ? (
              <InlinePieceContour
                key={selectedSprite.uid}
                sprite={selectedSprite}
                selectedKnot={selectedContourKnot}
                onSelectKnot={setSelectedContourKnot}
                onStart={() => pushUndo(layout)}
                onChange={(contour) => patchSpriteContour(selectedSprite.uid, contour)}
              />
            ) : null}
            {selectedRiver ? <RiverBezierEditor river={selectedRiver} selectedKnot={selectedKnot} /> : null}
            {!editingPiece && selectedBox && selectedCenter && selectedHandle ? (
              <g>
                <rect
                  x={selectedBox.x}
                  y={selectedBox.y}
                  width={selectedBox.width}
                  height={selectedBox.height}
                  fill="none"
                  stroke="#ff8c69"
                  strokeWidth="3"
                  strokeDasharray="8 6"
                  transform={`rotate(${selectedBox.rotate} ${selectedCenter.x} ${selectedCenter.y})`}
                />
                <line
                  x1={selectedCenter.x}
                  y1={selectedCenter.y}
                  x2={selectedHandle.x}
                  y2={selectedHandle.y}
                  stroke="#ff8c69"
                  strokeWidth="2"
                  opacity="0.85"
                />
                <circle
                  cx={selectedHandle.x}
                  cy={selectedHandle.y}
                  r="28"
                  fill="#ff8c69"
                  stroke="#fff8f0"
                  strokeWidth="4"
                />
              </g>
            ) : null}
            {riverGhost ? (
              <g opacity="0.55">
                <RiverStroke river={riverGhost} />
              </g>
            ) : null}
            {ghost ? (
              <g opacity="0.55">
                <PlacedSpriteArt sprite={{ ...ghost, uid: 'ghost' }} />
              </g>
            ) : null}
          </svg>

          {canvasTab === 'coast' ? (
            <div className="arrange-canvas">
              <TerrainEditor
                onSeaChange={patchCoast}
                layout={layout}
                onCommit={(islands) => { pushUndo(layout); setLayout({ ...layout, islands }); }}
                undo={undo} redo={redo} canUndo={canUndo} canRedo={canRedo}
              />
            </div>
          ) : null}

          {sceneError ? (
            <div role="alert" className="arrange-error">
              {sceneError}
            </div>
          ) : null}

          {placing ? (
            <>
              <div className="arrange-float-tools">
                <button
                  type="button"
                  className={cn('arrange-tool', tool === 'select' && 'arrange-tool-active')}
                  aria-label="选择"
                  onClick={() => setTool('select')}
                >
                  <AdminIcon name="icon-mouse-pointer.svg" />
                </button>
                <button
                  type="button"
                  className={cn('arrange-tool', tool === 'pan' && 'arrange-tool-active')}
                  aria-label="平移"
                  onClick={() => setTool('pan')}
                >
                  <AdminIcon name="icon-hand-grab.svg" />
                </button>
                <span className="arrange-tool-divider" />
                <button
                  type="button"
                  className={cn('arrange-tool', tool === 'road' && 'arrange-tool-active')}
                  aria-label="画路"
                  onClick={() => {
                    setTool('road');
                    setSelected(null);
                  }}
                >
                  <AdminIcon name="icon-road.svg" />
                </button>
                <button
                  type="button"
                  className={cn('arrange-tool', tool === 'river' && 'arrange-tool-active')}
                  aria-label="画河"
                  onClick={() => {
                    setTool('river');
                    setSelected(null);
                  }}
                >
                  <AdminIcon name="icon-waves.svg" />
                </button>
                <button
                  type="button"
                  className="arrange-tool"
                  aria-label="删除所选"
                  onClick={removeSelected}
                  disabled={!selected}
                >
                  <AdminIcon name="icon-eraser.svg" />
                </button>
                <span className="arrange-tool-divider" />
                <button type="button" className="arrange-tool" aria-label="撤销" onClick={undo} disabled={!canUndo}>
                  <AdminIcon name="icon-undo.svg" />
                </button>
                <button type="button" className="arrange-tool" aria-label="重做" onClick={redo} disabled={!canRedo}>
                  <AdminIcon name="icon-redo.svg" />
                </button>
              </div>
              <div className="arrange-bottom-hud">
                <div className="arrange-bottom-actions">
                  <button
                    type="button"
                    className="arrange-btn-quiet"
                    onClick={() => {
                      setSelected(null);
                      setSelectedKnot(null);
                      setTool('select');
                      setStamp(null);
                    }}
                  >
                    取消选择
                  </button>
                  <button type="button" className="arrange-btn-danger" onClick={removeSelected} disabled={!selected}>
                    删除所选 (Del)
                  </button>
                </div>
                <p className="arrange-bottom-hint">
                  快捷键提示：<strong>Ctrl + Z</strong> 撤销 · <strong>Ctrl + Y</strong> 重做 · 按住 <strong>空格</strong> 拖拽画布
                  {error ? ` · ${error}` : hint ? ` · ${hint}` : ''}
                </p>
              </div>
            </>
          ) : null}
        </div>
      </div>

      <aside className="arrange-sidebar-right">
        <PanelCard title="🗺️ 地图通用属性" open={openPanels.map} onToggle={() => togglePanel('map')}>
          <label className="arrange-field">
            <span className="arrange-prop-label">地图名称</span>
            <input className="arrange-field-input" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="arrange-field">
            <span className="arrange-prop-label">最大参赛人数</span>
            <input
              className="arrange-field-input"
              type="number"
              min={1}
              max={64}
              value={maxPlayers}
              onChange={(e) => setMaxPlayers(Number(e.target.value))}
            />
          </label>
          <div className="arrange-field-grid">
            <label className="arrange-field">
              <span className="arrange-prop-label">初始鱼干</span>
              <input
                className="arrange-field-input"
                type="number"
                value={config.initialFish}
                onChange={(e) => setCfg('initialFish', Number(e.target.value))}
              />
            </label>
            <label className="arrange-field">
              <span className="arrange-prop-label">每鱼干像素</span>
              <input
                className="arrange-field-input"
                type="number"
                value={config.pxPerFish}
                onChange={(e) => setCfg('pxPerFish', Number(e.target.value))}
              />
            </label>
          </div>
          <label className="arrange-field">
            <span className="arrange-prop-label">赛车基础移速</span>
            <input
              className="arrange-field-input"
              type="number"
              value={config.moveSpeedPx}
              onChange={(e) => setCfg('moveSpeedPx', Number(e.target.value))}
            />
          </label>
          <div className="arrange-field-grid">
            <label className="arrange-field">
              <span className="arrange-prop-label">匹配人数</span>
              <input
                className="arrange-field-input"
                type="number"
                value={config.matchStartAt}
                onChange={(e) => setCfg('matchStartAt', Number(e.target.value))}
              />
            </label>
            <label className="arrange-field">
              <span className="arrange-prop-label">超时倒计时</span>
              <input
                className="arrange-field-input"
                type="number"
                value={config.matchTimeoutSec}
                onChange={(e) => setCfg('matchTimeoutSec', Number(e.target.value))}
              />
            </label>
          </div>
        </PanelCard>

        <PanelCard
          title={selected === null ? '🔍 选中物体：未选择' : `🔍 选中物体：${selectedName}`}
          open={openPanels.selected}
          onToggle={() => togglePanel('selected')}
        >
          <PropRow label="类型" value={selectedType} />
          <PropRow label="图层" value={selectedLayer} />
          {selectedSprite ? (
            <>
              <div className="arrange-prop-row">
                <span className="arrange-prop-label">显示资源</span>
                <select aria-label="建筑显示资源" value="image" disabled>
                  <option value="image">图片 / 动图（当前）</option>
                  <option value="model">3D 模型（暂未启用）</option>
                </select>
              </div>
              <p className="atlas-hint">模型可在图鉴的「模型上传」中管理。此处暂为入口，模型摆放与资源切换后续开放，当前仍使用图片 / 动图。</p>
              <div className="arrange-prop-row">
                <span className="arrange-prop-label">八向旋转</span>
                <div className="arrange-dirs">
                  {ROTATE_8.map((deg, index) => (
                    <Chip
                      key={deg}
                      active={snapRotate8(selectedSprite.rotate ?? 0) === deg}
                      onClick={() => setSpriteRotate(deg)}
                    >
                      {ROTATE_COMPASS[index]}
                    </Chip>
                  ))}
                </div>
              </div>
              <div className="arrange-field-grid">
                <label className="arrange-field">
                  <span className="arrange-prop-label">宽度 (W)</span>
                  <input
                    className="arrange-field-input"
                    type="number"
                    min={8}
                    max={10000}
                    value={Math.round(selectedSprite.width)}
                    onChange={(e) => setSpriteWidth(Number(e.target.value))}
                  />
                </label>
                <label className="arrange-field">
                  <span className="arrange-prop-label">高度 (H)</span>
                  <input
                    className="arrange-field-input"
                    type="number"
                    min={8}
                    max={10000}
                    value={Math.round(selectedSize?.height ?? selectedSprite.width)}
                    onChange={(e) => {
                      const height = Number(e.target.value);
                      const native = nativeSize(selectedSprite.id);
                      const ratio = native ? native.w / native.h : 1;
                      setSpriteWidth(height * ratio);
                    }}
                  />
                </label>
              </div>
              <div className="arrange-prop-row">
                <span className="arrange-prop-label">建筑等比缩放</span>
                <button type="button" onClick={()=>setSpriteWidth(selectedSprite.width*.8)}>缩小 20%</button>
                <button type="button" onClick={()=>setSpriteWidth(selectedSprite.width*1.2)}>放大 20%</button>
              </div>
              <p>当前建筑宽 {Math.round(selectedSprite.width)} px · Alt＋滚轮缩放建筑；普通滚轮缩放视野</p>
              <div className="arrange-prop-row">
                <span className="arrange-prop-label">图层层级</span>
                <div className="arrange-row">
                  <Chip onClick={() => nudgeLayer(1)}>上移</Chip>
                  <Chip onClick={() => nudgeLayer(-1)}>下移</Chip>
                </div>
              </div>
            </>
          ) : null}

          {selectedRiver ? (
            <>
              <label className="arrange-field">
                <div className="arrange-field-head">
                  <span className="arrange-prop-label">{selectedRiver.style === 'road' ? '道路宽度' : '河道宽度'}</span>
                  <span>{selectedRiver.width} px</span>
                </div>
                <input
                  type="range"
                  min={12}
                  max={72}
                  value={selectedRiver.width}
                  className="arrange-range"
                  onChange={(event) => {
                    const width = Number(event.target.value);
                    setLayout({
                      ...layout,
                      rivers: layout.rivers.map((river) =>
                        river.uid === selectedRiver.uid ? { ...river, width } : river,
                      ),
                    });
                  }}
                />
              </label>
              <div className="arrange-row">
                <Chip onClick={addRiverPoint}>添加锚点</Chip>
              </div>
            </>
          ) : null}

          {selectedSprite && isContourPiece(selectedSprite.id) ? (
            <>
              <p className="arrange-note">山丘 / 林丘 / 花田可编辑闭合曲线</p>
              <div className="arrange-row">
                <Chip
                  disabled={(selectedSprite.contour ?? defaultPieceContour(selectedSprite.id)).length >= 40}
                  onClick={() =>
                    withContourEditing((sprite) => {
                      pushUndo(layout);
                      const next = insertPieceContourKnot(
                        sprite.contour ?? defaultPieceContour(sprite.id),
                        selectedContourKnot,
                      );
                      patchSpriteContour(sprite.uid, next.knots);
                      setSelectedContourKnot(next.index);
                    })
                  }
                >
                  加节点
                </Chip>
                <Chip
                  disabled={(selectedSprite.contour ?? defaultPieceContour(selectedSprite.id)).length <= 3}
                  onClick={() =>
                    withContourEditing((sprite) => {
                      const knots = sprite.contour ?? defaultPieceContour(sprite.id);
                      if (knots.length <= 3) return;
                      pushUndo(layout);
                      const index = Math.min(selectedContourKnot, knots.length - 1);
                      patchSpriteContour(
                        sprite.uid,
                        knots.filter((_, i) => i !== index),
                      );
                      setSelectedContourKnot(0);
                    })
                  }
                >
                  删节点
                </Chip>
              </div>
              <Chip
                onClick={() =>
                  withContourEditing((sprite) => {
                    pushUndo(layout);
                    patchSpriteContour(sprite.uid, defaultPieceContour(sprite.id));
                    setSelectedContourKnot(0);
                  })
                }
              >
                恢复圆形
              </Chip>
              <Chip active={editingPiece} onClick={() => setEditingPiece((value) => !value)}>
                {editingPiece ? '完成轮廓' : '地形轮廓'}
              </Chip>
            </>
          ) : null}

          <button type="button" className="arrange-delete-obj" onClick={removeSelected} disabled={!selected}>
            🗑️ 彻底删除该物件
          </button>
        </PanelCard>

        <PanelCard title="🌊 外部海面及边界" open={openPanels.sea} onToggle={() => togglePanel('sea')}>
          <div className="arrange-sea-opts">
            <button
              type="button"
              className={cn('arrange-sea-opt', coast.autoSea !== false && 'arrange-sea-opt-active')}
              onClick={() => patchCoast({ autoSea: true })}
            >
              自动适配
            </button>
            <button
              type="button"
              className={cn('arrange-sea-opt', coast.infiniteSea && coast.autoSea === false && 'arrange-sea-opt-active')}
              onClick={() => patchCoast({ autoSea: false, infiniteSea: true })}
            >
              无限海面
            </button>
          </div>
          <div className="arrange-field-grid">
            <label className="arrange-field">
              <span className="arrange-prop-label">海面宽</span>
              <input
                className="arrange-field-input"
                type="number"
                min={100}
                max={100000}
                value={Math.round(coast.seaWidth)}
                onChange={(e) => patchCoast({ autoSea: false, infiniteSea: false, seaWidth: Number(e.target.value) })}
              />
            </label>
            <label className="arrange-field">
              <span className="arrange-prop-label">海面高</span>
              <input
                className="arrange-field-input"
                type="number"
                min={100}
                max={100000}
                value={Math.round(coast.seaHeight)}
                onChange={(e) => patchCoast({ autoSea: false, infiniteSea: false, seaHeight: Number(e.target.value) })}
              />
            </label>
          </div>
          <Chip active={canvasTab === 'coast'} onClick={() => setCanvasTab(canvasTab === 'coast' ? 'place' : 'coast')}>
            {canvasTab === 'coast' ? '完成地基编辑' : '编辑岛屿与地基'}
          </Chip>
        </PanelCard>

        <div className="arrange-bottom-actions-col">
          {error ? <p className="arrange-status-error">{error}</p> : null}
          <button
            type="button"
            className="arrange-reset"
            onClick={() => {
              pushUndo(layout);
              setLayout(() => {
                const next = initial ? defaultTownLayout() : blankTownLayout();
                next.islands = resolveIslands(next);
                if (next.coast) applyCoastToIsland(next.coast);
                return next;
              });
              setSelected(null);
            }}
          >
            恢复默认摆法
          </button>
          <Chip strong onClick={save} disabled={saving}>
            {saving ? '保存中…' : '💾 保存地图配置'}
          </Chip>
        </div>
      </aside>
      </div>
    </div>
  );
}
