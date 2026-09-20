/**
 * Map editor / runtime item catalog backed by the remote media library.
 */

export type MapItemKind =
  | 'tree'
  | 'tree2'
  | 'tree3'
  | 'grove'
  | 'rock_small'
  | 'rock_pile'
  | 'rock_pile2'
  | 'rock_pile3'
  | 'rock_big'
  | 'manor'
  | 'bridge'
  | 'fish_rack'
  | 'nature_gift'
  | 'stream'
  | 'pool'
  | 'flower'
  | 'flower2'
  | 'flower3'
  /** legacy geometric kinds (seed / old maps) */
  | 'grass'
  | 'lake'
  | 'river'
  | 'mountain'
  | 'forest'
  | 'village'
  | 'catbed'
  | 'rock'
  | 'sign'
  | 'fishstall';

export type DecorKind = MapItemKind;

export type MapItemDef = {
  kind: MapItemKind;
  /** Chinese label for editor dropdown */
  label: string;
  /** Filename under the remote media mapItems directory (URL-encoded when fetched). */
  asset?: string;
  /** Route can snap to this element as a waypoint */
  isWaypoint: boolean;
  /** Path proximity / visit triggers play detour */
  isPlayZone: boolean;
  /** Blocks route segments */
  blocksRoute: boolean;
  defaultW: number;
  defaultH: number;
};

/** Placeable decor kinds shown in the editor (all SVG assets). */
export const EDITOR_MAP_ITEMS: MapItemDef[] = [
  { kind: 'tree', label: '大树', asset: '大树.svg', isWaypoint: true, isPlayZone: true, blocksRoute: false, defaultW: 64, defaultH: 72 },
  { kind: 'tree2', label: '大树2', asset: '大树2.svg', isWaypoint: true, isPlayZone: true, blocksRoute: false, defaultW: 64, defaultH: 72 },
  { kind: 'tree3', label: '大树3', asset: '大树3.svg', isWaypoint: true, isPlayZone: true, blocksRoute: false, defaultW: 64, defaultH: 72 },
  { kind: 'grove', label: '小树林', asset: '小树林.svg', isWaypoint: true, isPlayZone: true, blocksRoute: false, defaultW: 80, defaultH: 64 },
  { kind: 'rock_small', label: '小石头', asset: '小石头.svg', isWaypoint: true, isPlayZone: true, blocksRoute: false, defaultW: 36, defaultH: 28 },
  { kind: 'rock_pile', label: '小石堆', asset: '小石堆.svg', isWaypoint: true, isPlayZone: true, blocksRoute: false, defaultW: 48, defaultH: 36 },
  { kind: 'rock_pile2', label: '小石堆2', asset: '小石堆2.svg', isWaypoint: true, isPlayZone: true, blocksRoute: false, defaultW: 48, defaultH: 36 },
  { kind: 'rock_pile3', label: '小石堆3', asset: '小石堆3.svg', isWaypoint: true, isPlayZone: true, blocksRoute: false, defaultW: 48, defaultH: 36 },
  { kind: 'rock_big', label: '大石堆', asset: '大石堆.svg', isWaypoint: true, isPlayZone: true, blocksRoute: false, defaultW: 72, defaultH: 56 },
  { kind: 'manor', label: '庄园', asset: '庄园.svg', isWaypoint: true, isPlayZone: true, blocksRoute: false, defaultW: 90, defaultH: 70 },
  { kind: 'bridge', label: '桥', asset: '桥.svg', isWaypoint: true, isPlayZone: true, blocksRoute: false, defaultW: 80, defaultH: 36 },
  { kind: 'fish_rack', label: '晾鱼架', asset: '晾鱼架.svg', isWaypoint: true, isPlayZone: true, blocksRoute: false, defaultW: 56, defaultH: 48 },
  { kind: 'nature_gift', label: '大自然的馈赠', asset: '大自然的馈赠.svg', isWaypoint: true, isPlayZone: true, blocksRoute: false, defaultW: 56, defaultH: 56 },
  { kind: 'stream', label: '小溪', asset: '小溪.svg', isWaypoint: false, isPlayZone: false, blocksRoute: true, defaultW: 120, defaultH: 48 },
  { kind: 'pool', label: '泳池', asset: '泳池.svg', isWaypoint: false, isPlayZone: false, blocksRoute: true, defaultW: 90, defaultH: 70 },
  { kind: 'flower', label: '花', asset: '花.svg', isWaypoint: false, isPlayZone: true, blocksRoute: false, defaultW: 32, defaultH: 32 },
  { kind: 'flower2', label: '花2', asset: '花2.svg', isWaypoint: false, isPlayZone: true, blocksRoute: false, defaultW: 32, defaultH: 32 },
  { kind: 'flower3', label: '花3', asset: '花3.svg', isWaypoint: false, isPlayZone: true, blocksRoute: false, defaultW: 32, defaultH: 32 },
];

