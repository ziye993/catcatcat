import { PIECE_SIZE } from "./townPieces";
import type { BezierKnot } from './bezier';

/** Native sizes used to place atlas-managed building artwork in the scene. */
export const ATLAS_SIZE: Record<string, { w: number; h: number }> = {
  "island-main": { w: 445, h: 226 },
  "island-farm": { w: 221, h: 204 },
  "island-granary": { w: 212, h: 162 },
  "island-lighthouse": { w: 192, h: 215 },
  "island-windmill": { w: 139, h: 136 },
  mountains: { w: 219, h: 124 },
  rocks: { w: 227, h: 71 },
  "island-plaza": { w: 320, h: 186 },
  "island-market": { w: 238, h: 156 },
  mine: { w: 174, h: 169 },
  "bridge-wood": { w: 134, h: 77 },
  "bridge-stone": { w: 144, h: 89 },
  pier: { w: 174, h: 105 },
  "island-beacon": { w: 133, h: 113 },
  "island-bird": { w: 98, h: 66 },
  "house-cat": { w: 164, h: 124 },
  "house-cafe": { w: 152, h: 103 },
  "house-granary": { w: 136, h: 98 },
  stall: { w: 98, h: 89 },
  shop: { w: 139, h: 93 },
  "farm-plot": { w: 207, h: 105 },
  flags: { w: 140, h: 134 },
  fence: { w: 100, h: 94 },
  "tree-round": { w: 70, h: 65 },
  "tree-pine": { w: 62, h: 62 },
  trees: { w: 146, h: 68 },
  bushes: { w: 200, h: 99 },
  bench: { w: 82, h: 63 },
  lamp: { w: 52, h: 91 },
  crates: { w: 95, h: 65 },
  signboard: { w: 81, h: 96 },
  "fence-bit": { w: 77, h: 74 },
  nest: { w: 80, h: 90 },
  boat: { w: 83, h: 80 },
  "water-a": { w: 209, h: 77 },
  "water-b": { w: 126, h: 63 },
  reef: { w: 91, h: 103 },
  coast: { w: 343, h: 69 },
  signs: { w: 155, h: 129 },
  markers: { w: 140, h: 129 },
  cat: { w: 72, h: 73 },
  finish: { w: 111, h: 108 },
  start: { w: 71, h: 76 },
  "mark-river": { w: 70, h: 87 },
  title: { w: 348, h: 78 },
};

export type TownSprite = {
  contour?: BezierKnot[];
  id: string;
  x: number;
  y: number;
  width: number;
  rotate?: number;
  flip?: boolean;
  tint?: string;
  /** Current URL resolved from the building atlas. */
  src?: string;
  assetAnimated?: boolean;
};

