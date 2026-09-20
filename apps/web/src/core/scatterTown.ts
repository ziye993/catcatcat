import { ISLAND, ISLAND_SHAPE, MAP_HEIGHT, MAP_WIDTH } from './mapData';
import { ATLAS_SIZE, spriteBox } from './townSprites';
import type { PlacedSprite } from './townLayout';

/** A few coastal rocks only. Land is authored as scene groups. */
export function scatterTown(sprites: PlacedSprite[]): PlacedSprite[] {
  const result = [...sprites];
  let seed = 71983;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const marine = ['reef', 'rocks'] as const;
  for (let i = 0; i < 12; i++) {
    const angle = random() * Math.PI * 2;
    const coast = ISLAND_SHAPE.sandRadiusAt(angle);
    const radius = coast + 36 + random() * 90;
    const x = ISLAND.cx + Math.cos(angle) * radius;
    const y = ISLAND.cy + Math.sin(angle) * radius;
    if (x < 50 || x > MAP_WIDTH - 50 || y < 65 || y > MAP_HEIGHT - 50) continue;
    const id = marine[Math.floor(random() * marine.length)];
    const width = 48 + random() * 28;
    const height = (width * ATLAS_SIZE[id].h) / ATLAS_SIZE[id].w;
    if (
      result.some((s) => {
        const b = spriteBox(s);
        return Math.hypot(b.x + b.width / 2 - x, b.y + b.height * 0.92 - y) < 110;
      })
    )
      continue;
    result.push({
      uid: `v10-marine-${i}`,
      id,
      x: x - width / 2,
      y: y - height * 0.92,
      width,
      flip: random() > 0.5,
    });
  }
  return result;
}
