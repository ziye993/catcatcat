import type { ReactElement } from "react";
import { ISLAND, ISLAND_SHAPE, MAP_HEIGHT, MAP_WIDTH } from "./mapData";
import { DISTRICTS } from "./townDistricts";
import type { Point } from "./geometry";
import { ARTERIAL_CUBICS, LANE_CUBICS, TRAIL_CUBICS, sampleRoad } from "./townWorldRoads";

export type RoadKind = "arterial" | "lane" | "trail";

function hash(seed: number) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function roadHalfWidths(count: number, seed: number, kind: RoadKind) {
    const base = kind === "arterial" ? 22.4 : kind === "lane" ? 9.4 : 4.2;
  const biteChance = kind === "arterial" ? 0.92 : kind === "lane" ? 0.8 : 0.62;
  return Array.from({ length: count }, (_, i) => {
    const t = i / Math.max(1, count - 1);
    const noise = 0.78 + hash(seed + i * 3) * 0.38;
    const bite = hash(seed + i * 11) > biteChance ? (kind === "trail" ? 0.2 : 0.55) : 1;
    const taper = t < 0.12 ? (t / 0.12) ** 1.2 : t > 0.88 ? ((1 - t) / 0.12) ** 1.1 : 1;
    const plaza = kind === "arterial" && t > 0.72 ? 1 + ((t - 0.72) / 0.28) * 0.55 : 1;
    return Math.max(0.35, base * taper * plaza * noise * bite);
  });
}

function jitteredPath(points: Point[], halfWidths: number[], seed: number) {
  const left: Point[] = [];
  const right: Point[] = [];
  for (let i = 0; i < points.length; i++) {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const wobble = (hash(seed + i * 9) - 0.5) * (halfWidths[i] > 8 ? 2.4 : 1.4);
    const radius = Math.max(0.35, halfWidths[i] + wobble);
    left.push({ x: points[i].x - (dy / len) * radius, y: points[i].y + (dx / len) * radius });
    right.push({ x: points[i].x + (dy / len) * radius, y: points[i].y - (dx / len) * radius });
  }
  const ring = [...left, ...right.reverse()];
  return `${ring.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ")} Z`;
}

function offsetPoints(points: Point[], amount: number) {
  return points.map((p, i) => {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    return { x: p.x - (dy / len) * amount, y: p.y + (dx / len) * amount };
  });
}

function OrganicRoad({ d, seed, kind }: { d: string; seed: number; kind: RoadKind }) {
  const points = sampleRoad(d, kind === "arterial" ? 48 : 36);
  const widths = roadHalfWidths(points.length, seed, kind);
  const edge = widths.map((w) => w + (kind === "arterial" ? 5.6 : kind === "lane" ? 3.4 : 2.2));
  const fill = kind === "arterial" ? "#b89a5e" : kind === "lane" ? "#cbb57a" : "#c4b07a";
  const ruts =
    kind === "arterial"
      ? [offsetPoints(points, 4.6), offsetPoints(points, -4.6)].map((pts, i) => (
          <path
            key={`rut${i}`}
            d={jitteredPath(pts, widths.map((w) => Math.max(0.7, w * 0.16)), seed + 20 + i)}
            fill="#b3945e"
            opacity=".55"
          />
        ))
      : null;
  return (
    <g>
      <path d={jitteredPath(points, edge, seed + 4)} fill={kind === "trail" ? "#b7c184" : "#aeb67a"} opacity={kind === "trail" ? 0.45 : 0.7} />
      <path d={jitteredPath(points, widths, seed)} fill={fill} opacity={kind === "trail" ? 0.82 : 1} />
      {ruts}
    </g>
  );
}

function blob(cx: number, cy: number, rx: number, ry: number, fill: string, opacity: number, seed: number) {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2;
    const j = 0.82 + hash(seed + i) * 0.32;
    return `${i === 0 ? "M" : "L"} ${(cx + Math.cos(a) * rx * j).toFixed(1)} ${(cy + Math.sin(a) * ry * j).toFixed(1)}`;
  });
  return <path key={seed} d={`${pts.join(" ")} Z`} fill={fill} opacity={opacity} />;
}

