#!/usr/bin/env python3
"""
生成圆形地图配置（UpsertMapRequest JSON）。

规则：
- 画布为正方形，可玩区域为内接圆（mapRadius = 边长/2）
- 终点在圆心
- 起点均分在圆周内侧，距边缘 10 个身位（catRadius）
- 补给站 / 装饰物在圆内随机分布（避开起点/终点/彼此过近）
- 装饰物按 --decor-fill：六边形密铺格点占用比例（真实铺满度，非重叠 bbox）
- 小/中/大：人数 10/25/60，补给鱼干总量约 100/300/800

用法：
  python scripts/generate_maps.py
  python scripts/generate_maps.py --count 50 --seed 42 --decor-fill 80
  python scripts/generate_maps.py --decor-fill 60 --out data/maps
"""

from __future__ import annotations

import argparse
import json
import math
import random
from dataclasses import dataclass
from pathlib import Path
from typing import Any

# ---------- 默认玩法参数（与 @catcatcat/shared DEFAULT_MAP_CONFIG 对齐）----------
CAT_RADIUS = 12
BODY_INSET = 10  # 距边缘身位个数
PX_PER_FISH = 20
COLLISION_RADIUS = 24
SUPPLY_RADIUS = 28
FINISH_RADIUS = 32
PLAY_RADIUS = 40
SPAWN_CLEAR = 36  # 起点附近清空半径
FINISH_CLEAR = 80  # 终点附近清空半径
MIN_ELEMENT_GAP = 48
DEFAULT_DECOR_FILL = 45  # 默认装饰填充可玩面积百分比

DECOR_KINDS: list[dict[str, Any]] = [
    {"kind": "tree", "w": 64, "h": 72, "blocks": False},
    {"kind": "tree2", "w": 64, "h": 72, "blocks": False},
    {"kind": "tree3", "w": 64, "h": 72, "blocks": False},
    {"kind": "grove", "w": 80, "h": 64, "blocks": False},
    {"kind": "rock_small", "w": 36, "h": 28, "blocks": False},
    {"kind": "rock_pile", "w": 48, "h": 36, "blocks": False},
    {"kind": "rock_pile2", "w": 48, "h": 36, "blocks": False},
    {"kind": "rock_pile3", "w": 48, "h": 36, "blocks": False},
    {"kind": "rock_big", "w": 72, "h": 56, "blocks": False},
    {"kind": "manor", "w": 90, "h": 70, "blocks": False},
    {"kind": "bridge", "w": 80, "h": 36, "blocks": False},
    {"kind": "fish_rack", "w": 56, "h": 48, "blocks": False},
    {"kind": "nature_gift", "w": 56, "h": 56, "blocks": False},
    {"kind": "stream", "w": 120, "h": 48, "blocks": True},
    {"kind": "pool", "w": 90, "h": 70, "blocks": True},
    {"kind": "flower", "w": 32, "h": 32, "blocks": False},
    {"kind": "flower2", "w": 32, "h": 32, "blocks": False},
    {"kind": "flower3", "w": 32, "h": 32, "blocks": False},
]

SIZE_NAMES = {
    "small": ["暖阳浅滩", "薄荷猫窝", "蒲公英径", "奶茶草坡", "晨露洼地", "软绒沙洲"],
    "medium": ["银杏环廊", "云朵牧场", "橘猫丘陵", "月光芦苇", "蜜糖河谷", "风铃林地"],
    "large": ["星落荒原", "九命高原", "深林王冠", "潮汐峡谷", "永恒草海", "天际猫径"],
}


@dataclass(frozen=True)
class Tier:
    key: str
    label: str
    max_players: int
    total_fish: int
    radius_min: int
    radius_max: int
    supply_count: tuple[int, int]
    initial_fish_base: int
    move_speed: int