/** Special tool assets (not in decor dropdown). */
export const SPECIAL_ASSETS = {
  spawn: { label: '起点', asset: '起点.svg' },
  finish: { label: '终点', asset: '终点.svg' },
  /** Contestable supply waypoint type (fish bait). More types later. */
  supply_fish: { label: '鱼（补给站）', asset: '鱼.svg', supplyType: 'fish' as const },
} as const;

export type SupplyType = 'fish';

const LEGACY_DEFS: MapItemDef[] = [
  { kind: 'grass', label: '草地', isWaypoint: false, isPlayZone: true, blocksRoute: false, defaultW: 40, defaultH: 40 },
  { kind: 'lake', label: '湖泊', isWaypoint: false, isPlayZone: false, blocksRoute: true, defaultW: 100, defaultH: 70 },
  { kind: 'river', label: '河流', isWaypoint: false, isPlayZone: false, blocksRoute: true, defaultW: 120, defaultH: 40 },
  { kind: 'mountain', label: '山', isWaypoint: false, isPlayZone: false, blocksRoute: true, defaultW: 80, defaultH: 60 },
  { kind: 'forest', label: '森林', isWaypoint: true, isPlayZone: true, blocksRoute: true, defaultW: 80, defaultH: 60 },
  { kind: 'village', label: '村庄', isWaypoint: true, isPlayZone: true, blocksRoute: true, defaultW: 90, defaultH: 60 },
  { kind: 'catbed', label: '猫窝', isWaypoint: true, isPlayZone: true, blocksRoute: true, defaultW: 40, defaultH: 40 },
  { kind: 'rock', label: '石头', isWaypoint: true, isPlayZone: true, blocksRoute: true, defaultW: 36, defaultH: 28 },
  { kind: 'sign', label: '木牌', isWaypoint: false, isPlayZone: false, blocksRoute: false, defaultW: 32, defaultH: 32 },
  { kind: 'fishstall', label: '鱼摊', isWaypoint: true, isPlayZone: true, blocksRoute: false, defaultW: 50, defaultH: 40 },
];

const DEF_BY_KIND: Record<string, MapItemDef> = Object.fromEntries(
  [...EDITOR_MAP_ITEMS, ...LEGACY_DEFS].map((d) => [d.kind, d])
);

export function mapItemDef(kind: string): MapItemDef | undefined {
  return DEF_BY_KIND[kind];
}

export function mapItemLabel(kind: string): string {
  return DEF_BY_KIND[kind]?.label ?? kind;
}

export function isWaypointDecor(kind: string): boolean {
  return DEF_BY_KIND[kind]?.isWaypoint === true;
}

export function isPlayZoneDecor(kind: string): boolean {
  return DEF_BY_KIND[kind]?.isPlayZone === true;
}

export function blocksRouteDecor(kind: string): boolean {
  return DEF_BY_KIND[kind]?.blocksRoute === true;
}

export function mapItemAssetUrl(asset: string): string {
  return `https://ziye993.cn:40014/static/share/CatCatCat/media/mapItems/${encodeURIComponent(asset)}`;
}

/** Play duration from current fish (weight). */
export function playDurationSec(fish: number): number {
  const sec = 1.2 + Math.max(0, fish) * 0.04;
  return Math.min(6, Math.max(1.2, sec));
}

/** Speed multiplier from peak extra cats n during one play session → +n%. */
export function speedBoostMultiplier(peakExtraCats: number): number {
  return 1 + Math.max(0, peakExtraCats) / 100;
}