function pavers(cx: number, cy: number, angle: number, count: number, seed: number) {
  const bits: ReactElement[] = [];
  for (let i = 0; i < count; i++) {
    const x = cx + Math.cos(angle) * (10 + i * 11);
    const y = cy + Math.sin(angle) * (8 + i * 8);
    bits.push(
      <rect
        key={`${seed}-${i}`}
        x={x - 5}
        y={y - 3.2}
        width={10 + hash(seed + i) * 2}
        height={6.2}
        rx={1.1}
        fill={hash(seed + i) > 0.5 ? "#d4cba8" : "#c6bb96"}
        stroke="#b3a888"
        strokeWidth=".45"
        opacity=".88"
        transform={`rotate(${(angle * 180) / Math.PI + hash(seed + i) * 8 - 4} ${x} ${y})`}
      />,
    );
  }
  return bits;
}

function HouseYards() {
  const yards: ReactElement[] = [];
  const clusters = [
    ...DISTRICTS.sakura.map((p) => ({ ...p, theme: "sakura" as const })),
    ...DISTRICTS.forestHomes.map((p) => ({ ...p, theme: "forest" as const })),
    ...DISTRICTS.manor.map((p) => ({ ...p, theme: "manor" as const })),
  ];
  clusters.forEach((p, i) => {
    const dirt = p.theme === "manor" ? "#d2c197" : p.theme === "sakura" ? "#d4c48a" : "#c4b07a";
    yards.push(blob(p.x, p.y + 10, p.theme === "manor" ? 88 : 58, 34, dirt, 0.42, 200 + i));
    yards.push(
      <g key={`path${i}`}>{pavers(p.x - 6, p.y + 18, 1.15 + hash(i) * 0.4, 5, 300 + i)}</g>,
    );
    if (p.theme === "sakura") {
      yards.push(blob(p.x + 22, p.y - 8, 28, 18, "#e8b7c6", 0.22, 400 + i));
      yards.push(blob(p.x - 26, p.y + 6, 22, 14, "#e8b7c6", 0.18, 410 + i));
    }
    if (p.theme === "forest") {
      yards.push(blob(p.x, p.y - 6, 48, 30, "#6f7d52", 0.2, 420 + i));
    }
  });
  return <g>{yards}</g>;
}

