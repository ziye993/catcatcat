import { cubicPoint } from "./bezier";
import type { Point } from "./geometry";

/** Four arterials: coast → plaza rim. Not a star of eight editor lines. */
export const ARTERIAL_CUBICS = [
  "M 1268 198 C 1218 360 1338 500 1280 568",
  "M 2264 778 C 1968 820 1628 748 1436 724",
  "M 1318 1268 C 1388 1108 1218 940 1280 872",
  "M 318 728 C 588 778 948 748 1124 724",
];

/** District-to-district connectors. They do not all meet at the plaza. */
export const LANE_CUBICS = [
  "M 720 430 C 868 488 980 560 1088 620",
  "M 1688 430 C 1588 510 1508 590 1448 650",
  "M 1688 980 C 1580 930 1488 880 1418 830",
  "M 760 980 C 900 920 1020 850 1128 790",
  "M 980 430 C 1048 500 1128 560 1188 610",
];

/** Thin dirt paths through gardens, groves, and the shore. */
export const TRAIL_CUBICS = [
  "M 1188 430 C 1228 470 1268 510 1248 548",
  "M 1488 560 C 1528 600 1548 650 1518 698",
  "M 1388 880 C 1348 920 1298 950 1268 990",
  "M 1088 860 C 1048 900 1008 930 978 970",
  "M 980 620 C 948 660 918 700 898 748",
  "M 1588 760 C 1628 800 1668 840 1688 888",
];

export function parseCubic(d: string) {
  const n = d.match(/-?\d+(\.\d+)?/g)!.map(Number);
  return {
    p0: { x: n[0], y: n[1] },
    c1: { x: n[2], y: n[3] },
    c2: { x: n[4], y: n[5] },
    p1: { x: n[6], y: n[7] },
  };
}

export function sampleRoad(d: string, steps = 40): Point[] {
  const { p0, c1, c2, p1 } = parseCubic(d);
  return Array.from({ length: steps + 1 }, (_, i) => cubicPoint(p0, c1, c2, p1, i / steps));
}

export function roadPoint(d: string, t: number): Point {
  const { p0, c1, c2, p1 } = parseCubic(d);
  return cubicPoint(p0, c1, c2, p1, t);
}

/** @deprecated kept so older imports fail closed during the rename. */
export const ROAD_CUBICS = ARTERIAL_CUBICS;
export const BRANCH_CUBICS = LANE_CUBICS;
