/**
 * Playable town/map engine ported from sibling `cat-core` (`src/game`).
 * Keep these files close to upstream so later features (arrange, atlas, idle) can drop in.
 */
export { createTownScene, world, type TownScene } from './townScene';
export {
  MAP_WIDTH,
  MAP_HEIGHT,
  TERRAIN_BOUNDS,
  GAME_CONFIG,
  OBSTACLES,
  SPAWN_HIT_RADIUS,
  type Point,
  type SpawnPoint,
} from './mapData';
export { useTownLayout, parseTownLayout, type TownLayout } from './townLayout';
export { CatMarker } from './CatMarker';
export { TownMapBase, TownSpritesLayer, RiverStroke, PlacedSpriteArt, RiverDraftStroke } from './TownMapArt';
export { pointsToPath, simplifyPath, pointBlocked, segmentBlocked, distance, polylineLength } from './geometry';
export { FinishMark, FishMark } from './marks';
