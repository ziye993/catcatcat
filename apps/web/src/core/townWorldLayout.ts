import { FINISH, ISLAND, ISLAND_SHAPE, SPAWNS } from "./mapData";
import { DISTRICTS, polarOnLand, polarOffshore } from "./townDistricts";
import { ATLAS_SIZE, spriteBox, type TownSprite } from "./townSprites";
import { ARTERIAL_CUBICS, LANE_CUBICS, roadPoint } from "./townWorldRoads";

type PlacedSprite = TownSprite & { uid: string };
type PlaceOpts = { flip?: boolean; rotate?: number; skipClamp?: boolean; tint?: string };

const WATER_IDS = /^(island-|pier|boat|reef|water-|coast)/;
const TINTS = {
  warm: "#ffe6d2",
  cool: "#e4eedc",
  rose: "#f2c4d4",
  gold: "#f0e0b8",
};

export function buildWorldSprites(): PlacedSprite[] {
  const scenery: PlacedSprite[] = [];
  const occupied: { x: number; y: number; r: number }[] = [];

  const place = (id: string, cx: number, footY: number, width: number, opts: PlaceOpts = {}) => {
    const native = ATLAS_SIZE[id];
    if (!native) return;
    if (!opts.skipClamp && !WATER_IDS.test(id)) {
      const angle = Math.atan2(footY - ISLAND.cy, cx - ISLAND.cx);
      const distance = Math.hypot(cx - ISLAND.cx, footY - ISLAND.cy);
      const limit = ISLAND_SHAPE.sandRadiusAt(angle) - 70;
      if (distance > limit) {
        cx = ISLAND.cx + Math.cos(angle) * limit;
        footY = ISLAND.cy + Math.sin(angle) * limit;
      }
    }
    const height = (width * native.h) / native.w;
    scenery.push({
      uid: `w13-${scenery.length}-${id}`,
      id,
      x: cx - width / 2,
      y: footY - height,
      width,
      flip: opts.flip,
      rotate: opts.rotate,
      tint: opts.tint,
    });
    occupied.push({ x: cx, y: footY, r: width * 0.34 });
  };

  const clear = (x: number, y: number, r: number) =>
    !occupied.some((item) => Math.hypot(item.x - x, item.y - y) < item.r + r);

  const yard = (cx: number, cy: number, seed: number) => {
    place("fence-bit", cx - 18, cy + 30, 58 + (seed % 8));
    place("fence-bit", cx + 36, cy + 34, 50, { flip: true });
    place("lamp", cx - 28, cy + 6, 34);
    place("bench", cx + 16, cy + 36, 46, { flip: seed % 2 === 0 });
    if (seed % 2 === 0) place("crates", cx - 62, cy + 28, 36, { flip: true });
    else place("signboard", cx + 70, cy + 22, 38);
  };

  const sakuraHome = (cx: number, cy: number, seed: number) => {
    const houses = ["house-cat", "house-cafe", "shop"] as const;
    place(houses[seed % houses.length], cx - 8, cy, 102 + (seed % 12), {
      flip: seed % 2 === 0,
      tint: seed % 2 === 0 ? TINTS.warm : TINTS.rose,
    });
    place("bushes", cx + 10, cy + 16, 88, { tint: TINTS.rose, flip: seed % 2 === 1 });
    place("tree-round", cx - 78, cy - 6, 38 + (seed % 6), { tint: TINTS.rose, flip: true });
    place("tree-round", cx + 84, cy - 12, 34, { tint: TINTS.rose });
    place("bushes", cx - 48, cy + 22, 64, { tint: TINTS.rose });
    yard(cx, cy, seed);
  };

  const forestHome = (cx: number, cy: number, seed: number) => {
    place(seed % 2 === 0 ? "house-granary" : "house-cat", cx, cy, 96 + (seed % 10), {
      flip: seed % 2 === 1,
      tint: TINTS.cool,
    });
    place("tree-pine", cx - 72, cy - 8, 42, { flip: seed % 2 === 0 });
    place("tree-pine", cx + 78, cy - 14, 38, { flip: true });
    place("trees", cx + 8, cy - 28, 78, { tint: TINTS.cool });
    place("bushes", cx - 20, cy + 20, 80);
    place("fence", cx + 6, cy + 38, 70);
    yard(cx, cy, seed + 3);
  };

  const manorHome = (cx: number, cy: number, seed: number) => {
    place("house-cafe", cx - 10, cy - 8, 128, { tint: seed % 2 ? TINTS.warm : TINTS.gold, flip: seed % 2 === 0 });
    place("house-cat", cx + 86, cy + 18, 88, { tint: TINTS.gold, flip: true });
    place("fence", cx - 8, cy + 42, 86);
    place("lamp", cx - 54, cy + 8, 40);
    place("lamp", cx + 58, cy + 4, 38);
    place("bench", cx + 18, cy + 40, 52);
    place("bushes", cx - 70, cy + 16, 72, { tint: TINTS.gold });
    place("tree-round", cx + 120, cy - 10, 36, { tint: TINTS.gold });
    place("signboard", cx - 88, cy + 22, 40);
  };

  const grove = (cx: number, cy: number, seed: number, dense = true) => {
    const count = dense ? 7 : 4;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + seed * 0.4;
      const r = 14 + (i % 4) * 16;
      const kinds = ["tree-round", "tree-pine", "trees", "bushes"] as const;
      const id = kinds[(i + seed) % kinds.length];
      place(id, cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.7, id === "trees" || id === "bushes" ? 68 : 36 + (i % 5) * 4, {
        flip: i % 2 === 0,
        tint: seed % 2 === 0 ? TINTS.cool : undefined,
      });
    }
    if (dense) place("rocks", cx + 24, cy + 22, 50);
  };

  const plaza = DISTRICTS.plaza;
  place("nest", plaza.cx + 2, plaza.cy + 22, 220);
  place("flags", plaza.cx - 78, plaza.cy - 18, 96);
  place("flags", plaza.cx + 86, plaza.cy - 10, 92, { flip: true });
  place("flags", plaza.cx - 20, plaza.cy - 64, 80);
  place("signs", plaza.cx + 8, plaza.cy + 56, 64);
  place("stall", plaza.cx - 118, plaza.cy + 28, 62);
  place("stall", plaza.cx + 122, plaza.cy + 36, 58, { flip: true });
  place("stall", plaza.cx - 52, plaza.cy + 78, 54, { flip: true });
  place("stall", plaza.cx + 58, plaza.cy + 82, 52);
  place("lamp", plaza.cx - 64, plaza.cy - 36, 46);
  place("lamp", plaza.cx + 70, plaza.cy - 30, 44);
  place("lamp", plaza.cx - 132, plaza.cy + 8, 40);
  place("lamp", plaza.cx + 138, plaza.cy + 12, 40);
  place("bench", plaza.cx - 102, plaza.cy + 70, 56);
  place("bench", plaza.cx + 108, plaza.cy + 66, 54, { flip: true });
  place("crates", plaza.cx - 86, plaza.cy + 48, 40);
  place("crates", plaza.cx + 90, plaza.cy + 52, 36, { flip: true });
  place("cat", plaza.cx - 36, plaza.cy + 44, 34);
  place("cat", plaza.cx + 48, plaza.cy + 50, 32, { flip: true });
  place("cat", plaza.cx + 14, plaza.cy + 86, 30);
  place("house-cafe", plaza.cx - 210, plaza.cy + 8, 124, { tint: TINTS.warm });
  place("shop", plaza.cx + 216, plaza.cy + 2, 118, { flip: true, tint: TINTS.gold });
  place("house-cat", plaza.cx + 12, plaza.cy - 132, 108, { tint: TINTS.rose });
  place("house-granary", plaza.cx - 18, plaza.cy + 148, 104, { flip: true, tint: TINTS.cool });
  place("bushes", plaza.cx - 28, plaza.cy + 96, 90, { tint: TINTS.rose });
  place("bushes", plaza.cx + 42, plaza.cy + 92, 84, { flip: true });
  place("tree-round", plaza.cx - 168, plaza.cy - 48, 40, { tint: TINTS.rose });
  place("tree-pine", plaza.cx + 176, plaza.cy - 42, 38, { flip: true });

  DISTRICTS.sakura.forEach((p, i) => sakuraHome(p.x, p.y, i + 2));
  DISTRICTS.forestHomes.forEach((p, i) => forestHome(p.x, p.y, i + 5));
  DISTRICTS.manor.forEach((p, i) => manorHome(p.x, p.y, i + 8));

  place("stall", DISTRICTS.innerMarket.x - 30, DISTRICTS.innerMarket.y, 60, { tint: TINTS.gold });
  place("stall", DISTRICTS.innerMarket.x + 28, DISTRICTS.innerMarket.y + 12, 56, { flip: true });
  place("shop", DISTRICTS.innerMarket.x + 4, DISTRICTS.innerMarket.y - 32, 88, { tint: TINTS.warm });
  place("crates", DISTRICTS.innerMarket.x - 8, DISTRICTS.innerMarket.y + 28, 40);
  place("flags", DISTRICTS.innerMarket.x + 10, DISTRICTS.innerMarket.y - 6, 66);
  place("cat", DISTRICTS.innerMarket.x + 40, DISTRICTS.innerMarket.y + 24, 28);

  place("stall", DISTRICTS.southMarket.x - 34, DISTRICTS.southMarket.y, 62, { flip: true });
  place("stall", DISTRICTS.southMarket.x + 32, DISTRICTS.southMarket.y + 14, 58);
  place("shop", DISTRICTS.southMarket.x + 2, DISTRICTS.southMarket.y - 30, 90, { tint: TINTS.cool });
  place("signboard", DISTRICTS.southMarket.x - 60, DISTRICTS.southMarket.y + 8, 42);
  place("crates", DISTRICTS.southMarket.x + 54, DISTRICTS.southMarket.y + 30, 36, { flip: true });
  place("island-market", DISTRICTS.landmarks.market.x, DISTRICTS.landmarks.market.y, 168, { skipClamp: true });

  const farm = DISTRICTS.westFarm;
  place("farm-plot", farm.x + 46, farm.y + 18, 118);
  place("farm-plot", farm.x - 22, farm.y + 58, 92, { flip: true });
  place("farm-plot", farm.x + 28, farm.y + 78, 86);
  place("house-granary", farm.x - 78, farm.y + 12, 92, { flip: true, tint: TINTS.gold });
  place("fence", farm.x + 12, farm.y + 52, 78);
  place("crates", farm.x + 74, farm.y + 40, 40);
  place("lamp", farm.x - 28, farm.y + 8, 36);

  DISTRICTS.groves.forEach((g) => grove(g.x, g.y, g.seed, g.dense));

  const rooms = DISTRICTS.rooms;
  grove(rooms.eastGrove.x, rooms.eastGrove.y, 41, true);
  place("bench", rooms.eastPicnic.x - 18, rooms.eastPicnic.y + 12, 50);
  place("bench", rooms.eastPicnic.x + 28, rooms.eastPicnic.y + 18, 46, { flip: true });
  place("lamp", rooms.eastPicnic.x + 6, rooms.eastPicnic.y - 8, 36);
  place("bushes", rooms.eastPicnic.x - 40, rooms.eastPicnic.y + 6, 72, { tint: TINTS.gold });
  place("cat", rooms.eastPicnic.x + 8, rooms.eastPicnic.y + 22, 28);
  place("rocks", rooms.northPond.x + 36, rooms.northPond.y + 16, 56);
  place("bushes", rooms.northPond.x - 34, rooms.northPond.y + 10, 70);
  place("rocks", rooms.southPond.x - 30, rooms.southPond.y + 14, 52, { flip: true });
  place("bushes", rooms.southPond.x + 32, rooms.southPond.y + 8, 68);
  place("bench", rooms.northGarden.x - 24, rooms.northGarden.y + 16, 48);
  place("lamp", rooms.northGarden.x + 22, rooms.northGarden.y + 4, 34);
  place("bushes", rooms.northGarden.x + 8, rooms.northGarden.y - 10, 86, { tint: TINTS.rose });
  place("bushes", rooms.westGarden.x, rooms.westGarden.y + 8, 80, { tint: TINTS.rose });
  place("bench", rooms.westGarden.x + 18, rooms.westGarden.y + 20, 44);
  place("crates", rooms.southLawn.x - 16, rooms.southLawn.y + 10, 38);
  place("fence-bit", rooms.southLawn.x + 20, rooms.southLawn.y + 18, 54);
  place("lamp", rooms.southLawn.x + 4, rooms.southLawn.y - 6, 34);
  place("signboard", rooms.southLawn.x + 40, rooms.southLawn.y + 8, 36);

  [...ARTERIAL_CUBICS, ...LANE_CUBICS].forEach((d, road) => {
    [0.28, 0.5, 0.72].forEach((t, i) => {
      const p = roadPoint(d, t);
      if (Math.hypot(p.x - plaza.cx, p.y - plaza.cy) < 170) return;
      if (!clear(p.x, p.y, 26)) return;
      const kinds = ["lamp", "signboard", "bushes", "tree-round", "fence-bit", "crates"] as const;
      const id = kinds[(road * 2 + i) % kinds.length];
      const prev = roadPoint(d, Math.max(0, t - 0.05));
      const dx = p.x - prev.x;
      const dy = p.y - prev.y;
      const len = Math.hypot(dx, dy) || 1;
      const side = i % 2 === 0 ? 22 : -24;
      place(id, p.x - (dy / len) * side, p.y + (dx / len) * side, id === "bushes" ? 74 : 34 + ((road + i) % 8), {
        flip: (road + i) % 2 === 0,
      });
    });
  });

  place("island-windmill", DISTRICTS.landmarks.windmill.x, DISTRICTS.landmarks.windmill.y, 152, { skipClamp: true });
  place("island-lighthouse", DISTRICTS.landmarks.lighthouse.x, DISTRICTS.landmarks.lighthouse.y, 146, { skipClamp: true });
  place("mine", DISTRICTS.northWild.x + 8, DISTRICTS.northWild.y + 8, 122);
  place("mountains", DISTRICTS.northWild.x - 10, DISTRICTS.northWild.y - 36, 176);
  place("island-beacon", DISTRICTS.landmarks.beacon.x, DISTRICTS.landmarks.beacon.y, 120, { skipClamp: true });
  place("island-bird", DISTRICTS.landmarks.bird.x, DISTRICTS.landmarks.bird.y, 104, { skipClamp: true });
  place("island-granary", DISTRICTS.landmarks.granary.x, DISTRICTS.landmarks.granary.y, 158, { skipClamp: true });
  place("island-farm", DISTRICTS.landmarks.farm.x, DISTRICTS.landmarks.farm.y, 166, { skipClamp: true });

  const port = DISTRICTS.eastPort;
  place("pier", port.x + 18, port.y + 8, 154, { skipClamp: true });
  place("boat", port.x - 64, port.y + 40, 96, { flip: true, skipClamp: true });
  place("boat", port.x + 70, port.y + 52, 78, { skipClamp: true });
  place("crates", port.x + 40, port.y + 16, 46);
  place("crates", port.x + 18, port.y + 32, 36, { flip: true });
  place("crates", port.x - 8, port.y + 24, 32);
  place("lamp", port.x - 16, port.y - 6, 42);
  place("flags", port.x + 8, port.y - 28, 66);
  place("signboard", port.x + 56, port.y - 4, 40);
  place("reef", polarOnLand(48, 10).x, polarOnLand(48, 10).y, 80, { skipClamp: true });
  place("rocks", port.x + 70, port.y + 36, 58);
  place("cat", port.x + 12, port.y + 20, 28);
  place("stall", port.x - 40, port.y - 8, 54);
  place("fence-bit", port.x + 28, port.y + 44, 48);
  place("bushes", port.x - 88, port.y + 8, 76);
  place("lamp", port.x + 88, port.y + 6, 38);

  grove(polarOnLand(-8, 268).x, polarOnLand(-8, 268).y, 44, false);
  grove(polarOnLand(58, 288).x, polarOnLand(58, 288).y, 47, false);
  grove(polarOnLand(155, 286).x, polarOnLand(155, 286).y, 50, true);
  place("farm-plot", polarOnLand(-175, 250).x, polarOnLand(-175, 250).y, 96);
  place("bushes", polarOnLand(8, 228).x, polarOnLand(8, 228).y, 82, { tint: TINTS.gold });
  place("rocks", polarOnLand(70, 218).x, polarOnLand(70, 218).y, 54);
  place("bench", polarOnLand(-50, 248).x, polarOnLand(-50, 248).y, 46);

  for (let i = 0; i < 22; i++) {
    const a = -170 + i * 16;
    const p = polarOnLand(a, 108 + (i % 4) * 16);
    if (Math.hypot(p.x - plaza.cx, p.y - plaza.cy) < 210) continue;
    if (!clear(p.x, p.y, 26)) continue;
    const id = i % 3 === 0 ? "tree-pine" : i % 3 === 1 ? "trees" : "tree-round";
    place(id, p.x, p.y, id === "trees" ? 66 : 36 + (i % 4) * 4, { flip: i % 2 === 0 });
  }

  for (let i = 0; i < 10; i++) {
    const a = -40 + i * 28;
    const p = polarOnLand(a, 12 + (i % 3) * 10);
    place(i % 2 === 0 ? "rocks" : "reef", p.x, p.y, i % 2 === 0 ? 58 : 42, { skipClamp: true });
  }
  for (let i = 0; i < 6; i++) {
    const a = 140 + i * 22;
    const p = polarOnLand(a, 8 + (i % 2) * 14);
    place(i % 2 === 0 ? "rocks" : "coast", p.x, p.y, i % 2 === 0 ? 50 : 72, { skipClamp: true });
  }

  place("bridge-wood", polarOnLand(208, 240).x, polarOnLand(208, 240).y, 98);
  place("bridge-stone", polarOnLand(-18, 268).x, polarOnLand(-18, 268).y, 104);

  const reefA = polarOffshore(100, 36);
  const reefB = polarOffshore(-50, 42);
  const reefC = polarOffshore(168, 28);
  place("water-a", reefA.x, reefA.y, 210, { skipClamp: true });
  place("water-b", reefB.x, reefB.y, 150, { skipClamp: true });
  place("water-b", reefC.x, reefC.y, 120, { skipClamp: true });

  scenery.sort((a, b) => spriteBox(a).y + spriteBox(a).height - (spriteBox(b).y + spriteBox(b).height));

  const startWidth = 26;
  const startHeight = (startWidth * ATLAS_SIZE.start.h) / ATLAS_SIZE.start.w;
  const starts: PlacedSprite[] = SPAWNS.map((spawn, index) => ({
    uid: `v5-start-${index}`,
    id: "start",
    x: spawn.x - startWidth / 2,
    y: spawn.y - startHeight * 0.72,
    width: startWidth,
  }));
  const finishWidth = 64;
  const finishHeight = (finishWidth * ATLAS_SIZE.finish.h) / ATLAS_SIZE.finish.w;
  const finish: PlacedSprite = {
    uid: "v5-finish",
    id: "finish",
    x: FINISH.x - finishWidth / 2,
    y: FINISH.y - finishHeight * 0.58,
    width: finishWidth,
  };
  return [...scenery, ...starts, finish];
}