/** Painted icon pieces, back → front, aligned to mapData landmarks. */
export const TOWN_SPRITES: TownSprite[] = [
  { id: "water-a", x: -8, y: 508, width: 268 },
  { id: "water-b", x: -6, y: 688, width: 176 },
  { id: "water-a", x: 1288, y: 768, width: 310 },
  { id: "water-b", x: 1472, y: 628, width: 158 },
  { id: "coast", x: 8, y: 812, width: 420 },
  { id: "reef", x: 1488, y: 798, width: 112 },
  { id: "island-beacon", x: 4, y: 392, width: 158 },
  { id: "island-bird", x: 1456, y: 698, width: 128 },
  { id: "boat", x: 42, y: 772, width: 148 },
  { id: "mountains", x: 972, y: -8, width: 310 },
  { id: "rocks", x: 1148, y: 128, width: 268 },
  { id: "island-main", x: 12, y: 58, width: 540 },
  { id: "island-farm", x: 372, y: 138, width: 300 },
  { id: "island-granary", x: 728, y: 42, width: 268 },
  { id: "mine", x: 988, y: 28, width: 228 },
  { id: "island-lighthouse", x: 1278, y: 18, width: 272 },
  { id: "island-windmill", x: 1148, y: 238, width: 188 },
  { id: "trees", x: 838, y: 248, width: 188 },
  { id: "tree-round", x: 198, y: 158, width: 84 },
  { id: "tree-pine", x: 1218, y: 392, width: 78 },
  { id: "bushes", x: 448, y: 338, width: 186 },
  { id: "tree-round", x: 668, y: 78, width: 78 },
  { id: "tree-pine", x: 958, y: 62, width: 74 },
  { id: "trees", x: 678, y: 148, width: 168 },
  { id: "tree-round", x: 908, y: 158, width: 76 },
  { id: "tree-pine", x: 638, y: 188, width: 70 },
  { id: "bushes", x: 788, y: 198, width: 158 },
  { id: "tree-round", x: 978, y: 268, width: 84 },
  { id: "tree-pine", x: 868, y: 292, width: 72 },
  { id: "trees", x: 918, y: 338, width: 176 },
  { id: "tree-round", x: 1048, y: 298, width: 80 },
  { id: "trees", x: 718, y: 288, width: 156 },
  { id: "bushes", x: 848, y: 348, width: 164 },
  { id: "tree-pine", x: 1348, y: 308, width: 76 },
  { id: "tree-round", x: 1398, y: 358, width: 82 },
  { id: "trees", x: 1168, y: 348, width: 162 },
  { id: "tree-pine", x: 88, y: 268, width: 72 },
  { id: "trees", x: 118, y: 318, width: 162 },
  { id: "tree-round", x: 48, y: 218, width: 78 },
  { id: "tree-pine", x: 36, y: 128, width: 78 },
  { id: "trees", x: 18, y: 148, width: 152 },
  { id: "tree-round", x: 288, y: 228, width: 88 },
  { id: "tree-pine", x: 168, y: 238, width: 76 },
  { id: "trees", x: 188, y: 348, width: 168 },
  { id: "tree-round", x: 268, y: 388, width: 84 },
  { id: "tree-pine", x: 148, y: 408, width: 74 },
  { id: "house-cafe", x: 526, y: 342, width: 172 },
  { id: "island-plaza", x: 608, y: 372, width: 408 },
  { id: "nest", x: 1090, y: 316, width: 96 },
  { id: "island-market", x: 860, y: 448, width: 318 },
  { id: "bridge-wood", x: 428, y: 498, width: 168 },
  { id: "house-cat", x: 249, y: 478, width: 178 },
  { id: "pier", x: 78, y: 575, width: 236 },
  { id: "bridge-stone", x: 552, y: 582, width: 188 },
  { id: "signboard", x: 598, y: 548, width: 78 },
  { id: "crates", x: 298, y: 618, width: 102 },
  { id: "fence-bit", x: 698, y: 618, width: 74 },
  { id: "house-granary", x: 230, y: 712, width: 164 },
  { id: "tree-round", x: 468, y: 438, width: 80 },
  { id: "trees", x: 398, y: 498, width: 158 },
  { id: "bushes", x: 488, y: 528, width: 168 },
  { id: "tree-pine", x: 1048, y: 398, width: 72 },
  { id: "tree-round", x: 1188, y: 318, width: 82 },
  { id: "trees", x: 1218, y: 358, width: 154 },
  { id: "tree-round", x: 1048, y: 438, width: 78 },
  { id: "trees", x: 1310, y: 412, width: 168 },
  { id: "tree-pine", x: 1168, y: 458, width: 82 },
  { id: "tree-round", x: 1348, y: 508, width: 90 },
  { id: "tree-pine", x: 1418, y: 448, width: 74 },
  { id: "trees", x: 1304, y: 548, width: 168 },
  { id: "bushes", x: 1178, y: 518, width: 172 },
  { id: "tree-round", x: 1228, y: 578, width: 86 },
  { id: "tree-round", x: 748, y: 618, width: 82 },
  { id: "trees", x: 798, y: 648, width: 168 },
  { id: "bushes", x: 688, y: 668, width: 158 },
  { id: "tree-pine", x: 868, y: 678, width: 74 },
  { id: "trees", x: 388, y: 668, width: 172 },
  { id: "tree-round", x: 478, y: 718, width: 84 },
  { id: "tree-pine", x: 408, y: 748, width: 76 },
  { id: "bushes", x: 508, y: 758, width: 176 },
  { id: "tree-round", x: 548, y: 698, width: 78 },
  { id: "trees", x: 1032, y: 678, width: 182 },
  { id: "tree-round", x: 1178, y: 698, width: 86 },
  { id: "tree-pine", x: 1072, y: 738, width: 78 },
  { id: "bushes", x: 1138, y: 758, width: 186 },
  { id: "tree-round", x: 1218, y: 658, width: 80 },
  { id: "trees", x: 968, y: 718, width: 164 },
  { id: "bushes", x: 208, y: 448, width: 172 },
  { id: "tree-round", x: 318, y: 418, width: 78 },
  { id: "tree-pine", x: 548, y: 458, width: 72 },
  { id: "bushes", x: 588, y: 488, width: 156 },
  { id: "trees", x: 418, y: 568, width: 168 },
  { id: "tree-round", x: 508, y: 608, width: 82 },
  { id: "tree-pine", x: 438, y: 628, width: 74 },
  { id: "bushes", x: 348, y: 588, width: 162 },
  { id: "trees", x: 1118, y: 578, width: 172 },
  { id: "tree-round", x: 1238, y: 618, width: 86 },
  { id: "tree-pine", x: 1138, y: 638, width: 76 },
  { id: "bushes", x: 1078, y: 608, width: 168 },
  { id: "trees", x: 1198, y: 648, width: 158 },
  { id: "bushes", x: 72, y: 698, width: 176 },
  { id: "tree-round", x: 88, y: 708, width: 80 },
  { id: "trees", x: 248, y: 688, width: 164 },
  { id: "tree-pine", x: 268, y: 748, width: 72 },
  { id: "tree-round", x: 1088, y: 498, width: 84 },
  { id: "trees", x: 1148, y: 528, width: 168 },
  { id: "tree-pine", x: 1358, y: 468, width: 80 },
  { id: "bushes", x: 1098, y: 548, width: 174 },
  { id: "tree-round", x: 1188, y: 588, width: 82 },
];

