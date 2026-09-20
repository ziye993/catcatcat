import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import fastifyStatic from '@fastify/static';
import { Server } from 'socket.io';
import type { ClientEvents, ServerEvents } from '@catcatcat/shared';
import { config } from './config.js';
import { initDb } from './db.js';
import { registerMapRoutes } from './routes/maps.js';
import { registerAuthRoutes } from './routes/auth.js';
import { registerProfileRoutes } from './routes/profile.js';
import { registerMetaRoutes } from './routes/meta.js';
import { registerFriendRoutes } from './routes/friends.js';
import { registerAtlasRoutes } from './routes/atlas.js';
import { registerSockets } from './socket.js';
import { countMaps, createMap } from './maps/repo.js';
import { seedAtlasAndHeroes } from './atlas/repo.js';
import { DEFAULT_MAP_CONFIG } from '@catcatcat/shared';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function ensureSeedMap() {
  const n = await countMaps();
  if (n > 0) return;
  await createMap({
    name: '暖阳草甸',
    width: 960,
    height: 640,
    maxPlayers: 4,
    config: { ...DEFAULT_MAP_CONFIG, initialFish: 80, pxPerFish: 18, moveSpeedPx: 50 },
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
  });
  console.log('已自动写入种子地图「暖阳草甸」');
}

async function main() {
  await initDb();
  await seedAtlasAndHeroes();
  await ensureSeedMap();

  const app = Fastify({ logger: true });
  await app.register(cors, { origin: config.corsOrigin, credentials: true });
  await app.register(jwt, { secret: config.jwtSecret });
  await registerAuthRoutes(app);
  await registerProfileRoutes(app);
  await registerMetaRoutes(app);
  await registerFriendRoutes(app);
  await registerMapRoutes(app);
  await registerAtlasRoutes(app);

  app.get('/health', async () => ({ ok: true }));

  const webDist = path.resolve(__dirname, '../../web/dist');
  if (process.env.NODE_ENV === 'production' && fs.existsSync(webDist)) {
    await app.register(fastifyStatic, { root: webDist });
    app.setNotFoundHandler((req, reply) => {
      if (
        req.method === 'GET' &&
        !req.url.startsWith('/maps') &&
        !req.url.startsWith('/admin/') &&
        !req.url.startsWith('/auth/') &&
        !req.url.startsWith('/health')
      ) {
        return reply.sendFile('index.html');
      }
      return reply.code(404).send({ error: 'Not Found' });
    });
  }

  await app.listen({ port: config.port, host: config.host });

  const io = new Server<ClientEvents, ServerEvents>(app.server, {
    cors: { origin: config.corsOrigin, methods: ['GET', 'POST'] },
  });
  registerSockets(io, app);

  console.log(`Server listening on http://${config.host}:${config.port}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
