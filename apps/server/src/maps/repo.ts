import { randomUUID } from 'node:crypto';
import type mysql from 'mysql2/promise';
import type {
  GameMap,
  MapConfig,
  MapElements,
  MapSummary,
  UpsertMapRequest,
} from '@catcatcat/shared';
import { DEFAULT_MAP_CONFIG, defaultMatchStartAt, resolveAtlasDisplayArt } from '@catcatcat/shared';
import { getPool } from '../db.js';
import { listAtlasEntries } from '../atlas/repo.js';

type MapRow = {
  id: string;
  name: string;
  width: number;
  height: number;
  max_players: number;
  config: MapConfig | string;
  elements: MapElements | string;
  created_at: Date | string;
  updated_at: Date | string;
};

function parseJson<T>(value: T | string): T {
  if (typeof value === 'string') return JSON.parse(value) as T;
  return value;
}

function toIso(value: Date | string): string {
  if (value instanceof Date) return value.toISOString();
  return new Date(value).toISOString();
}

function normalizeConfig(raw: Partial<MapConfig> | undefined, maxPlayers: number): MapConfig {
  const config = { ...DEFAULT_MAP_CONFIG, ...raw };
  if (raw?.matchStartAt == null) {
    // 默认约 80% 人数可开；人不够则等 matchTimeoutSec 后开
    config.matchStartAt = defaultMatchStartAt(maxPlayers);
  }
  return config;
}

function normalizeElements(raw: MapElements): MapElements {
  return {
    supplies: (raw.supplies ?? []).map((s) => ({
      ...s,
      supplyType: s.supplyType ?? 'fish',
    })),
    decors: raw.decors ?? [],
    spawns: raw.spawns ?? [],
    finish: raw.finish ?? { x: 0, y: 0 },
    // layout is optional JSON persisted with the map
    ...(raw.layout ? { layout: raw.layout } : {}),
  };
}

function rowToMap(row: MapRow): GameMap {
  const elements = normalizeElements(parseJson<MapElements>(row.elements));
  const config = normalizeConfig(parseJson<MapConfig>(row.config), row.max_players);
  return {
    id: row.id,
    name: row.name,
    width: row.width,
    height: row.height,
    maxPlayers: row.max_players,
    config,
    elements,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

async function resolveBuildingAssets(map: GameMap): Promise<GameMap> {
  const layout = map.elements.layout;
  if (!layout?.sprites?.length) return map;
  const buildings = await listAtlasEntries('building');
  const byId = new Map<string, (typeof buildings)[number]>();
  for (const entry of buildings) {
    byId.set(entry.code, entry);
    byId.set(entry.code.replace(/_/g, '-'), entry);
  }
  return {
    ...map,
    elements: {
      ...map.elements,
      layout: {
        ...layout,
        sprites: layout.sprites.map((sprite) => {
          const entry = byId.get(sprite.id) ?? byId.get(sprite.id.replace(/-/g, '_'));
          if (!entry) return sprite;
          const art = resolveAtlasDisplayArt(entry, sprite.rotate ?? 180);
          return art.src
            ? { ...sprite, src: art.src, assetAnimated: art.animated }
            : { ...sprite, src: undefined, assetAnimated: false };
        }),
      },
    },
  };
}

export async function listMaps(): Promise<MapSummary[]> {
  const [rows] = await getPool().query<mysql.RowDataPacket[]>(
    'SELECT id, name, width, height, max_players, config FROM maps ORDER BY updated_at DESC'
  );
  return (rows as MapRow[]).map((r) => {
    const cfg = normalizeConfig(parseJson<MapConfig>(r.config), r.max_players);
    return {
      id: r.id,
      name: r.name,
      width: r.width,
      height: r.height,
      maxPlayers: r.max_players,
      matchStartAt: cfg.matchStartAt,
    };
  });
}

export async function getMap(id: string): Promise<GameMap | null> {
  const [rows] = await getPool().query<mysql.RowDataPacket[]>(
    'SELECT * FROM maps WHERE id = ? LIMIT 1',
    [id]
  );
  const row = (rows as MapRow[])[0];
  return row ? resolveBuildingAssets(rowToMap(row)) : null;
}

export async function createMap(body: UpsertMapRequest): Promise<GameMap> {
  const id = randomUUID();
  const config = { ...DEFAULT_MAP_CONFIG, ...body.config };
  await getPool().query(
    `INSERT INTO maps (id, name, width, height, max_players, config, elements)
     VALUES (?, ?, ?, ?, ?, CAST(? AS JSON), CAST(? AS JSON))`,
    [
      id,
      body.name,
      body.width,
      body.height,
      body.maxPlayers,
      JSON.stringify(config),
      JSON.stringify(body.elements),
    ]
  );
  const map = await getMap(id);
  if (!map) throw new Error('Failed to create map');
  return map;
}

export async function updateMap(id: string, body: UpsertMapRequest): Promise<GameMap | null> {
  const existing = await getMap(id);
  if (!existing) return null;
  const config = { ...DEFAULT_MAP_CONFIG, ...body.config };
  await getPool().query(
    `UPDATE maps SET name=?, width=?, height=?, max_players=?, config=CAST(? AS JSON), elements=CAST(? AS JSON)
     WHERE id=?`,
    [
      body.name,
      body.width,
      body.height,
      body.maxPlayers,
      JSON.stringify(config),
      JSON.stringify(body.elements),
      id,
    ]
  );
  return getMap(id);
}

export async function deleteMap(id: string): Promise<boolean> {
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    await conn.query(
      `DELETE mp FROM match_players mp
       INNER JOIN matches m ON m.id = mp.match_id
       WHERE m.map_id = ?`,
      [id],
    );
    await conn.query(
      `DELETE ma FROM match_awards ma
       INNER JOIN matches m ON m.id = ma.match_id
       WHERE m.map_id = ?`,
      [id],
    );
    await conn.query('DELETE FROM matches WHERE map_id = ?', [id]);
    try {
      await conn.query('UPDATE party_invites SET map_id = NULL WHERE map_id = ?', [id]);
    } catch {
      // party_invites may not exist in older databases
    }
    const [result] = await conn.query<mysql.ResultSetHeader>('DELETE FROM maps WHERE id = ?', [id]);
    await conn.commit();
    return result.affectedRows > 0;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export async function countMaps(): Promise<number> {
  const [rows] = await getPool().query<mysql.RowDataPacket[]>('SELECT COUNT(*) AS c FROM maps');
  return Number((rows as { c: number }[])[0]?.c ?? 0);
}
