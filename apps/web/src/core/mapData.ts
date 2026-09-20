import { buildIslandShape } from "./islandShape";
import { customIsland, islandFromCoast, type CoastSettings } from './coastSettings';

export type Point = { x: number; y: number };

export type MapNode = {
  id: string;
  name: string;
  x: number;
  y: number;
};

export type SpawnPoint = {
  id: string;
  name: string;
  x: number;
  y: number;
};

export type SupplyStation = {
  id: string;
  x: number;
  y: number;
  fish: number;
};

export type PlayZone = {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
};

export type Obstacle =
  | { id: string; kind: string; shape: "ellipse"; cx: number; cy: number; rx: number; ry: number }
  | { id: string; kind: string; shape: "rect"; x: number; y: number; w: number; h: number }
  | { id: string; kind: string; shape: "outside-polygon"; points: Point[] };

export const MAP_SCALE = 1.6;
export const MAP_WIDTH = 1600 * MAP_SCALE;
export const MAP_HEIGHT = 900 * MAP_SCALE;
export const NODE_HIT_RADIUS = 56 * MAP_SCALE;
export const SPAWN_HIT_RADIUS = 32;

/** Organic island in the middle of the sea. */
export const ISLAND = {
  cx: 800 * MAP_SCALE,
  cy: 450 * MAP_SCALE,
  r: 360 * MAP_SCALE,
};

export const DEFAULT_ISLAND_SHAPE = buildIslandShape({
  cx: ISLAND.cx,
  cy: ISLAND.cy,
  r: ISLAND.r,
  mapWidth: MAP_WIDTH,
  mapHeight: MAP_HEIGHT,
  scale: MAP_SCALE,
  stretchX: 1.12,
  roughness: 1.15,
  landFraction: .7,
});
export const ISLAND_SHAPE = customIsland(DEFAULT_ISLAND_SHAPE, ISLAND.cx, ISLAND.cy);

/** Switch the live island mesh/paint to a stored coastline (used by new blank maps). */
export function applyCoastToIsland(coast: CoastSettings) {
  const next = islandFromCoast(coast, DEFAULT_ISLAND_SHAPE, ISLAND.cx, ISLAND.cy);
  Object.assign(ISLAND_SHAPE, next);
}
export const TERRAIN_BOUNDS = {
  x: Math.min(0,...ISLAND_SHAPE.sandPoints.map(p=>p.x))-4,
  y: Math.min(0,...ISLAND_SHAPE.sandPoints.map(p=>p.y))-4,
  right: Math.max(MAP_WIDTH,...ISLAND_SHAPE.sandPoints.map(p=>p.x))+4,
  bottom: Math.max(MAP_HEIGHT,...ISLAND_SHAPE.sandPoints.map(p=>p.y))+4,
};

export function onIsland(x: number, y: number, margin = 52 * MAP_SCALE): Point {
  const dx = x - ISLAND.cx;
  const dy = y - ISLAND.cy;
  const dist = Math.hypot(dx, dy);
  const angle = dist === 0 ? 0 : Math.atan2(dy, dx);
  const max = ISLAND_SHAPE.sandRadiusAt(angle) - margin;
  if (dist <= max || dist === 0) return { x, y };
  const scale = max / Math.max(dist, 0.0001);
  return { x: ISLAND.cx + dx * scale, y: ISLAND.cy + dy * scale };
}

function at(x: number, y: number) {
  return onIsland(x * MAP_SCALE, y * MAP_SCALE);
}

export const GAME_CONFIG = {
  initialFish: 100,
  pxPerFish: 22 * MAP_SCALE,
  moveSpeedPx: 110 * MAP_SCALE,
  robPercent: 0.2,
  collisionRadius: 30 * MAP_SCALE,
  minFishAfterRob: 1,
  robCooldownSec: 10,
  maxGameDurationSec: 600,
  supplyRadius: 44 * MAP_SCALE,
  finishRadius: 48 * MAP_SCALE,
  playRadius: 52 * MAP_SCALE,
  catRadius: 16 * MAP_SCALE,
  drawMinStep: 3,
  continueDrawRadius: 48 * MAP_SCALE,
  collectIntervalSec: 0.5,
};

