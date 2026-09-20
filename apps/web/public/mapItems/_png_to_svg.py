"""Convert palette-limited transparent PNGs to crisp-edge SVGs."""
from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image


def collect_rects(mask: np.ndarray) -> list[tuple[int, int, int, int]]:
    """Merge horizontal runs into rectangles. mask: HxW bool."""
    h, w = mask.shape
    rows: list[list[tuple[int, int]]] = []
    for y in range(h):
        row = mask[y]
        runs: list[tuple[int, int]] = []
        x = 0
        while x < w:
            if not row[x]:
                x += 1
                continue
            x0 = x
            while x < w and row[x]:
                x += 1
            runs.append((x0, x - x0))
        rows.append(runs)

    rects: list[tuple[int, int, int, int]] = []
    active: dict[tuple[int, int], list[int]] = {}
    for y, runs in enumerate(rows):
        current = set(runs)
        for key in list(active):
            if key not in current:
                y0, hh = active.pop(key)
                rects.append((key[0], y0, key[1], hh))
        for key in current:
            if key in active:
                active[key][1] += 1
            else:
                active[key] = [y, 1]
    for key, (y0, hh) in active.items():
        rects.append((key[0], y0, key[1], hh))
    return rects


def png_to_svg(path: Path) -> str:
    im = Image.open(path).convert("RGBA")
    arr = np.array(im)
    h, w = arr.shape[:2]
    opaque = arr[:, :, 3] >= 128
    rgb = arr[:, :, :3]

    # Unique opaque colors
    if not opaque.any():
        return (
            f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" '
            f'viewBox="0 0 {w} {h}"></svg>'
        )

    colors_u8 = rgb[opaque]
    # view as void dtype for unique rows
    view = np.ascontiguousarray(colors_u8).view(
        np.dtype((np.void, colors_u8.dtype.itemsize * 3))
    )
    uniq = np.unique(view).view(colors_u8.dtype).reshape(-1, 3)

    # Sort by area (largest first) for better overdraw
    color_counts: list[tuple[tuple[int, int, int], int]] = []
    for c in uniq:
        color = (int(c[0]), int(c[1]), int(c[2]))
        count = int(
            (
                opaque
                & (rgb[:, :, 0] == color[0])
                & (rgb[:, :, 1] == color[1])
                & (rgb[:, :, 2] == color[2])
            ).sum()
        )
        color_counts.append((color, count))
    color_counts.sort(key=lambda kv: -kv[1])

    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" '
        f'viewBox="0 0 {w} {h}" shape-rendering="crispEdges">'
    ]

    for color, _count in color_counts:
        mask = (
            opaque
            & (rgb[:, :, 0] == color[0])
            & (rgb[:, :, 1] == color[1])
            & (rgb[:, :, 2] == color[2])
        )
        rects = collect_rects(mask)
        if not rects:
            continue
        fill = f"#{color[0]:02x}{color[1]:02x}{color[2]:02x}"
        d_parts = [f"M{x} {y}h{ww}v{hh}h{-ww}z" for x, y, ww, hh in rects]
        chunk = 800
        for i in range(0, len(d_parts), chunk):
            d = "".join(d_parts[i : i + chunk])
            parts.append(f'<path fill="{fill}" d="{d}"/>')

    parts.append("</svg>")
    return "\n".join(parts)


def main() -> None:
    src = Path(__file__).resolve().parent
    pngs = sorted(p for p in src.glob("*.png") if not p.name.startswith("_"))
    for f in pngs:
        svg = png_to_svg(f)
        out = f.with_suffix(".svg")
        out.write_text(svg, encoding="utf-8")
        kb = out.stat().st_size / 1024
        paths = svg.count("<path")
        print(f"OK {f.name} -> {out.name}  {kb:.1f} KB  paths={paths}")
    print(f"done: {len(pngs)} files")


if __name__ == "__main__":
    main()