function RegionalMeadows() {
  const rooms = DISTRICTS.rooms;
  return (
    <g>
      {DISTRICTS.groves.map((g, i) => blob(g.x, g.y, g.dense ? 92 : 64, g.dense ? 68 : 46, "#6f7d52", g.dense ? 0.26 : 0.16, 20 + i))}
      {DISTRICTS.sakura.map((p, i) => blob(p.x, p.y, 86, 58, "#e3c3b0", 0.28, 40 + i))}
      {DISTRICTS.forestHomes.map((p, i) => blob(p.x, p.y, 82, 56, "#7a8758", 0.24, 50 + i))}
      {DISTRICTS.manor.map((p, i) => blob(p.x, p.y, 110, 72, "#c9c58a", 0.26, 60 + i))}
      {blob(DISTRICTS.westFarm.x, DISTRICTS.westFarm.y, 118, 78, "#cbb57a", 0.34, 8)}
      {blob(DISTRICTS.southMarket.x, DISTRICTS.southMarket.y, 96, 64, "#b7a56d", 0.22, 9)}
      {blob(DISTRICTS.innerMarket.x, DISTRICTS.innerMarket.y, 78, 52, "#b7a56d", 0.18, 10)}
      {blob(DISTRICTS.eastPort.x, DISTRICTS.eastPort.y, 96, 62, "#d2c197", 0.36, 11)}
      {blob(DISTRICTS.northWild.x, DISTRICTS.northWild.y, 118, 78, "#8a9468", 0.22, 12)}
      {blob(rooms.northGarden.x, rooms.northGarden.y, 78, 52, "#d7c07a", 0.3, 70)}
      {blob(rooms.northGarden.x + 18, rooms.northGarden.y - 8, 36, 24, "#e8b7c6", 0.28, 71)}
      {blob(rooms.eastPicnic.x, rooms.eastPicnic.y, 70, 48, "#cfc9a0", 0.32, 72)}
      {blob(rooms.eastGrove.x, rooms.eastGrove.y, 74, 50, "#6f7d52", 0.24, 73)}
      {blob(rooms.southLawn.x, rooms.southLawn.y, 80, 52, "#c9c58a", 0.28, 74)}
      {blob(rooms.westGarden.x, rooms.westGarden.y, 64, 44, "#e3c3b0", 0.26, 75)}
      {polarBlob(-8, 260, 72, 48, "#d7c07a", 0.22, 90)}
      {polarBlob(8, 220, 68, 46, "#c9c58a", 0.2, 91)}
      {polarBlob(55, 280, 70, 48, "#8ea06a", 0.18, 92)}
      {polarBlob(155, 290, 76, 52, "#7a8758", 0.2, 93)}
      {polarBlob(-175, 260, 80, 54, "#cbb57a", 0.24, 94)}
      {polarBlob(-50, 250, 64, 44, "#d7c07a", 0.18, 95)}
      {polarBlob(200, 270, 70, 46, "#6f7d52", 0.2, 96)}
      {polarBlob(70, 210, 58, 40, "#cfc9a0", 0.2, 97)}
    </g>
  );
}

function polarBlob(deg: number, inset: number, rx: number, ry: number, fill: string, opacity: number, seed: number) {
  const a = (deg * Math.PI) / 180;
  const r = Math.max(90, ISLAND_SHAPE.sandRadiusAt(a) - inset);
  return blob(ISLAND.cx + Math.cos(a) * r, ISLAND.cy + Math.sin(a) * r, rx, ry, fill, opacity, seed);
}

function DesignedRooms() {
  const rooms = DISTRICTS.rooms;
  const pond = (cx: number, cy: number, seed: number) => (
    <g key={seed}>
      <ellipse cx={cx} cy={cy} rx="42" ry="26" fill="#6a9aaa" />
      <ellipse cx={cx - 6} cy={cy - 4} rx="18" ry="10" fill="#cfe4e8" opacity=".45" />
      <ellipse cx={cx + 22} cy={cy + 8} rx="10" ry="6" fill="#8ea06a" opacity=".7" />
      <ellipse cx={cx - 28} cy={cy + 10} rx="8" ry="5" fill="#cbb992" opacity=".7" />
    </g>
  );
  return (
    <g>
      {pond(rooms.northPond.x, rooms.northPond.y, 1)}
      {pond(rooms.southPond.x, rooms.southPond.y, 2)}
      {blob(rooms.northGarden.x, rooms.northGarden.y + 6, 34, 22, "#c8bf9a", 0.55, 80)}
      <ellipse cx={rooms.northGarden.x} cy={rooms.northGarden.y} rx="16" ry="11" fill="#8fb4c4" opacity=".75" />
      {pavers(rooms.eastPicnic.x - 20, rooms.eastPicnic.y + 8, 0.4, 6, 81)}
      {blob(rooms.southLawn.x, rooms.southLawn.y + 4, 36, 18, "#c4b07a", 0.4, 82)}
      {Array.from({ length: 26 }, (_, i) => {
        const field = i < 13 ? rooms.northGarden : rooms.westGarden;
        const x = field.x + (hash(i * 9) - 0.5) * 70;
        const y = field.y + (hash(i * 7) - 0.5) * 44;
        return <circle key={`fl${i}`} cx={x} cy={y} r={1.6 + hash(i) * 1.4} fill={["#e8a0b4", "#f3d98a", "#f7efe2"][i % 3]} opacity=".85" />;
      })}
    </g>
  );
}

