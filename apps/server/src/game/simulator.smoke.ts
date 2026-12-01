import { DEFAULT_MAP_CONFIG, type GameMap } from '@catcatcat/shared';
import { GameSimulator } from './simulator.js';

const map: GameMap = {
  id: 'smoke',
  name: 'smoke',
  width: 400,
  height: 200,
  maxPlayers: 2,
  config: {
    ...DEFAULT_MAP_CONFIG,
    moveSpeedPx: 100,
    initialFish: 50,
    collisionRadius: 20,
    robPercent: 0.2,
    minFishAfterRob: 1,
    robCooldownSec: 5,
    supplyRadius: 20,
    finishRadius: 20,
    maxGameDurationSec: 120,
  },
  elements: {
    spawns: [
      { id: 'a', x: 20, y: 50 },
      { id: 'b', x: 20, y: 150 },
    ],
    supplies: [{ id: 'sup', x: 150, y: 100, fish: 4 }],
    finish: { x: 360, y: 100 },
    decors: [],
  },
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

const routeA = [
  { x: 20, y: 50 },
  { x: 150, y: 100 },
  { x: 360, y: 100 },
];
const routeB = [
  { x: 20, y: 150 },
  { x: 150, y: 100 },
  { x: 360, y: 100 },
];

const sim = new GameSimulator(map, [
  { id: 'p1', nickname: 'A', heroId: 'calico', color: '#f00', route: routeA },
  { id: 'p2', nickname: 'B', heroId: 'custom_moon_cat', color: '#0f0', route: routeB },
]);

let snap = sim.tick(0);
for (let i = 0; i < 2000 && !snap.finished; i++) {
  snap = sim.tick(0.1);
}

if (!snap.finished) {
  console.error('smoke failed: game did not finish');
  process.exit(1);
}
if (snap.leaderboard.length < 1) {
  console.error('smoke failed: empty leaderboard');
  process.exit(1);
}
if (
  snap.leaderboard.find((entry) => entry.playerId === 'p1')?.heroId !== 'calico' ||
  snap.leaderboard.find((entry) => entry.playerId === 'p2')?.heroId !== 'custom_moon_cat'
) {
  console.error('smoke failed: selected character identity changed during simulation');
  process.exit(1);
}
console.log(
  'simulator smoke ok',
  snap.leaderboard.map((e) => `${e.rank}:${e.nickname}=${e.fish}`).join(', '),
  `elapsed=${snap.elapsedSec.toFixed(1)}s`
);
