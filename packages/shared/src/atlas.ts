/** Don't Starve-style 8 facing directions (degrees, 0 = up / north). */
export const FACING_8 = [0, 45, 90, 135, 180, 225, 270, 315] as const;
export type FacingDeg = (typeof FACING_8)[number];

export const FACING_8_LABELS: Record<FacingDeg, string> = {
  0: '上',
  45: '右上',
  90: '右',
  135: '右下',
  180: '下（正视）',
  225: '左下',
  270: '左',
  315: '左上',
};

export type AtlasCategory = 'building' | 'foundation' | 'character' | 'route';

export const ATLAS_CATEGORY_LABELS: Record<AtlasCategory, string> = {
  building: '建筑',
  /** 区域图层：命名 + 颜色轮廓，无动画无交互（如雪山区域） */
  foundation: '地基元素',
  character: '角色',
  route: '线路',
};

export const ATLAS_CATEGORIES: AtlasCategory[] = [
  'building',
  'foundation',
  'character',
  'route',
];

/** Building fixed slots — idle remains in data for older entries; the editor no longer exposes it. */
export const BUILDING_FIXED_ANIMS = ['idle'] as const;
export type BuildingFixedAnim = (typeof BUILDING_FIXED_ANIMS)[number];

/** Character tabs that keep their own editor sections. */
export const CHARACTER_STATE_ANIMS = [
  'select_background',
  'select_subject',
  'idle',
  'entrance',
  'land_move',
  'ocean_move',
  'swim',
  'boat_move',
] as const;
export type CharacterStateAnim = (typeof CHARACTER_STATE_ANIMS)[number];

/** Four locomotion / vehicle states used by 载具更换动画. */
export const VEHICLE_MODES = ['run', 'plane', 'swim', 'boat'] as const;
export type VehicleMode = (typeof VEHICLE_MODES)[number];

export const VEHICLE_MODE_LABELS: Record<VehicleMode, string> = {
  run: '奔跑',
  plane: '飞机',
  swim: '游泳',
  boat: '船',
};

/** Directed pairs of the four vehicle modes (12 slots). */
export const VEHICLE_TRANSITION_ANIMS = [
  'run_to_plane',
  'plane_to_run',
  'run_to_swim',
  'swim_to_run',
  'run_to_boat',
  'boat_to_run',
  'plane_to_swim',
  'swim_to_plane',
  'plane_to_boat',
  'boat_to_plane',
  'swim_to_boat',
  'boat_to_swim',
] as const;
export type VehicleTransitionAnim = (typeof VEHICLE_TRANSITION_ANIMS)[number];

export const VEHICLE_TRANSITION_LABELS: Record<VehicleTransitionAnim, string> = {
  run_to_plane: '奔跑→飞机',
  plane_to_run: '飞机→奔跑',
  run_to_swim: '奔跑→游泳',
  swim_to_run: '游泳→奔跑',
  run_to_boat: '奔跑→船',
  boat_to_run: '船→奔跑',
  plane_to_swim: '飞机→游泳',
  swim_to_plane: '游泳→飞机',
  plane_to_boat: '飞机→船',
  boat_to_plane: '船→飞机',
  swim_to_boat: '游泳→船',
  boat_to_swim: '船→游泳',
};

/** Old land/ocean transition keys mapped onto 奔跑↔游泳. */
export const LEGACY_FIXED_ANIM_ALIASES: Record<string, VehicleTransitionAnim> = {
  land_to_ocean: 'run_to_swim',
  ocean_to_land: 'swim_to_run',
};

/**
 * Character fixed slots (extensible enum — more keys may be added later).
 * land/ocean/swim plus every vehicle-change pair are gameplay hooks.
 */
export const CHARACTER_FIXED_ANIMS = [
  ...CHARACTER_STATE_ANIMS,
  ...VEHICLE_TRANSITION_ANIMS,
] as const;
export type CharacterFixedAnim = (typeof CHARACTER_FIXED_ANIMS)[number];

export const FIXED_ANIM_LABELS: Record<string, string> = {
  select_background: '选人界面背景',
  select_subject: '选人界面角色主体',
  idle: '待机动画',
  entrance: '入场动画',
  land_move: '奔跑动画',
  ocean_move: '飞机移动动画',
  swim: '游泳动画',
  boat_move: '船舶移动动画',
  land_to_ocean: '陆地→海洋过渡',
  ocean_to_land: '海洋→陆地过渡',
  ...VEHICLE_TRANSITION_LABELS,
};

export function canonicalizeFixedAnimKey(key: string): string {
  return LEGACY_FIXED_ANIM_ALIASES[key] ?? key;
}

/** Copy legacy land/ocean keys onto the new 奔跑↔游泳 slots, then drop the aliases. */
export function canonicalizeFixedAnims(fixedAnims: Record<string, string>): Record<string, string> {
  const next = { ...fixedAnims };
  for (const [legacy, current] of Object.entries(LEGACY_FIXED_ANIM_ALIASES)) {
    if (next[legacy] && !next[current]) next[current] = next[legacy]!;
    delete next[legacy];
  }
  return next;
}

