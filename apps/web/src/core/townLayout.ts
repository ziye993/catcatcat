import { useEffect, useState } from "react";
import type { Point } from "./geometry";
import { FINISH, ISLAND, MAP_HEIGHT, MAP_WIDTH, sampleIslandSpawns, type SpawnPoint } from "./mapData";
import {
  isBezierKnot,
  polylineToSmoothKnots,
  simplifyPolyline,
  type BezierKnot,
} from "./bezier";
import { ATLAS_SIZE, spriteBox, type TownSprite } from "./townSprites";
import { PIECE_SIZE, isTownPiece } from "./townPieces";
import { scatterTown } from "./scatterTown";
import { buildWorldSprites } from "./townWorldLayout";
import { circularCoast, type CoastSettings } from "./coastSettings";
import { containsIsland, knotsOf, parseIslands, terrainCenter, type TerrainIsland } from './terrain';
import { coastSamples } from './coastSettings';

// World polish layout; bump so saved editor scatter is not reused.
export const TOWN_LAYOUT_KEY = "cat-core-town-layout-v17-beach-cone";
export const TOWN_LAYOUT_EVENT = "town-layout-changed";

export type PlacedSprite = TownSprite & { uid: string };

export type StrokeStyle = "river" | "road";

export type PlacedRiver = {
  uid: string;
  knots: BezierKnot[];
  width: number;
  style?: StrokeStyle;
};

export type TownLayout = {
  islands?: TerrainIsland[];
  sprites: PlacedSprite[];
  rivers: PlacedRiver[];
  coast?: CoastSettings;
};

export type PaletteItem = {
  id: string;
  name: string;
  width: number;
  kind?: "sprite" | "river" | "road" | "piece";
  /** Custom thumb / place image (atlas cover) */
  src?: string;
};

export const SPRITE_NAMES: Record<string, string> = {
  "island-main": "主岛屿",
  "island-farm": "农田区域",
  "island-granary": "粮仓区域",
  "island-lighthouse": "灯塔区域",
  "island-windmill": "风车区域",
  mountains: "雪山",
  rocks: "山石",
  "island-plaza": "广场区域",
  "island-market": "市集区域",
  mine: "矿洞",
  "bridge-wood": "木桥",
  "bridge-stone": "石桥",
  pier: "码头",
  "island-beacon": "灯塔岛",
  "island-bird": "海鸟岛",
  "house-cat": "猫舍",
  "house-cafe": "餐馆",
  "house-granary": "粮仓",
  stall: "摊位",
  shop: "商店",
  "farm-plot": "农田",
  flags: "旗帜",
  fence: "栅栏",
  "tree-round": "圆树",
  "tree-pine": "松树",
  trees: "树木",
  bushes: "灌木花丛",
  bench: "长椅",
  lamp: "路灯",
  crates: "箱子木桶",
  signboard: "告示牌",
  "fence-bit": "栅栏段",
  nest: "鸟巢",
  boat: "帆船",
  "water-a": "水面甲",
  "water-b": "水面乙",
  reef: "小岛礁石",
  coast: "海岸边缘",
  signs: "路标",
  markers: "图标标记",
  title: "标题条",
  start: "起点",
  finish: "终点",
  sky: "天空",
  land: "陆地",
  water: "水面",
  hill: "山丘",
  "forest-hill": "林丘",
  meadow: "花田底色",
  wave: "水波",
  road: "道路",
};

export const PALETTE_GROUPS: { group: string; items: PaletteItem[] }[] = [
  {
    group: "起止点",
    items: [
      { id: "start", name: "起点", width: 90 },
      { id: "finish", name: "终点", width: 118 },
    ],
  },
  {
    /** 地基：区域图层（无动画/无交互），与图鉴 foundation 一致 */
    group: "地基元素",
    items: [
      { id: "sky", name: "天空", width: 420, kind: "piece" },
      { id: "land", name: "陆地", width: 420, kind: "piece" },
      { id: "water", name: "水面", width: 420, kind: "piece" },
      { id: "hill", name: "山丘", width: 280, kind: "piece" },
      { id: "forest-hill", name: "林丘", width: 280, kind: "piece" },
      { id: "meadow", name: "花田底色", width: 300, kind: "piece" },
      { id: "wave", name: "水波", width: 240, kind: "piece" },
    ],
  },
  {
    group: "线路",
    items: [
      { id: "road", name: "道路", width: 420, kind: "road" },
      { id: "river", name: "河道", width: 420, kind: "river" },
    ],
  },
  // 「建筑」由地图编辑器从 /atlas?category=building 动态注入（含树/栅栏/水面甲乙/雪山等）
];

