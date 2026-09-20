import { FINISH, ISLAND, ISLAND_SHAPE } from "./mapData";

export function polarOnLand(deg: number, inset: number) {
  const a = (deg * Math.PI) / 180;
  const r = Math.max(90, ISLAND_SHAPE.sandRadiusAt(a) - inset);
  return { x: ISLAND.cx + Math.cos(a) * r, y: ISLAND.cy + Math.sin(a) * r, deg, inset };
}

export function polarOffshore(deg: number, outset: number) {
  const a = (deg * Math.PI) / 180;
  const r = ISLAND_SHAPE.sandRadiusAt(a) + outset;
  return { x: ISLAND.cx + Math.cos(a) * r, y: ISLAND.cy + Math.sin(a) * r, deg, outset };
}

/** Named places used by both sprite layout and ground paint. */
export const DISTRICTS = {
  plaza: { cx: FINISH.x, cy: FINISH.y, rx: 168, ry: 124 },
  northWild: polarOnLand(-76, 96),
  eastPort: polarOnLand(22, 38),
  southMarket: polarOnLand(188, 228),
  westFarm: polarOnLand(-162, 176),
  innerMarket: polarOnLand(8, 248),
  sakura: [polarOnLand(-148, 208), polarOnLand(-112, 198), polarOnLand(-132, 248)],
  forestHomes: [polarOnLand(214, 202), polarOnLand(188, 248), polarOnLand(-200, 228)],
  manor: [polarOnLand(-38, 218), polarOnLand(48, 206)],
  rooms: {
    northGarden: polarOnLand(-88, 300),
    northPond: polarOnLand(-62, 338),
    eastPicnic: polarOnLand(12, 276),
    eastGrove: polarOnLand(38, 238),
    southLawn: polarOnLand(92, 268),
    southPond: polarOnLand(112, 308),
    westGarden: polarOnLand(-128, 300),
  },
  groves: [
    { ...polarOnLand(-92, 148), dense: true, seed: 3 },
    { ...polarOnLand(92, 152), dense: true, seed: 6 },
    { ...polarOnLand(-212, 188), dense: false, seed: 12 },
    { ...polarOnLand(148, 248), dense: false, seed: 15 },
  ],
  landmarks: {
    windmill: polarOffshore(-28, 58),
    lighthouse: polarOffshore(10, 68),
    beacon: polarOffshore(158, 90),
    bird: polarOffshore(72, 98),
    granary: polarOffshore(-202, 74),
    farm: polarOffshore(-152, 84),
    market: polarOffshore(204, 72),
  },
};