export const MAP_NODES: MapNode[] = [
  { id: "beach", name: "沙滩", ...at(118, 812) },
  { id: "harbor", name: "码头", ...at(196, 668) },
  { id: "warehouse", name: "仓库", ...at(312, 786) },
  { id: "fishhouse", name: "渔屋", ...at(338, 558) },
  { id: "forest", name: "森林", ...at(248, 198) },
  { id: "garden", name: "花田", ...at(486, 286) },
  { id: "cafe", name: "猫咖", ...at(612, 412) },
  { id: "bridge", name: "石桥", ...at(646, 638) },
  { id: "plaza", name: "广场", ...at(812, 508) },
  { id: "clock", name: "钟楼", ...at(858, 188) },
  { id: "park", name: "公园", ...at(918, 318) },
  { id: "market", name: "市集", ...at(1018, 562) },
  { id: "riverside", name: "河边", ...at(1116, 724) },
  { id: "catnest", name: "猫窝", ...at(1138, 386) },
  { id: "hill", name: "山顶", ...at(1264, 492) },
  { id: "lighthouse", name: "灯塔", ...at(1418, 214) },
];

// Sample the inset coastline by arc length so short sides do not bunch up.
export function sampleIslandSpawns(count = 50): SpawnPoint[] {
  const perimeter = Array.from({ length: 720 }, (_, i) => {
    const angle = i / 720 * Math.PI * 2 - Math.PI / 2;
    const radius = ISLAND_SHAPE.sandRadiusAt(angle) - 76;
    return { x: ISLAND.cx + Math.cos(angle) * radius, y: ISLAND.cy + Math.sin(angle) * radius };
  });
  const lengths = [0];
  for (let i = 1; i <= perimeter.length; i++) {
    const a = perimeter[i - 1], b = perimeter[i % perimeter.length];
    lengths.push(lengths[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const total = lengths[lengths.length - 1];
  return Array.from({ length: count }, (_, i) => {
    const distance = i / count * total;
    const end = lengths.findIndex(v => v > distance);
    const segment = Math.max(0, end - 1);
    const a = perimeter[segment], b = perimeter[(segment + 1) % perimeter.length];
    const t = (distance - lengths[segment]) / (lengths[segment + 1] - lengths[segment]);
    return { id: `spawn-${i + 1}`, name: `起点 ${i + 1}`, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  });
}

export const SPAWNS: SpawnPoint[] = sampleIslandSpawns(50);

export const FINISH = { x: ISLAND.cx, y: ISLAND.cy };

export const SUPPLIES: SupplyStation[] = [
  { id: "sup-west", ...at(470, 455), fish: 24 },
  { id: "sup-northwest", ...at(615, 265), fish: 24 },
  { id: "sup-northeast", ...at(1000, 280), fish: 24 },
  { id: "sup-east", ...at(1140, 460), fish: 24 },
  { id: "sup-southeast", ...at(990, 645), fish: 24 },
  { id: "sup-southwest", ...at(620, 640), fish: 24 },
];

export const PLAY_ZONES: PlayZone[] = [
  { id: "play-garden", name: "花田", ...at(525, 335), w: 76, h: 60 },
  { id: "play-forest", name: "森林", ...at(1125, 330), w: 76, h: 60 },
  { id: "play-park", name: "公园", ...at(1050, 590), w: 76, h: 60 },
  { id: "play-cafe", name: "猫咖", ...at(540, 590), w: 76, h: 60 },
];

/** Sea fills everything outside the sandy coastline. */
export const OBSTACLES: Obstacle[] = [
  {
    id: "sea",
    kind: "water",
    shape: "outside-polygon",
    points: ISLAND_SHAPE.sandPoints,
  },
];

export function findSpawnById(id: string, spawns: SpawnPoint[] = SPAWNS) {
  return spawns.find((spawn) => spawn.id === id) ?? null;
}

export function hitTestSpawn(
  x: number,
  y: number,
  takenIds: string[] = [],
  spawns: SpawnPoint[] = SPAWNS,
) {
  let best: SpawnPoint | null = null;
  let bestDist = SPAWN_HIT_RADIUS;
  for (const spawn of spawns) {
    if (takenIds.includes(spawn.id)) continue;
    const dist = Math.hypot(spawn.x - x, spawn.y - y);
    if (dist < bestDist) {
      best = spawn;
      bestDist = dist;
    }
  }
  return best;
}

export function maxRouteLength() {
  return GAME_CONFIG.initialFish * GAME_CONFIG.pxPerFish;
}

export function fishUsedByRoute(routeLengthPx: number) {
  if (GAME_CONFIG.pxPerFish <= 0) return 0;
  return Math.ceil(routeLengthPx / GAME_CONFIG.pxPerFish);
}

export function startingFishAfterRoute(routeLengthPx: number) {
  const used = Math.min(GAME_CONFIG.initialFish, fishUsedByRoute(routeLengthPx));
  const remaining = Math.max(0, GAME_CONFIG.initialFish - used);
  return {
    used,
    remaining,
    startFish: GAME_CONFIG.initialFish + remaining,
  };
}

export function playDurationSec(fish: number) {
  const sec = 1.2 + Math.max(0, fish) * 0.04;
  return Math.min(6, Math.max(1.2, sec));
}