export type AtlasFacingMap = Partial<Record<FacingDeg, string>>;

/** User-defined named animation (e.g. ani-a). Same code on building+character → co-play later. */
export type AtlasCustomAnim = {
  code: string;
  name: string;
  url: string;
};

export type AtlasAssetVersion = {
  url: string;
  relativePath: string;
  filename: string;
  mime: string;
  size: number;
  uploadedAt: string;
};

/** Resource slot -> newest first, at most current + two previous versions. */
export type AtlasAssetVersions = Record<string, AtlasAssetVersion[]>;

export type AtlasEntry = {
  id: string;
  category: AtlasCategory;
  /** Display name */
  name: string;
  /** Logic key (en), unique within category */
  code: string;
  /** Cover / default still (may be empty until art is ready) */
  coverUrl: string;
  /** System rows (foundation/route) cannot be created or deleted; cover can still be replaced. */
  system: boolean;
  sortOrder: number;
  /** Buildings: whether characters can interact */
  canInteract: boolean;
  /** 8-dir stills — building & character */
  facing8: AtlasFacingMap;
  /** 8-dir idle animations (gif/webp/mp4) — building & character */
  facing8Idle: AtlasFacingMap;
  /** 8-dir running frame gifs — character only */
  facing8Move: AtlasFacingMap;
  /** 8-dir plane move frame gifs — character only */
  facing8Ocean: AtlasFacingMap;
  /** 8-dir swim frame gifs — character only */
  facing8Swim: AtlasFacingMap;
  /** 8-dir boat move frame gifs — character only */
  facing8Boat: AtlasFacingMap;
  /** Fixed named slots → url */
  fixedAnims: Record<string, string>;
  /** Extra named animations */
  customAnims: AtlasCustomAnim[];
  assetVersions: AtlasAssetVersions;
  createdAt?: string;
  updatedAt?: string;
};

export type UpsertAtlasEntryRequest = {
  category: AtlasCategory;
  name: string;
  code: string;
  coverUrl?: string;
  canInteract?: boolean;
  facing8?: AtlasFacingMap;
  facing8Idle?: AtlasFacingMap;
  facing8Move?: AtlasFacingMap;
  facing8Ocean?: AtlasFacingMap;
  facing8Swim?: AtlasFacingMap;
  facing8Boat?: AtlasFacingMap;
  fixedAnims?: Record<string, string>;
  customAnims?: AtlasCustomAnim[];
  sortOrder?: number;
  /** Character → heroes extras */
  breed?: string;
  talent?: string;
  speed?: number;
  agility?: number;
  stamina?: number;
  luck?: number;
};

function angleDiff(a: number, b: number) {
  return Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
}

/** Resolve a facing image; if missing, use the nearest filled direction. */
export function resolveFacingUrl(
  facing8: AtlasFacingMap | undefined,
  deg: number,
  fallback?: string,
): string | undefined {
  if (!facing8) return fallback || undefined;
  const filled = FACING_8.filter((d) => Boolean(facing8[d]));
  if (!filled.length) return fallback || undefined;
  const target = ((deg % 360) + 360) % 360;
  let best = filled[0]!;
  let bestD = angleDiff(target, best);
  for (const d of filled) {
    const diff = angleDiff(target, d);
    if (diff < bestD) {
      bestD = diff;
      best = d;
    }
  }
  return facing8[best] || fallback || undefined;
}

/** Prefer directional idle anim, then a single idle slot, then stills / cover. */
export function resolveAtlasDisplayArt(
  entry: {
    facing8Idle?: AtlasFacingMap;
    facing8?: AtlasFacingMap;
    fixedAnims?: Record<string, string>;
    coverUrl?: string;
  },
  deg: number,
): { src?: string; animated: boolean } {
  const idleFacing = resolveFacingUrl(entry.facing8Idle, deg);
  if (idleFacing) return { src: idleFacing, animated: true };
  const idle = entry.fixedAnims?.idle;
  if (idle) return { src: idle, animated: true };
  const still = resolveFacingUrl(entry.facing8, deg, entry.coverUrl) || entry.coverUrl || undefined;
  return { src: still, animated: false };
}

export function isAtlasEditable(category: AtlasCategory): boolean {
  return category === 'building' || category === 'character';
}

/** Foundation / route entries can be opened, but only the cover may be changed. */
export function isAtlasCoverOnly(category: AtlasCategory): boolean {
  return category === 'foundation' || category === 'route';
}

export function canOpenAtlasEntry(category: AtlasCategory): boolean {
  return isAtlasEditable(category) || isAtlasCoverOnly(category);
}

export function fixedAnimKeysFor(category: AtlasCategory): readonly string[] {
  if (category === 'building') return BUILDING_FIXED_ANIMS;
  if (category === 'character') return CHARACTER_FIXED_ANIMS;
  return [];
}