function rotatedLocal(
  sprite: TownSprite,
  localX: number,
  localY: number,
) {
  const box = spriteBox(sprite);
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const rad = ((box.rotate ?? 0) * Math.PI) / 180;
  return {
    x: cx + localX * Math.cos(rad) - localY * Math.sin(rad),
    y: cy + localX * Math.sin(rad) + localY * Math.cos(rad),
  };
}

export function spriteAnchor(sprite: TownSprite) {
  const box = spriteBox(sprite);
  return rotatedLocal(sprite, 0, box.height * 0.22);
}

export function layoutSpawns(layout: TownLayout): SpawnPoint[] {
  const starts = layout.sprites.filter((sprite) => sprite.id === "start");
  if (starts.length === 0) {
    if (!layout.islands) return sampleIslandSpawns();
    const island=layout.islands[0];
    if(!island)return [];
    const points=coastSamples(knotsOf(island));
    return Array.from({length:50},(_,i)=>{
      const index=Math.floor(i/50*points.length),p=points[index],next=points[(index+1)%points.length];
      const dx=next.x-p.x,dy=next.y-p.y,len=Math.hypot(dx,dy)||1;
      let chosen=p;
      for(const offset of [40,-40,16,-16,2,-2]){
        const candidate={x:p.x-dy/len*offset,y:p.y+dx/len*offset};
        if(containsIsland(island,candidate)){chosen=candidate;break;}
      }
      return {id:`spawn-${i+1}`,name:`起点 ${i+1}`,...chosen};
    });
  }
  return starts.map((sprite, index) => {
    const point = spriteAnchor(sprite);
    return {
      id: sprite.uid,
      name: `起点${index + 1}`,
      x: point.x,
      y: point.y,
    };
  });
}

export function layoutFinish(layout: TownLayout): Point {
  const sprite = layout.sprites.find((item) => item.id === "finish");
  if (!sprite) {
    const island=layout.islands?.[0];
    if(!island)return FINISH;
    const center=terrainCenter(island);
    return containsIsland(island,center)?center:layoutSpawns({...layout,sprites:[]})[0]??FINISH;
  }
  const box = spriteBox(sprite);
  return rotatedLocal(sprite, 0, box.height * 0.08);
}

export function newUid() {
  return crypto.randomUUID();
}

export function insertPlacedSprite(layout: TownLayout, placed: PlacedSprite, atBottom = false): TownLayout {
  if (!atBottom) {
    return { ...layout, sprites: [...layout.sprites, placed] };
  }
  let index = 0;
  while (index < layout.sprites.length && isTownPiece(layout.sprites[index].id)) {
    index += 1;
  }
  const sprites = layout.sprites.slice();
  sprites.splice(index, 0, placed);
  return { ...layout, sprites };
}

export function defaultTownLayout(): TownLayout {
  return {
    sprites: scatterTown(buildWorldSprites()),
    rivers: [],
  };
}

/** New maps: empty canvas on a circular island foundation, no buildings or roads. */
export function blankTownLayout(): TownLayout {
  const seaPad = 24;
  const radius = Math.min(ISLAND.cx, ISLAND.cy, MAP_WIDTH - ISLAND.cx, MAP_HEIGHT - ISLAND.cy) - seaPad;
  return {
    sprites: [],
    rivers: [],
    coast: circularCoast(ISLAND.cx, ISLAND.cy, radius),
  };
}

export function layoutHasBakedTownArt(layout: TownLayout) {
  return layout.sprites.some((sprite) => /^w\d+-/.test(sprite.uid) || sprite.uid.startsWith("v10-"));
}

function isPoint(value: unknown): value is Point {
  if (!value || typeof value !== "object") return false;
  const point = value as Point;
  return Number.isFinite(point.x) && Number.isFinite(point.y);
}

function cloneCoast(coast: CoastSettings): CoastSettings {
  return {
    knots: coast.knots.map((knot) => ({
      p: { ...knot.p },
      hIn: { ...knot.hIn },
      hOut: { ...knot.hOut },
      smooth: knot.smooth,
    })),
    infiniteSea: coast.infiniteSea,
    seaWidth: coast.seaWidth,
    seaHeight: coast.seaHeight,
    autoSea: coast.autoSea,
  };
}

function parseLayoutCoast(raw: unknown): CoastSettings | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const value = raw as CoastSettings;
  if (!Array.isArray(value.knots) || value.knots.length < 3 || value.knots.length > 80) return undefined;
  if (!value.knots.every(isBezierKnot)) return undefined;
  return {
    knots: value.knots.map((knot) => ({
      p: { ...knot.p },
      hIn: { ...knot.hIn },
      hOut: { ...knot.hOut },
      smooth: knot.smooth !== false,
    })),
    infiniteSea: value.infiniteSea !== false,
    seaWidth: Math.max(100, Number(value.seaWidth) || 2560),
    seaHeight: Math.max(100, Number(value.seaHeight) || 1440),
    autoSea: value.autoSea !== false,
  };
}

