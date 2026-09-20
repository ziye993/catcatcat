import { DEFAULT_MAP_CONFIG, type UpsertMapRequest } from '@catcatcat/shared';
import { initDb } from './db.js';
import { countMaps, createMap } from './maps/repo.js';

const seedMap: UpsertMapRequest = {
  name: '暖阳草甸',
  width: 960,
  height: 640,
  maxPlayers: 4,
  config: {
    ...DEFAULT_MAP_CONFIG,
    initialFish: 80,
    pxPerFish: 18,
    moveSpeedPx: 50,
  },
  elements: {
    spawns: [
      { id: 's1', x: 80, y: 120 },
      { id: 's2', x: 80, y: 320 },
      { id: 's3', x: 80, y: 520 },
      { id: 's4', x: 200, y: 80 },
    ],
    supplies: [
      { id: 'sup1', x: 320, y: 200, fish: 20, supplyType: 'fish' },
      { id: 'sup2', x: 480, y: 400, fish: 30, supplyType: 'fish' },
      { id: 'sup3', x: 640, y: 180, fish: 15, supplyType: 'fish' },
      { id: 'sup4', x: 720, y: 460, fish: 25, supplyType: 'fish' },
    ],
    finish: { x: 880, y: 320 },
    decors: [
      { id: 'd1', kind: 'grove', x: 240, y: 480, w: 80, h: 64 },
      { id: 'd2', kind: 'pool', x: 520, y: 120, w: 100, h: 70 },
      { id: 'd3', kind: 'manor', x: 400, y: 520, w: 90, h: 70 },
      { id: 'd4', kind: 'tree', x: 160, y: 200, w: 64, h: 72 },
      { id: 'd5', kind: 'rock_pile', x: 600, y: 300, w: 48, h: 36 },
      { id: 'd6', kind: 'flower', x: 300, y: 360, w: 32, h: 32 },
      { id: 'd7', kind: 'bridge', x: 520, y: 280, w: 80, h: 36 },
      { id: 'd8', kind: 'nature_gift', x: 760, y: 240, w: 56, h: 56 },
      { id: 'd9', kind: 'stream', x: 420, y: 340, w: 140, h: 40 },
      { id: 'd10', kind: 'flower2', x: 680, y: 360, w: 32, h: 32 },
    ],
  },
};

async function main() {
  await initDb();
  const n = await countMaps();
  if (n > 0) {
    console.log(`已有 ${n} 张地图，跳过种子写入`);
    return;
  }
  const map = await createMap(seedMap);
  console.log('已创建种子地图:', map.id, map.name);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