function GroundLitter() {
  const tufts = [];
  const flowers = [];
  const stones = [];
  for (let i = 0; i < 560; i++) {
    const angle = hash(i * 17.3) * Math.PI * 2;
    const dist = 80 + hash(i * 9.1) * (ISLAND_SHAPE.sandRadiusAt(angle) - 120);
    const x = ISLAND.cx + Math.cos(angle) * dist;
    const y = ISLAND.cy + Math.sin(angle) * dist;
    if (!ISLAND_SHAPE.contains(x, y)) continue;
    const nearPlaza = Math.hypot(x - ISLAND.cx, y - ISLAND.cy) < 180;
    const nearCoast = dist > ISLAND_SHAPE.sandRadiusAt(angle) - 140;
    const nearGrove = DISTRICTS.groves.some((g) => Math.hypot(x - g.x, y - g.y) < (g.dense ? 90 : 60));
    tufts.push(
      <path
        key={`g${i}`}
        d={`M ${x - 5} ${y} l ${hash(i + 2) * 3 - 2} ${-6 - hash(i + 3) * 5} M ${x} ${y} l 1 ${-8 - hash(i + 4) * 4} M ${x + 5} ${y} l ${2 + hash(i) * 2} ${-5 - hash(i + 5) * 3}`}
        fill="none"
        stroke={nearGrove ? "#5f6d44" : nearCoast ? "#b7c07e" : nearPlaza ? "#c5c994" : "#8ea06a"}
        strokeWidth={nearGrove ? 2.1 : nearPlaza ? 1.1 : 1.65}
        strokeLinecap="round"
        opacity={nearPlaza ? 0.22 : nearGrove ? 0.5 : 0.38}
      />,
    );
  }
  for (let i = 0; i < 220; i++) {
    const angle = hash(i * 23.7 + 4) * Math.PI * 2;
    const dist = 120 + hash(i * 11) * 320;
    const x = ISLAND.cx + Math.cos(angle) * dist;
    const y = ISLAND.cy + Math.sin(angle) * dist;
    if (!ISLAND_SHAPE.contains(x, y) || Math.hypot(x - ISLAND.cx, y - ISLAND.cy) < 160) continue;
    const color = ["#e8a0b4", "#f3d98a", "#f7efe2", "#d4e8a8"][i % 4];
    flowers.push(<circle key={`f${i}`} cx={x} cy={y} r={1.3 + hash(i) * 1.4} fill={color} opacity=".8" />);
  }
  for (let i = 0; i < 70; i++) {
    const angle = hash(i * 31 + 8) * Math.PI * 2;
    const radius = ISLAND_SHAPE.sandRadiusAt(angle) - 24 - hash(i) * 90;
    const x = ISLAND.cx + Math.cos(angle) * radius;
    const y = ISLAND.cy + Math.sin(angle) * radius;
    stones.push(
      <ellipse
        key={`s${i}`}
        cx={x}
        cy={y}
        rx={3 + hash(i) * 6}
        ry={2 + hash(i + 1) * 3.4}
        fill="#cbb992"
        opacity=".56"
        transform={`rotate(${hash(i + 2) * 50 - 25} ${x} ${y})`}
      />,
    );
  }
  return (
    <g>
      {tufts}
      {flowers}
      {stones}
    </g>
  );
}

function RoadIntrusion() {
  const bits: ReactElement[] = [];
  ARTERIAL_CUBICS.forEach((d, road) => {
    const points = sampleRoad(d, 28);
    points.forEach((p, i) => {
      const t = i / (points.length - 1);
      if (hash(road * 40 + i) < (t < 0.15 || t > 0.85 ? 0.4 : 0.82)) return;
      bits.push(
        <ellipse
          key={`${road}-${i}`}
          cx={p.x + (hash(i + 3) - 0.5) * 14}
          cy={p.y + (hash(i + 7) - 0.5) * 10}
          rx={5 + hash(i) * 8}
          ry={3 + hash(i + 1) * 4}
          fill={t > 0.8 ? "#c5c994" : "#b7c086"}
          opacity=".74"
        />,
      );
    });
  });
  return <g>{bits}</g>;
}