export function parseTownLayout(raw: unknown): TownLayout | null {
  try {
    const data = (typeof raw === "string" ? JSON.parse(raw) : raw) as Partial<TownLayout> | null;
    if (!data || typeof data !== "object") return null;
    if (!Array.isArray(data.sprites) || !Array.isArray(data.rivers)) return null;
    const sprites = data.sprites.flatMap((sprite, index) => {
      if (!sprite || typeof sprite !== "object") return [];
      if (typeof sprite.id !== "string" || !/^[a-z][a-z0-9-]*$/i.test(sprite.id)) return [];
      if (!Number.isFinite(sprite.x) || !Number.isFinite(sprite.y) || !Number.isFinite(sprite.width)) {
        return [];
      }
      return [
        {
          uid: typeof sprite.uid === "string" ? sprite.uid : `s-${index}`,
          id: sprite.id,
          x: sprite.x,
          y: sprite.y,
          width: sprite.width,
          rotate: Number.isFinite(sprite.rotate) ? sprite.rotate : 0,
          flip: sprite.flip === true,
          tint: typeof sprite.tint === "string" && /^#[0-9a-fA-F]{6}$/.test(sprite.tint) ? sprite.tint : undefined,
          src: typeof sprite.src === "string" && sprite.src ? sprite.src : undefined,
          assetAnimated: sprite.assetAnimated === true,
          contour: Array.isArray(sprite.contour)&&sprite.contour.length>=3&&sprite.contour.length<=40&&sprite.contour.every(isBezierKnot)?sprite.contour:undefined,
        },
      ];
    });
    const rivers = data.rivers.flatMap((river, index) => {
      if (!river || typeof river !== "object") return [];
      const stored = river as PlacedRiver & { points?: Point[] };
      const width = Number.isFinite(stored.width) ? stored.width : 28;
      const rawKnots = Array.isArray(stored.knots) ? stored.knots.filter(isBezierKnot) : [];
      const knots =
        rawKnots.length >= 2
          ? rawKnots.map((knot) => ({
              p: { x: knot.p.x, y: knot.p.y },
              hIn: { x: knot.hIn.x, y: knot.hIn.y },
              hOut: { x: knot.hOut.x, y: knot.hOut.y },
              smooth: knot.smooth !== false,
            }))
          : Array.isArray(stored.points)
            ? polylineToSmoothKnots(simplifyPolyline(stored.points.filter(isPoint), 16))
            : [];
      if (knots.length < 2) return [];
      return [
        {
          uid: typeof river.uid === "string" ? river.uid : `r-${index}`,
          knots,
          width,
          style: stored.style === "road" ? ("road" as const) : ("river" as const),
        },
      ];
    });
    return { sprites, rivers, coast: parseLayoutCoast(data.coast), islands: parseIslands(data.islands) };
  } catch {
    return null;
  }
}

export function loadTownLayout(): TownLayout {
  try {
    const raw = localStorage.getItem(TOWN_LAYOUT_KEY);
    if (!raw) return defaultTownLayout();
    return parseTownLayout(raw) ?? defaultTownLayout();
  } catch {
    return defaultTownLayout();
  }
}

export function saveTownLayout(layout: TownLayout) {
  localStorage.setItem(TOWN_LAYOUT_KEY, JSON.stringify(layout));
  window.dispatchEvent(new Event(TOWN_LAYOUT_EVENT));
}

export function cloneLayout(layout: TownLayout): TownLayout {
  return {
    islands: layout.islands ? structuredClone(layout.islands) : undefined,
    sprites: layout.sprites.map((sprite) => ({ ...sprite, contour:sprite.contour?.map(k=>({...k,p:{...k.p},hIn:{...k.hIn},hOut:{...k.hOut}})) })),
    rivers: layout.rivers.map((river) => ({
      uid: river.uid,
      width: river.width,
      style: river.style === "road" ? "road" : "river",
      knots: river.knots.map((knot) => ({
        p: { ...knot.p },
        hIn: { ...knot.hIn },
        hOut: { ...knot.hOut },
        smooth: knot.smooth,
      })),
    })),
    coast: layout.coast ? cloneCoast(layout.coast) : undefined,
  };
}

export function useTownLayout() {
  const [layout, setLayoutState] = useState<TownLayout>(loadTownLayout);

  useEffect(() => {
    const sync = () => setLayoutState(loadTownLayout());
    window.addEventListener(TOWN_LAYOUT_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(TOWN_LAYOUT_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  function setLayout(next: TownLayout | ((prev: TownLayout) => TownLayout)) {
    setLayoutState((prev) => {
      const value = typeof next === "function" ? next(prev) : next;
      queueMicrotask(() => saveTownLayout(value));
      return value;
    });
  }

  return {
    layout,
    setLayout,
    resetLayout() {
      setLayout(defaultTownLayout());
    },
  };
}