export function nativeSize(id: string) {
  return ATLAS_SIZE[id] ?? PIECE_SIZE[id];
}

export function spriteBox(sprite: TownSprite) {
  const native = nativeSize(sprite.id);
  const height = native ? (sprite.width * native.h) / native.w : sprite.width;
  return { ...sprite, height, rotate: sprite.rotate ?? 0 };
}

/** Don't Starve-style 8 facing directions. */
export const ROTATE_8 = [0, 45, 90, 135, 180, 225, 270, 315] as const;
export const ROTATE_8_LABELS = ["上", "右上", "右", "右下", "下", "左下", "左", "左上"] as const;

export function wrapAngle(deg: number) {
  return ((deg % 360) + 360) % 360;
}

export function snapRotate8(deg: number) {
  const a = wrapAngle(deg);
  let best: (typeof ROTATE_8)[number] = 0;
  let bestD = 360;
  for (const step of ROTATE_8) {
    const diff = Math.min(Math.abs(a - step), 360 - Math.abs(a - step));
    if (diff < bestD) {
      bestD = diff;
      best = step;
    }
  }
  return best;
}

/** Standing houses/shops and custom atlas buildings. Trees, fences, water and foundation pieces do not. */
export function castsBuildingShadow(id: string) {
  if (id in PIECE_SIZE) return false;
  if (/^(water-|coast|reef|start|finish|farm-plot|island-|bridge-|tree-|fence)/.test(id)) return false;
  if (/^(trees|bushes|rocks|mountains|lamp|bench|crates|flags|signs|signboard|boat|pier|markers|title)$/.test(id)) return false;
  return true;
}

export function spriteCenter(sprite: TownSprite) {
  const box = spriteBox(sprite);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

export function rotateHandlePos(sprite: TownSprite) {
  const box = spriteBox(sprite);
  const center = spriteCenter(sprite);
  const rad = ((box.rotate ?? 0) * Math.PI) / 180;
    const localY = -box.height / 2 - 48;
  return {
    x: center.x - localY * Math.sin(rad),
    y: center.y + localY * Math.cos(rad),
  };
}

export function pointInSprite(point: { x: number; y: number }, sprite: TownSprite) {
  const box = spriteBox(sprite);
  const center = spriteCenter(sprite);
  const rad = (-(box.rotate ?? 0) * Math.PI) / 180;
  const dx = point.x - center.x;
  const dy = point.y - center.y;
  const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
  const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
  return Math.abs(lx) <= box.width / 2 && Math.abs(ly) <= box.height / 2;
}