function FinishPlaza() {
  const cx = DISTRICTS.plaza.cx;
  const cy = DISTRICTS.plaza.cy;
  const bricks = [];
  for (let row = -9; row <= 9; row++) {
    for (let col = -12; col <= 12; col++) {
      const x = cx + col * 14.5 + (row % 2) * 7.2;
      const y = cy + row * 10.5;
      const dx = (x - cx) / 168;
      const dy = (y - cy) / 124;
      if (dx * dx + dy * dy > 1) continue;
      if (hash(row * 13 + col * 7) > 0.93) continue;
      bricks.push(
        <rect
          key={`${row}-${col}`}
          x={x - 6.4}
          y={y - 3.9}
          width={12.8 + hash(col) * 2.2}
          height={7}
          rx={1.3}
          fill={hash(row + col) > 0.5 ? "#d4cba8" : "#c6bb96"}
          stroke="#b3a888"
          strokeWidth=".55"
          opacity=".95"
          transform={`rotate(${hash(row * col + 2) * 6 - 3} ${x} ${y})`}
        />,
      );
    }
  }
  const rim = [];
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    rim.push(
      <ellipse
        key={`rim${i}`}
        cx={cx + Math.cos(a) * (166 + hash(i) * 16)}
        cy={cy + Math.sin(a) * (120 + hash(i + 3) * 12)}
        rx={8 + hash(i) * 7}
        ry={5 + hash(i + 1) * 3.6}
        fill="#8ea06a"
        opacity=".7"
      />,
    );
  }
  return (
    <g>
      <ellipse cx={cx} cy={cy} rx="176" ry="130" fill="#c8bf9a" opacity=".78" />
      {bricks}
      {rim}
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
        const a = -Math.PI / 2 + i * (Math.PI / 4) + 0.1;
        return (
          <ellipse
            key={`bed${i}`}
            cx={cx + Math.cos(a) * 132}
            cy={cy + Math.sin(a) * 96}
            rx="22"
            ry="14"
            fill="#7d8c58"
            opacity=".72"
          />
        );
      })}
      <ellipse cx={cx} cy={cy + 10} rx="58" ry="40" fill="#9aa36c" opacity=".5" />
      <ellipse cx={cx} cy={cy + 6} rx="46" ry="32" fill="#d8c9a0" />
      <ellipse cx={cx} cy={cy + 2} rx="34" ry="24" fill="#8fb4c4" />
      <ellipse cx={cx - 8} cy={cy - 4} rx="14" ry="8" fill="#dfeef0" opacity=".55" />
      <ellipse cx={cx} cy={cy + 2} rx="11" ry="8" fill="#6a9aaa" />
    </g>
  );
}

export function TownWorldPaint() {
  return (
    <g>
      <RegionalMeadows />
      <rect width={MAP_WIDTH} height={MAP_HEIGHT} fill="url(#ground-hatching)" />
      <HouseYards />
      <DesignedRooms />
      {TRAIL_CUBICS.map((d, i) => (
        <OrganicRoad key={`t${i}`} d={d} seed={i * 17 + 3} kind="trail" />
      ))}
      {LANE_CUBICS.map((d, i) => (
        <OrganicRoad key={`l${i}`} d={d} seed={i * 31 + 80} kind="lane" />
      ))}
      {ARTERIAL_CUBICS.map((d, i) => (
        <OrganicRoad key={`a${i}`} d={d} seed={i * 19 + 5} kind="arterial" />
      ))}
      <RoadIntrusion />
      <GroundLitter />
      <FinishPlaza />
    </g>
  );
}