TIERS: dict[str, Tier] = {
    "small": Tier(
        key="small",
        label="小",
        max_players=10,
        total_fish=100,
        radius_min=620,
        radius_max=820,
        supply_count=(8, 12),
        initial_fish_base=45,
        move_speed=48,
    ),
    "medium": Tier(
        key="medium",
        label="中",
        max_players=25,
        total_fish=300,
        radius_min=1100,
        radius_max=1450,
        supply_count=(16, 24),
        initial_fish_base=80,
        move_speed=44,
    ),
    "large": Tier(
        key="large",
        label="大",
        max_players=60,
        total_fish=800,
        radius_min=1800,
        radius_max=2400,
        supply_count=(32, 48),
        initial_fish_base=130,
        move_speed=40,
    ),
}


def dist(a: tuple[float, float], b: tuple[float, float]) -> float:
    return math.hypot(a[0] - b[0], a[1] - b[1])


def clamp_int(v: float) -> int:
    return int(round(v))


def split_fish(total: int, n: int, rng: random.Random) -> list[int]:
    """把总鱼干拆成 n 份，每份至少 5，总和接近 total。"""
    if n <= 0:
        return []
    floor = 5
    if total < n * floor:
        floor = max(1, total // n)
    base = [floor] * n
    remain = total - floor * n
    # 用权重随机加到各站
    weights = [rng.random() + 0.15 for _ in range(n)]
    wsum = sum(weights)
    extras = [int(remain * w / wsum) for w in weights]
    for i, e in enumerate(extras):
        base[i] += e
    # 修正舍入误差
    diff = total - sum(base)
    i = 0
    while diff != 0 and n > 0:
        step = 1 if diff > 0 else -1
        if base[i % n] + step >= 1:
            base[i % n] += step
            diff -= step
        i += 1
        if i > n * 20:
            break
    return base


def point_in_disk(
    cx: float,
    cy: float,
    max_r: float,
    min_r: float,
    rng: random.Random,
) -> tuple[float, float]:
    # 面积均匀采样
    r = math.sqrt(rng.uniform(min_r * min_r, max_r * max_r))
    ang = rng.uniform(0, math.tau)
    return cx + r * math.cos(ang), cy + r * math.sin(ang)


def can_place(
    p: tuple[float, float],
    occupied: list[tuple[tuple[float, float], float]],
    radius: float,
) -> bool:
    """occupied 存的是已占圆心半径；新点半径为 radius，需满足圆心距 ≥ r1+r2。"""
    for q, clear in occupied:
        if dist(p, q) < radius + clear:
            return False
    return True


class SpatialHash:
    """圆心+半径占用查询，O(邻格) 代替 O(n)。"""

    def __init__(self, cell: float):
        self.cell = max(8.0, cell)
        self.buckets: dict[tuple[int, int], list[tuple[tuple[float, float], float]]] = {}

    def _key(self, x: float, y: float) -> tuple[int, int]:
        return (int(math.floor(x / self.cell)), int(math.floor(y / self.cell)))

    def insert(self, p: tuple[float, float], radius: float) -> None:
        self.buckets.setdefault(self._key(p[0], p[1]), []).append((p, radius))

    def fits(self, p: tuple[float, float], radius: float) -> bool:
        gx, gy = self._key(p[0], p[1])
        # 邻格范围按可能碰撞半径扩展
        reach = int(math.ceil((radius + self.cell) / self.cell)) + 1
        for ix in range(gx - reach, gx + reach + 1):
            for iy in range(gy - reach, gy + reach + 1):
                for q, clear in self.buckets.get((ix, iy), ()):
                    if dist(p, q) < radius + clear:
                        return False
        return True


def place_random(
    cx: float,
    cy: float,
    play_r: float,
    occupied: list[tuple[tuple[float, float], float]],
    rng: random.Random,
    *,
    min_r: float,
    max_r: float | None = None,
    gap: float = MIN_ELEMENT_GAP,
    tries: int = 80,
    grid: SpatialHash | None = None,
) -> tuple[float, float] | None:
    """gap 表示新元素的占用半径。"""
    outer = play_r if max_r is None else min(play_r, max_r)
    if outer <= min_r + 1:
        return None
    for _ in range(tries):
        p = point_in_disk(cx, cy, outer, min_r, rng)
        ok = grid.fits(p, gap) if grid is not None else can_place(p, occupied, gap)
        if ok:
            return p
    return None


def build_spawns(
    cx: float,
    cy: float,
    map_radius: float,
    count: int,
    rng: random.Random,
) -> list[dict[str, Any]]:
    spawn_r = map_radius - BODY_INSET * CAT_RADIUS
    if spawn_r < map_radius * 0.45:
        spawn_r = map_radius * 0.85
    phase = rng.uniform(0, math.tau)
    spawns = []
    for i in range(count):
        ang = phase + (math.tau * i) / count
        x = cx + spawn_r * math.cos(ang)
        y = cy + spawn_r * math.sin(ang)
        spawns.append({"id": f"s{i + 1}", "x": clamp_int(x), "y": clamp_int(y)})
    return spawns


def build_supplies(
    cx: float,
    cy: float,
    map_radius: float,
    tier: Tier,
    occupied: list[tuple[tuple[float, float], float]],
    rng: random.Random,
    grid: SpatialHash | None = None,
) -> tuple[list[dict[str, Any]], int]:
    n = rng.randint(*tier.supply_count)
    # 总量加一点抖动（约 ±8%）
    jitter = int(tier.total_fish * rng.uniform(-0.08, 0.08))
    total = max(n * 5, tier.total_fish + jitter)
    amounts = split_fish(total, n, rng)

    # 补给不要太贴边/起点环，也不要贴终点
    min_r = FINISH_CLEAR + 40
    max_r = map_radius - BODY_INSET * CAT_RADIUS - 60
    supplies: list[dict[str, Any]] = []
    actual = 0
    for i, fish in enumerate(amounts):
        p = place_random(
            cx, cy, map_radius, occupied, rng, min_r=min_r, max_r=max_r, gap=40, tries=100, grid=grid
        )
        if p is None:
            continue
        occupied.append((p, 40))
        if grid is not None:
            grid.insert(p, 40)
        supplies.append(
            {
                "id": f"sup{i + 1}",
                "x": clamp_int(p[0]),
                "y": clamp_int(p[1]),
                "fish": fish,
                "supplyType": "fish",
            }
        )
        actual += fish
    return supplies, actual


def avg_decor_span() -> float:
    """平均装饰物外接尺寸，用于估算独占占地。"""
    return sum(max(d["w"], d["h"]) for d in DECOR_KINDS) / len(DECOR_KINDS)


def fill_gaps(fill_pct: float) -> tuple[float, float]:
    """按填充率收紧中心距下限。返回 (block_gap, soft_gap)。"""
    t = max(0.0, min(1.0, fill_pct / 100.0))
    block = 40 - 32 * t
    soft = 28 - 24 * t
    return max(8.0, block), max(4.0, soft)


def clear_radius(w: int, h: int, fill_pct: float, gap: float) -> float:
    """放置占用半径：中心距至少 2*r。用较短边，避免大 bbox 重叠虚高。"""
    t = max(0.0, min(1.0, fill_pct / 100.0))
    factor = 0.55 - 0.17 * t
    return max(gap, min(w, h) * factor)


def exclusive_area(radius: float) -> float:
    return math.pi * radius * radius


def hex_candidates(
    cx: float,
    cy: float,
    min_r: float,
    max_r: float,
    spacing: float,
    rng: random.Random,
) -> list[tuple[float, float]]:
    """六边形格点候选（打乱），覆盖圆环 [min_r, max_r]。"""
    spacing = max(10.0, spacing)
    row_h = spacing * math.sqrt(3) * 0.5
    pts: list[tuple[float, float]] = []
    y0 = cy - max_r
    row = 0
    y = y0
    while y <= cy + max_r:
        xoff = (spacing * 0.5) if row % 2 else 0.0
        x = cx - max_r - spacing + xoff
        while x <= cx + max_r + spacing:
            d = dist((x, y), (cx, cy))
            if min_r <= d <= max_r:
                pts.append((x, y))
            x += spacing
        row += 1
        y = y0 + row * row_h
    rng.shuffle(pts)
    return pts


def build_decors(
    cx: float,
    cy: float,
    map_radius: float,
    occupied: list[tuple[tuple[float, float], float]],
    rng: random.Random,
    decor_fill: float,
    grid: SpatialHash,
) -> tuple[list[dict[str, Any]], float]:
    """
    按可玩圆面积的 decor_fill% 放置装饰。

    填充率含义：六边形密铺格点中被占用的比例（≈视觉铺满程度）。
    每个成功落点计入一个六边形格面积，而不是重叠的 w*h。
    """
    play_area = math.pi * map_radius * map_radius
    target_pct = max(0.0, min(100.0, decor_fill))
    target_area = play_area * (target_pct / 100.0)
    if target_area <= 0:
        return [], 0.0

    blockers = [d for d in DECOR_KINDS if d["blocks"]]
    soft = [d for d in DECOR_KINDS if not d["blocks"]]
    small_soft = [d for d in soft if min(d["w"], d["h"]) <= 40] or soft
    mid_soft = [d for d in soft if min(d["w"], d["h"]) <= 56] or soft

    # 密铺半径固定，必须满足 spacing >= 2*pack_r，否则相邻格永远互斥
    pack_r = 12.0 + 6.0 * (1.0 - target_pct / 100.0)  # 80%→13.2；20%→16.8
    spacing = pack_r * 2.0 + 0.5
    hex_cell = spacing * spacing * (math.sqrt(3) * 0.5)

    min_ring = FINISH_CLEAR + 16
    max_ring = map_radius - 36
    candidates = hex_candidates(cx, cy, min_ring, max_ring, spacing, rng)

    decors: list[dict[str, Any]] = []
    filled = 0.0
    i = 0
    t = target_pct / 100.0

    def commit(p: tuple[float, float], kind: dict[str, Any]) -> bool:
        nonlocal filled, i
        if not grid.fits(p, pack_r):
            return False
        # 视觉尺寸可略变，但碰撞半径始终用 pack_r
        scale = rng.uniform(0.85, 1.15) if t < 0.55 else rng.uniform(0.9, 1.08)
        w = clamp_int(kind["w"] * scale)
        h = clamp_int(kind["h"] * scale)
        occupied.append((p, pack_r))
        grid.insert(p, pack_r)
        decors.append(
            {
                "id": f"d{i + 1}",
                "kind": kind["kind"],
                "x": clamp_int(p[0]),
                "y": clamp_int(p[1]),
                "w": w,
                "h": h,
            }
        )
        filled += hex_cell
        i += 1
        return True

    for p in candidates:
        if filled >= target_area:
            break
        if not grid.fits(p, pack_r):
            continue
        roll = rng.random()
        if roll < 0.05 * (1.0 - t) and dist(p, (cx, cy)) < max_ring - 80:
            kind = rng.choice(blockers)
        elif roll < 0.05 * (1.0 - t) + 0.12 * (1.0 - 0.6 * t):
            kind = rng.choice(mid_soft)
        else:
            kind = rng.choice(small_soft)
        commit(p, kind)

    fail = 0
    while filled < target_area and fail < 1000:
        p = point_in_disk(cx, cy, max_ring, min_ring, rng)
        if commit(p, rng.choice(small_soft)):
            fail = 0
        else:
            fail += 1

    actual_pct = (filled / play_area) * 100.0 if play_area > 0 else 0.0
    return decors, actual_pct


def estimate_initial_fish(map_radius: float, tier: Tier, rng: random.Random) -> int:
    """直线到终点距离 + 绕路余量，换算为初始画线鱼干。"""
    spawn_r = map_radius - BODY_INSET * CAT_RADIUS
    straight = max(200, spawn_r)
    budget_px = straight * rng.uniform(1.35, 1.7)
    needed = math.ceil(budget_px / PX_PER_FISH)
    # 以档位基线为中心微调
    return max(tier.initial_fish_base - 10, min(tier.initial_fish_base + 40, needed))


def make_name(tier: Tier, index: int, rng: random.Random) -> str:
    base = rng.choice(SIZE_NAMES[tier.key])
    return f"{base}·{tier.label}{index:02d}"


def generate_one(
    tier: Tier,
    index: int,
    rng: random.Random,
    decor_fill: float,
) -> dict[str, Any]:
    map_radius = rng.randint(tier.radius_min, tier.radius_max)
    size = map_radius * 2
    cx = cy = map_radius

    spawns = build_spawns(cx, cy, map_radius, tier.max_players, rng)
    occupied: list[tuple[tuple[float, float], float]] = [
        ((cx, cy), FINISH_CLEAR),
        *(((s["x"], s["y"]), SPAWN_CLEAR) for s in spawns),
    ]
    grid = SpatialHash(cell=48)
    for p, r in occupied:
        grid.insert(p, r)

    supplies, fish_total = build_supplies(cx, cy, map_radius, tier, occupied, rng, grid)
    decors, actual_fill = build_decors(cx, cy, map_radius, occupied, rng, decor_fill, grid)
    initial_fish = estimate_initial_fish(map_radius, tier, rng)

    return {
        "name": make_name(tier, index, rng),
        "width": size,
        "height": size,
        "maxPlayers": tier.max_players,
        "meta": {
            "sizeTier": tier.key,
            "mapRadius": map_radius,
            "bodyInset": BODY_INSET,
            "catRadius": CAT_RADIUS,
            "supplyFishTotal": fish_total,
            "spawnRingRadius": map_radius - BODY_INSET * CAT_RADIUS,
            "decorFillTarget": decor_fill,
            "decorFillActual": round(actual_fill, 2),
            "decorCount": len(decors),
        },
        "config": {
            "initialFish": initial_fish,
            "pxPerFish": PX_PER_FISH,
            "moveSpeedPx": tier.move_speed,
            "robPercent": 0.2,
            "collisionRadius": COLLISION_RADIUS,
            "leaderboardSize": 5 if tier.key == "small" else (8 if tier.key == "medium" else 10),
            "minFishAfterRob": 1,
            "robCooldownSec": 10,
            "maxGameDurationSec": 600 if tier.key == "small" else (900 if tier.key == "medium" else 1200),
            "supplyRadius": SUPPLY_RADIUS,
            "finishRadius": FINISH_RADIUS,
            "playRadius": PLAY_RADIUS,
            "catRadius": CAT_RADIUS,
            "matchStartAt": 0,
            "matchTimeoutSec": 60 if tier.key == "small" else (90 if tier.key == "medium" else 120),
            "scoutSec": 20 if tier.key == "small" else (25 if tier.key == "medium" else 30),
            "backgroundUrl": "/bg.png",
        },
        "elements": {
            "spawns": spawns,
            "supplies": supplies,
            "finish": {"x": cx, "y": cy},
            "decors": decors,
        },
    }


def plan_counts(total: int) -> dict[str, int]:
    """约 36% 小 / 36% 中 / 28% 大。"""
    small = max(1, round(total * 0.36))
    medium = max(1, round(total * 0.36))
    large = max(1, total - small - medium)
    # 修正凑整导致的偏差
    while small + medium + large > total and large > 1:
        large -= 1
    while small + medium + large < total:
        medium += 1
    return {"small": small, "medium": medium, "large": large}


def write_index(out_dir: Path, files: list[dict[str, Any]]) -> None:
    summary = []
    for item in files:
        m = item["map"]
        summary.append(
            {
                "file": item["file"],
                "name": m["name"],
                "sizeTier": m["meta"]["sizeTier"],
                "maxPlayers": m["maxPlayers"],
                "width": m["width"],
                "height": m["height"],
                "mapRadius": m["meta"]["mapRadius"],
                "supplyFishTotal": m["meta"]["supplyFishTotal"],
                "spawnCount": len(m["elements"]["spawns"]),
                "supplyCount": len(m["elements"]["supplies"]),
                "decorCount": len(m["elements"]["decors"]),
                "decorFillTarget": m["meta"].get("decorFillTarget"),
                "decorFillActual": m["meta"].get("decorFillActual"),
                "initialFish": m["config"]["initialFish"],
            }
        )
    (out_dir / "index.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="生成圆形猫猫地图配置")
    parser.add_argument("--count", type=int, default=50, help="生成地图数量（默认 50）")
    parser.add_argument("--seed", type=int, default=42, help="随机种子")
    parser.add_argument(
        "--decor-fill",
        type=float,
        default=DEFAULT_DECOR_FILL,
        metavar="PCT",
        help=f"装饰填充百分比 0-100（默认 {DEFAULT_DECOR_FILL}；按六边形密铺格占用比例，避免 bbox 重叠虚高）",
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=Path(__file__).resolve().parents[1] / "data" / "maps",
        help="输出目录",
    )
    parser.add_argument(
        "--strip-meta",
        action="store_true",
        help="写入文件时去掉 meta（仅保留可直接 POST /admin/maps 的字段）",
    )
    args = parser.parse_args()
    decor_fill = max(0.0, min(100.0, args.decor_fill))

    rng = random.Random(args.seed)
    args.out.mkdir(parents=True, exist_ok=True)

    # 清空旧生成物（保留手动文件以外的 gen_*.json）
    for old in args.out.glob("gen_*.json"):
        old.unlink()

    counts = plan_counts(args.count)
    print(f"生成计划: 小={counts['small']} 中={counts['medium']} 大={counts['large']} 合计={sum(counts.values())}")
    print(f"输出目录: {args.out}")
    print(f"装饰填充目标: {decor_fill}%")
    print(f"身位=catRadius={CAT_RADIUS}px，起点距边缘={BODY_INSET}身位={BODY_INSET * CAT_RADIUS}px")

    written: list[dict[str, Any]] = []
    seq = 1
    for key in ("small", "medium", "large"):
        tier = TIERS[key]
        for i in range(1, counts[key] + 1):
            m = generate_one(tier, i, rng, decor_fill)
            payload = (
                {k: v for k, v in m.items() if k != "meta"}
                if args.strip_meta
                else m
            )
            fname = f"gen_{seq:02d}_{key}_{tier.max_players}p.json"
            path = args.out / fname
            path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
            written.append({"file": fname, "map": m})
            print(
                f"  [{seq:02d}] {fname}  R={m['meta']['mapRadius']}  "
                f"players={m['maxPlayers']}  fish≈{m['meta']['supplyFishTotal']}  "
                f"spawns={len(m['elements']['spawns'])} supplies={len(m['elements']['supplies'])} "
                f"decors={len(m['elements']['decors'])} fill={m['meta']['decorFillActual']}%"
            )
            seq += 1

    write_index(args.out, written)

    # 统计校验
    by_tier: dict[str, list[int]] = {"small": [], "medium": [], "large": []}
    fill_vals: list[float] = []
    decor_vals: list[int] = []
    for item in written:
        t = item["map"]["meta"]["sizeTier"]
        by_tier[t].append(item["map"]["meta"]["supplyFishTotal"])
        fill_vals.append(float(item["map"]["meta"]["decorFillActual"]))
        decor_vals.append(int(item["map"]["meta"]["decorCount"]))
    print("\n补给鱼干总量均值:")
    for k, vals in by_tier.items():
        if not vals:
            continue
        avg = sum(vals) / len(vals)
        target = TIERS[k].total_fish
        print(f"  {k}: n={len(vals)} avg={avg:.1f} (目标≈{target}) min={min(vals)} max={max(vals)}")
    if fill_vals:
        print(
            f"\n装饰填充: 目标={decor_fill}%  实际均值={sum(fill_vals)/len(fill_vals):.1f}%  "
            f"数量均值={sum(decor_vals)/len(decor_vals):.0f}  "
            f"min={min(decor_vals)} max={max(decor_vals)}"
        )
    print(f"\n完成：共 {len(written)} 张 → {args.out / 'index.json'}")


if __name__ == "__main__":
    main()
