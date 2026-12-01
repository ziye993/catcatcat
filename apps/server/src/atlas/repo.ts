import { randomUUID } from 'node:crypto';
import type { RowDataPacket, ResultSetHeader } from 'mysql2';
import type {
  AtlasCategory,
  AtlasAssetVersion,
  AtlasAssetVersions,
  AtlasCustomAnim,
  AtlasEntry,
  AtlasFacingMap,
  UpsertAtlasEntryRequest,
} from '@catcatcat/shared';
import {
  FACING_8,
  STORYBOOK_CATS,
  canonicalizeFixedAnimKey,
  canonicalizeFixedAnims,
  fixedAnimKeysFor,
  isAtlasEditable,
} from '@catcatcat/shared';
import { getPool } from '../db.js';

type AtlasRow = {
  id: string;
  category: AtlasCategory;
  name: string;
  code: string;
  cover_url: string;
  system_flag: number;
  sort_order: number;
  can_interact: number;
  facing8_json: string | AtlasFacingMap;
  facing8_idle_json: string | AtlasFacingMap;
  facing8_move_json: string | AtlasFacingMap;
  facing8_ocean_json: string | AtlasFacingMap;
  facing8_swim_json: string | AtlasFacingMap;
  facing8_boat_json: string | AtlasFacingMap;
  fixed_anims_json: string | Record<string, string>;
  custom_anims_json: string | AtlasCustomAnim[];
  asset_versions_json: string | AtlasAssetVersions;
  created_at: Date | string;
  updated_at: Date | string;
};

function parseJson<T>(value: T | string, fallback: T): T {
  if (value == null) return fallback;
  if (typeof value === 'string') {
    try {
      return JSON.parse(value) as T;
    } catch {
      return fallback;
    }
  }
  return value;
}

function toIso(value: Date | string): string {
  if (value instanceof Date) return value.toISOString();
  return new Date(value).toISOString();
}

function rowToEntry(row: AtlasRow): AtlasEntry {
  return {
    id: row.id,
    category: row.category,
    name: row.name,
    code: row.code,
    coverUrl: row.cover_url ?? '',
    system: Boolean(row.system_flag),
    sortOrder: Number(row.sort_order) || 0,
    canInteract: Boolean(row.can_interact),
    facing8: parseJson<AtlasFacingMap>(row.facing8_json, {}),
    facing8Idle: parseJson<AtlasFacingMap>(row.facing8_idle_json, {}),
    facing8Move: parseJson<AtlasFacingMap>(row.facing8_move_json, {}),
    facing8Ocean: parseJson<AtlasFacingMap>(row.facing8_ocean_json, {}),
    facing8Swim: parseJson<AtlasFacingMap>(row.facing8_swim_json, {}),
    facing8Boat: parseJson<AtlasFacingMap>(row.facing8_boat_json, {}),
    fixedAnims: canonicalizeFixedAnims(parseJson<Record<string, string>>(row.fixed_anims_json, {})),
    customAnims: parseJson<AtlasCustomAnim[]>(row.custom_anims_json, []),
    assetVersions: parseJson<AtlasAssetVersions>(row.asset_versions_json, {}),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

export async function ensureAtlasTable(): Promise<void> {
  const p = getPool();
  await p.query(`
    CREATE TABLE IF NOT EXISTS atlas_entries (
      id CHAR(36) NOT NULL PRIMARY KEY,
      category ENUM('building','foundation','character','route') NOT NULL,
      name VARCHAR(128) NOT NULL,
      code VARCHAR(64) NOT NULL,
      cover_url VARCHAR(512) NOT NULL DEFAULT '',
      system_flag TINYINT NOT NULL DEFAULT 0,
      sort_order INT NOT NULL DEFAULT 0,
      can_interact TINYINT NOT NULL DEFAULT 0,
      facing8_json JSON NULL,
      facing8_idle_json JSON NULL,
      facing8_move_json JSON NULL,
      fixed_anims_json JSON NULL,
      custom_anims_json JSON NULL,
      asset_versions_json JSON NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uk_atlas_cat_code (category, code),
      KEY idx_atlas_category (category, sort_order)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='地图图鉴（建筑/角色驱动选人与摆放）'
  `);
  const [columns] = await p.query<RowDataPacket[]>(
    `SELECT 1 FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'atlas_entries'
       AND COLUMN_NAME = 'asset_versions_json' LIMIT 1`,
  );
  if (!columns.length) {
    await p.query(`ALTER TABLE atlas_entries ADD COLUMN asset_versions_json JSON NULL AFTER custom_anims_json`);
  }
  const [idleCol] = await p.query<RowDataPacket[]>(
    `SELECT 1 FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'atlas_entries'
       AND COLUMN_NAME = 'facing8_idle_json' LIMIT 1`,
  );
  if (!idleCol.length) {
    await p.query(`ALTER TABLE atlas_entries ADD COLUMN facing8_idle_json JSON NULL AFTER facing8_json`);
  }
  const [swimCol] = await p.query<RowDataPacket[]>(
    `SELECT 1 FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'atlas_entries'
       AND COLUMN_NAME = 'facing8_swim_json' LIMIT 1`,
  );
  if (!swimCol.length) {
    await p.query(`ALTER TABLE atlas_entries ADD COLUMN facing8_swim_json JSON NULL AFTER facing8_move_json`);
  }
  const [oceanCol] = await p.query<RowDataPacket[]>(
    `SELECT 1 FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'atlas_entries'
       AND COLUMN_NAME = 'facing8_ocean_json' LIMIT 1`,
  );
  if (!oceanCol.length) {
    await p.query(`ALTER TABLE atlas_entries ADD COLUMN facing8_ocean_json JSON NULL AFTER facing8_move_json`);
  }
  const [boatCol] = await p.query<RowDataPacket[]>(
    `SELECT 1 FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'atlas_entries'
       AND COLUMN_NAME = 'facing8_boat_json' LIMIT 1`,
  );
  if (!boatCol.length) {
    await p.query(`ALTER TABLE atlas_entries ADD COLUMN facing8_boat_json JSON NULL AFTER facing8_swim_json`);
  }
}

function bindAssetUrl(entry: AtlasEntry, slot: string, url: string): AtlasEntry {
  // Models coexist with image assets; their current URL is assetVersions.model[0].url.
  // Do not bind a model to cover/facing slots or change existing rendering.
  if(slot==='model')return entry;
  const next: AtlasEntry = {
    ...entry,
    facing8: { ...entry.facing8 },
    facing8Idle: { ...entry.facing8Idle },
    facing8Move: { ...entry.facing8Move },
    facing8Ocean: { ...entry.facing8Ocean },
    facing8Swim: { ...entry.facing8Swim },
    facing8Boat: { ...entry.facing8Boat },
    fixedAnims: { ...entry.fixedAnims },
    customAnims: entry.customAnims.map((anim) => ({ ...anim })),
  };
  if (slot === 'cover') {
    next.coverUrl = url;
    return next;
  }
  const [kind, rawKey] = slot.split(':', 2);
  if (kind === 'facing') {
    const deg = Number(rawKey);
    if (!FACING_8.includes(deg as (typeof FACING_8)[number])) throw new Error('无效的静帧方向');
    next.facing8[deg as (typeof FACING_8)[number]] = url;
    return next;
  }
  if (kind === 'facingIdle') {
    const deg = Number(rawKey);
    if (!FACING_8.includes(deg as (typeof FACING_8)[number])) throw new Error('无效的待机动画方向');
    next.facing8Idle[deg as (typeof FACING_8)[number]] = url;
    return next;
  }
  if (kind === 'facingMove') {
    const deg = Number(rawKey);
    if (entry.category !== 'character' || !FACING_8.includes(deg as (typeof FACING_8)[number])) {
      throw new Error('无效的移动动画方向');
    }
    next.facing8Move[deg as (typeof FACING_8)[number]] = url;
    return next;
  }
  if (kind === 'facingOcean') {
    const deg = Number(rawKey);
    if (entry.category !== 'character' || !FACING_8.includes(deg as (typeof FACING_8)[number])) {
      throw new Error('无效的海洋移动动画方向');
    }
    next.facing8Ocean[deg as (typeof FACING_8)[number]] = url;
    return next;
  }
  if (kind === 'facingSwim') {
    const deg = Number(rawKey);
    if (entry.category !== 'character' || !FACING_8.includes(deg as (typeof FACING_8)[number])) {
      throw new Error('无效的游泳动画方向');
    }
    next.facing8Swim[deg as (typeof FACING_8)[number]] = url;
    return next;
  }
  if (kind === 'facingBoat') {
    const deg = Number(rawKey);
    if (entry.category !== 'character' || !FACING_8.includes(deg as (typeof FACING_8)[number])) {
      throw new Error('无效的船舶移动动画方向');
    }
    next.facing8Boat[deg as (typeof FACING_8)[number]] = url;
    return next;
  }
  if (kind === 'fixed') {
    const key = canonicalizeFixedAnimKey(rawKey);
    if (!fixedAnimKeysFor(entry.category).includes(key)) throw new Error('无效的固定动画槽');
    next.fixedAnims[key] = url;
    return next;
  }
  if (kind === 'custom') {
    const index = Number(rawKey);
    if (!Number.isInteger(index) || index < 0 || index >= next.customAnims.length) {
      throw new Error('请先保存自定义动画名称，再上传资源');
    }
    next.customAnims[index]!.url = url;
    return next;
  }
  throw new Error('无效的资源槽');
}

export async function setAtlasAsset(
  id: string,
  slot: string,
  asset: AtlasAssetVersion,
): Promise<{ entry: AtlasEntry; expired: AtlasAssetVersion[] } | null> {
  const prev = await getAtlasEntry(id);
  if (!prev) return null;
  if ((prev.system || !isAtlasEditable(prev.category)) && slot !== 'cover') {
    throw Object.assign(new Error('该条目仅可设置封面'), { statusCode: 400 });
  }
  let next: AtlasEntry;
  try {
    next = bindAssetUrl(prev, slot, asset.url);
  } catch (error) {
    throw Object.assign(error instanceof Error ? error : new Error('无效的资源槽'), { statusCode: 400 });
  }
  const prior = prev.assetVersions[slot] ?? [];
  const all = [asset, ...prior.filter((item) => item.url !== asset.url)];
  const expired = all.slice(3);
  const assetVersions = { ...prev.assetVersions, [slot]: all.slice(0, 3) };
  await getPool().query(
    `UPDATE atlas_entries SET cover_url=:cover,
       facing8_json=CAST(:facing8 AS JSON), facing8_idle_json=CAST(:facing8Idle AS JSON),
       facing8_move_json=CAST(:facing8Move AS JSON), facing8_ocean_json=CAST(:facing8Ocean AS JSON), facing8_swim_json=CAST(:facing8Swim AS JSON), facing8_boat_json=CAST(:facing8Boat AS JSON),
       fixed_anims_json=CAST(:fixed AS JSON), custom_anims_json=CAST(:custom AS JSON),
       asset_versions_json=CAST(:versions AS JSON)
     WHERE id=:id`,
    {
      id,
      cover: next.coverUrl,
      facing8: JSON.stringify(next.facing8),
      facing8Idle: JSON.stringify(next.facing8Idle),
      facing8Move: JSON.stringify(next.facing8Move),
      facing8Ocean: JSON.stringify(next.facing8Ocean),
      facing8Swim: JSON.stringify(next.facing8Swim),
      facing8Boat: JSON.stringify(next.facing8Boat),
      fixed: JSON.stringify(next.fixedAnims),
      custom: JSON.stringify(next.customAnims),
      versions: JSON.stringify(assetVersions),
    },
  );
  const entry = (await getAtlasEntry(id))!;
  await syncHeroFromCharacter(entry);
  return { entry, expired };
}

export async function activateAtlasAssetVersion(
  id: string,
  slot: string,
  url: string,
): Promise<AtlasEntry | null> {
  const prev = await getAtlasEntry(id);
  if (!prev) return null;
  if ((prev.system || !isAtlasEditable(prev.category)) && slot !== 'cover') {
    throw Object.assign(new Error('该条目仅可设置封面'), { statusCode: 400 });
  }
  const versions = prev.assetVersions[slot] ?? [];
  const selected = versions.find((item) => item.url === url);
  if (!selected) throw Object.assign(new Error('资源版本不存在'), { statusCode: 404 });
  let next: AtlasEntry;
  try {
    next = bindAssetUrl(prev, slot, selected.url);
  } catch (error) {
    throw Object.assign(error instanceof Error ? error : new Error('无效的资源槽'), { statusCode: 400 });
  }
  const assetVersions = {
    ...prev.assetVersions,
    [slot]: [selected, ...versions.filter((item) => item.url !== selected.url)],
  };
  await getPool().query(
    `UPDATE atlas_entries SET cover_url=:cover,
       facing8_json=CAST(:facing8 AS JSON), facing8_idle_json=CAST(:facing8Idle AS JSON),
       facing8_move_json=CAST(:facing8Move AS JSON), facing8_ocean_json=CAST(:facing8Ocean AS JSON), facing8_swim_json=CAST(:facing8Swim AS JSON), facing8_boat_json=CAST(:facing8Boat AS JSON),
       fixed_anims_json=CAST(:fixed AS JSON), custom_anims_json=CAST(:custom AS JSON),
       asset_versions_json=CAST(:versions AS JSON)
     WHERE id=:id`,
    {
      id,
      cover: next.coverUrl,
      facing8: JSON.stringify(next.facing8),
      facing8Idle: JSON.stringify(next.facing8Idle),
      facing8Move: JSON.stringify(next.facing8Move),
      facing8Ocean: JSON.stringify(next.facing8Ocean),
      facing8Swim: JSON.stringify(next.facing8Swim),
      facing8Boat: JSON.stringify(next.facing8Boat),
      fixed: JSON.stringify(next.fixedAnims),
      custom: JSON.stringify(next.customAnims),
      versions: JSON.stringify(assetVersions),
    },
  );
  const entry = (await getAtlasEntry(id))!;
  await syncHeroFromCharacter(entry);
  return entry;
}

export async function listAtlasEntries(category?: AtlasCategory): Promise<AtlasEntry[]> {
  const p = getPool();
  const [rows] = category
    ? await p.query<RowDataPacket[]>(
        `SELECT * FROM atlas_entries WHERE category = :category
         ORDER BY sort_order ASC, name ASC`,
        { category },
      )
    : await p.query<RowDataPacket[]>(
        `SELECT * FROM atlas_entries ORDER BY FIELD(category,'building','foundation','character','route'),
         sort_order ASC, name ASC`,
      );
  return (rows as AtlasRow[]).map(rowToEntry);
}

export async function getAtlasEntry(id: string): Promise<AtlasEntry | null> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT * FROM atlas_entries WHERE id = :id LIMIT 1`,
    { id },
  );
  const row = rows[0] as AtlasRow | undefined;
  return row ? rowToEntry(row) : null;
}

export async function getAtlasEntryByCode(
  category: AtlasCategory,
  code: string,
): Promise<AtlasEntry | null> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT * FROM atlas_entries WHERE category = :category AND code = :code LIMIT 1`,
    { category, code },
  );
  const row = rows[0] as AtlasRow | undefined;
  return row ? rowToEntry(row) : null;
}

async function syncHeroFromCharacter(
  entry: AtlasEntry,
  extras?: Partial<UpsertAtlasEntryRequest>,
): Promise<void> {
  if (entry.category !== 'character') return;
  const p = getPool();
  const avatar = entry.coverUrl || '';
  const [currentRows] = await p.query<RowDataPacket[]>(
    `SELECT breed, talent, speed, agility, stamina, luck FROM heroes WHERE id = :id LIMIT 1`,
    { id: entry.code },
  );
  const current = currentRows[0];
  await p.query(
    `INSERT INTO heroes (id, name, breed, talent, avatar_url, speed, agility, stamina, luck, sort_order, is_active)
     VALUES (:id, :name, :breed, :talent, :avatar, :speed, :agility, :stamina, :luck, :sort, 1)
     ON DUPLICATE KEY UPDATE
       name=VALUES(name), breed=VALUES(breed), talent=VALUES(talent),
       avatar_url=VALUES(avatar_url), speed=VALUES(speed), agility=VALUES(agility),
       stamina=VALUES(stamina), luck=VALUES(luck), sort_order=VALUES(sort_order), is_active=1`,
    {
      id: entry.code,
      name: entry.name,
      breed: extras?.breed ?? (current ? String(current.breed) : '待补充'),
      talent: extras?.talent ?? (current ? String(current.talent) : '待补充'),
      avatar,
      speed: extras?.speed ?? (current ? Number(current.speed) : 5),
      agility: extras?.agility ?? (current ? Number(current.agility) : 5),
      stamina: extras?.stamina ?? (current ? Number(current.stamina) : 5),
      luck: extras?.luck ?? (current ? Number(current.luck) : 5),
      sort: entry.sortOrder,
    },
  );
}

async function deactivateHero(code: string): Promise<void> {
  await getPool().query(`UPDATE heroes SET is_active = 0 WHERE id = :id`, { id: code });
}

export async function createAtlasEntry(body: UpsertAtlasEntryRequest): Promise<AtlasEntry> {
  if (!isAtlasEditable(body.category)) {
    throw Object.assign(new Error('地基/线路不可手动新增'), { statusCode: 400 });
  }
  const code = body.code.trim();
  const name = body.name.trim();
  if (!name || !/^[a-z][a-z0-9_]*$/i.test(code)) {
    throw Object.assign(new Error('名称或代码不合法'), { statusCode: 400 });
  }
  const existing = await getAtlasEntryByCode(body.category, code);
  if (existing) {
    throw Object.assign(new Error('同类型下代码已存在'), { statusCode: 409 });
  }

  const id = randomUUID();
  const sortOrder = body.sortOrder ?? Date.now() % 100000;
  await getPool().query(
    `INSERT INTO atlas_entries
      (id, category, name, code, cover_url, system_flag, sort_order, can_interact,
       facing8_json, facing8_idle_json, facing8_move_json, facing8_ocean_json, facing8_swim_json, facing8_boat_json, fixed_anims_json, custom_anims_json)
     VALUES
      (:id, :category, :name, :code, :cover, 0, :sort, :interact,
       CAST(:facing8 AS JSON), CAST(:facing8Idle AS JSON), CAST(:facing8Move AS JSON), CAST(:facing8Ocean AS JSON), CAST(:facing8Swim AS JSON), CAST(:facing8Boat AS JSON), CAST(:fixed AS JSON), CAST(:custom AS JSON))`,
    {
      id,
      category: body.category,
      name,
      code,
      cover: body.coverUrl ?? '',
      sort: sortOrder,
      interact: body.canInteract ? 1 : 0,
      facing8: JSON.stringify(body.facing8 ?? {}),
      facing8Idle: JSON.stringify(body.facing8Idle ?? {}),
      facing8Move: JSON.stringify(body.facing8Move ?? {}),
      facing8Ocean: JSON.stringify(body.facing8Ocean ?? {}),
      facing8Swim: JSON.stringify(body.facing8Swim ?? {}),
      facing8Boat: JSON.stringify(body.facing8Boat ?? {}),
      fixed: JSON.stringify(body.fixedAnims ?? {}),
      custom: JSON.stringify(body.customAnims ?? []),
    },
  );
  const entry = (await getAtlasEntry(id))!;
  await syncHeroFromCharacter(entry, body);
  return entry;
}

export async function updateAtlasEntry(
  id: string,
  body: Partial<UpsertAtlasEntryRequest>,
): Promise<AtlasEntry | null> {
  const prev = await getAtlasEntry(id);
  if (!prev) return null;
  if (prev.system || !isAtlasEditable(prev.category)) {
    const coverUrl = body.coverUrl !== undefined ? body.coverUrl : prev.coverUrl;
    await getPool().query(`UPDATE atlas_entries SET cover_url=:cover WHERE id=:id`, {
      id,
      cover: coverUrl,
    });
    return getAtlasEntry(id);
  }

  const name = (body.name ?? prev.name).trim();
  const code = (body.code ?? prev.code).trim();
  if (!name || !/^[a-z][a-z0-9_]*$/i.test(code)) {
    throw Object.assign(new Error('名称或代码不合法'), { statusCode: 400 });
  }
  if (code !== prev.code) {
    const clash = await getAtlasEntryByCode(prev.category, code);
    if (clash) {
      throw Object.assign(new Error('同类型下代码已存在'), { statusCode: 409 });
    }
  }

  const coverUrl = body.coverUrl !== undefined ? body.coverUrl : prev.coverUrl;
  const canInteract = body.canInteract !== undefined ? body.canInteract : prev.canInteract;
  const facing8 = body.facing8 ?? prev.facing8;
  const facing8Idle = body.facing8Idle ?? prev.facing8Idle;
  const facing8Move = body.facing8Move ?? prev.facing8Move;
  const facing8Ocean = body.facing8Ocean ?? prev.facing8Ocean;
  const facing8Swim = body.facing8Swim ?? prev.facing8Swim;
  const facing8Boat = body.facing8Boat ?? prev.facing8Boat;
  const fixedAnims = body.fixedAnims ?? prev.fixedAnims;
  const customAnims = body.customAnims ?? prev.customAnims;
  const sortOrder = body.sortOrder ?? prev.sortOrder;

  await getPool().query(
    `UPDATE atlas_entries SET
       name=:name, code=:code, cover_url=:cover, can_interact=:interact, sort_order=:sort,
       facing8_json=CAST(:facing8 AS JSON), facing8_idle_json=CAST(:facing8Idle AS JSON),
       facing8_move_json=CAST(:facing8Move AS JSON), facing8_ocean_json=CAST(:facing8Ocean AS JSON), facing8_swim_json=CAST(:facing8Swim AS JSON), facing8_boat_json=CAST(:facing8Boat AS JSON),
       fixed_anims_json=CAST(:fixed AS JSON), custom_anims_json=CAST(:custom AS JSON)
     WHERE id=:id`,
    {
      id,
      name,
      code,
      cover: coverUrl,
      interact: canInteract ? 1 : 0,
      sort: sortOrder,
      facing8: JSON.stringify(facing8),
      facing8Idle: JSON.stringify(facing8Idle),
      facing8Move: JSON.stringify(facing8Move),
      facing8Ocean: JSON.stringify(facing8Ocean),
      facing8Swim: JSON.stringify(facing8Swim),
      facing8Boat: JSON.stringify(facing8Boat),
      fixed: JSON.stringify(fixedAnims),
      custom: JSON.stringify(customAnims),
    },
  );

  if (prev.category === 'character' && code !== prev.code) {
    await deactivateHero(prev.code);
  }

  const entry = (await getAtlasEntry(id))!;
  await syncHeroFromCharacter(entry, body);
  return entry;
}

export async function deleteAtlasEntry(id: string): Promise<boolean> {
  const prev = await getAtlasEntry(id);
  if (!prev) return false;
  if (prev.system || !isAtlasEditable(prev.category)) {
    throw Object.assign(new Error('系统条目不可删除'), { statusCode: 400 });
  }
  const [result] = await getPool().query<ResultSetHeader>(
    `DELETE FROM atlas_entries WHERE id = :id`,
    { id },
  );
  if (prev.category === 'character') {
    await deactivateHero(prev.code);
  }
  return result.affectedRows > 0;
}

type SeedDef = {
  category: AtlasCategory;
  name: string;
  code: string;
  coverUrl?: string;
  system?: boolean;
  canInteract?: boolean;
  sortOrder?: number;
};

const BUILDING_SEEDS: SeedDef[] = [
  { category: 'building', name: '猫舍', code: 'house_cat', canInteract: true, sortOrder: 10 },
  { category: 'building', name: '餐馆', code: 'house_cafe', canInteract: true, sortOrder: 20 },
  { category: 'building', name: '粮仓', code: 'house_granary', canInteract: true, sortOrder: 30 },
  { category: 'building', name: '摊位', code: 'stall', canInteract: true, sortOrder: 40 },
  { category: 'building', name: '商店', code: 'shop', canInteract: true, sortOrder: 50 },
  { category: 'building', name: '农田', code: 'farm_plot', canInteract: false, sortOrder: 60 },
  { category: 'building', name: '码头', code: 'pier', canInteract: true, sortOrder: 70 },
  { category: 'building', name: '木桥', code: 'bridge_wood', canInteract: false, sortOrder: 80 },
  { category: 'building', name: '石桥', code: 'bridge_stone', canInteract: false, sortOrder: 90 },
  { category: 'building', name: '主岛屿', code: 'island_main', canInteract: false, sortOrder: 100 },
  { category: 'building', name: '农田区域', code: 'island_farm', canInteract: false, sortOrder: 110 },
  { category: 'building', name: '粮仓区域', code: 'island_granary', canInteract: false, sortOrder: 120 },
  { category: 'building', name: '灯塔区域', code: 'island_lighthouse', canInteract: false, sortOrder: 130 },
  { category: 'building', name: '风车区域', code: 'island_windmill', canInteract: false, sortOrder: 140 },
  { category: 'building', name: '广场区域', code: 'island_plaza', canInteract: false, sortOrder: 150 },
  { category: 'building', name: '市集区域', code: 'island_market', canInteract: false, sortOrder: 160 },
  { category: 'building', name: '灯塔岛', code: 'island_beacon', canInteract: false, sortOrder: 170 },
  { category: 'building', name: '海鸟岛', code: 'island_bird', canInteract: false, sortOrder: 180 },
  { category: 'building', name: '鸟巢', code: 'nest', canInteract: true, sortOrder: 190 },
  { category: 'building', name: '长椅', code: 'bench', canInteract: true, sortOrder: 200 },
  { category: 'building', name: '路灯', code: 'lamp', canInteract: false, sortOrder: 210 },
  { category: 'building', name: '箱子木桶', code: 'crates', canInteract: false, sortOrder: 220 },
  { category: 'building', name: '告示牌', code: 'signboard', canInteract: false, sortOrder: 230 },
  { category: 'building', name: '路标', code: 'signs', canInteract: false, sortOrder: 240 },
  { category: 'building', name: '补给站 · 鱼', code: 'supply_fish', coverUrl: 'https://ziye993.cn:40014/static/share/CatCatCat/media/mapItems/%E9%B1%BC.svg', canInteract: true, sortOrder: 250 },
  // 可摆放物：雪山/树/栅栏/水面甲乙等均为建筑（非地基）
  { category: 'building', name: '雪山', code: 'mountains', canInteract: false, sortOrder: 260 },
  { category: 'building', name: '山石', code: 'rocks', canInteract: false, sortOrder: 270 },
  { category: 'building', name: '矿洞', code: 'mine', canInteract: false, sortOrder: 280 },
  { category: 'building', name: '圆树', code: 'tree_round', canInteract: false, sortOrder: 290 },
  { category: 'building', name: '松树', code: 'tree_pine', canInteract: false, sortOrder: 300 },
  { category: 'building', name: '树木', code: 'trees', canInteract: false, sortOrder: 310 },
  { category: 'building', name: '灌木花丛', code: 'bushes', canInteract: false, sortOrder: 320 },
  { category: 'building', name: '栅栏', code: 'fence', canInteract: false, sortOrder: 330 },
  { category: 'building', name: '栅栏段', code: 'fence_bit', canInteract: false, sortOrder: 340 },
  { category: 'building', name: '旗帜', code: 'flags', canInteract: false, sortOrder: 350 },
  { category: 'building', name: '海岸边缘', code: 'coast', canInteract: false, sortOrder: 360 },
  { category: 'building', name: '小岛礁石', code: 'reef', canInteract: false, sortOrder: 370 },
  { category: 'building', name: '水面甲', code: 'water_a', canInteract: false, sortOrder: 380 },
  { category: 'building', name: '水面乙', code: 'water_b', canInteract: false, sortOrder: 390 },
  { category: 'building', name: '帆船', code: 'boat', canInteract: false, sortOrder: 400 },
];

/**
 * 地基元素：覆盖在基本地面上的视觉分区图层（命名 + 颜色/轮廓），
 * 无动画、无交互。例如「雪山区域」图层；真正的「雪山」模型属于建筑。
 * 与地图编辑器 piece 一一对应。
 */
const FOUNDATION_SEEDS: SeedDef[] = [
  { category: 'foundation', name: '天空', code: 'sky', system: true, sortOrder: 10 },
  { category: 'foundation', name: '陆地', code: 'land', system: true, sortOrder: 20 },
  { category: 'foundation', name: '水面', code: 'water', system: true, sortOrder: 30 },
  { category: 'foundation', name: '山丘', code: 'hill', system: true, sortOrder: 40 },
  { category: 'foundation', name: '林丘', code: 'forest_hill', system: true, sortOrder: 50 },
  { category: 'foundation', name: '花田底色', code: 'meadow', system: true, sortOrder: 60 },
  { category: 'foundation', name: '水波', code: 'wave', system: true, sortOrder: 70 },
];

const FOUNDATION_CODES = new Set(FOUNDATION_SEEDS.map((d) => d.code));

const ROUTE_SEEDS: SeedDef[] = [
  { category: 'route', name: '起点', code: 'spawn', coverUrl: 'https://ziye993.cn:40014/static/share/CatCatCat/media/atlas/start.png', system: true, sortOrder: 10 },
  { category: 'route', name: '终点', code: 'finish', coverUrl: 'https://ziye993.cn:40014/static/share/CatCatCat/media/atlas/finish.png', system: true, sortOrder: 20 },
  { category: 'route', name: '道路', code: 'road', system: true, sortOrder: 30 },
  { category: 'route', name: '河道', code: 'river', system: true, sortOrder: 40 },
  { category: 'route', name: '河边标记', code: 'mark_river', coverUrl: 'https://ziye993.cn:40014/static/share/CatCatCat/media/atlas/mark-river.png', system: true, sortOrder: 50 },
  { category: 'route', name: '路线', code: 'route_line', system: true, sortOrder: 60 },
  { category: 'route', name: '玩耍区', code: 'play_zone', system: true, sortOrder: 70 },
];

const CHARACTER_SEEDS: SeedDef[] = STORYBOOK_CATS.map((cat) => ({
  category: 'character',
  name: cat.name,
  code: cat.id,
  coverUrl: cat.avatar,
  canInteract: false,
  sortOrder: cat.sortOrder,
}));

async function upsertSeed(def: SeedDef): Promise<void> {
  const existing = await getAtlasEntryByCode(def.category, def.code);
  if (existing) return;
  const id = randomUUID();
  await getPool().query(
    `INSERT INTO atlas_entries
      (id, category, name, code, cover_url, system_flag, sort_order, can_interact,
       facing8_json, facing8_idle_json, facing8_move_json, fixed_anims_json, custom_anims_json)
     VALUES
      (:id, :category, :name, :code, :cover, :system, :sort, :interact,
       CAST('{}' AS JSON), CAST('{}' AS JSON), CAST('{}' AS JSON), CAST('{}' AS JSON), CAST('[]' AS JSON))`,
    {
      id,
      category: def.category,
      name: def.name,
      code: def.code,
      cover: def.coverUrl ?? '',
      system: def.system ? 1 : 0,
      sort: def.sortOrder ?? 0,
      interact: def.canInteract ? 1 : 0,
    },
  );
}

/** Fix legacy mis-seeded rows: only sky/land/water/hill/meadow/wave are foundation. */
async function reclassifyFoundationVsBuilding(): Promise<void> {
  const p = getPool();
  // Wrong foundation rows (tree/fence/water_a/…) → building, editable
  const [rows] = await p.query<RowDataPacket[]>(
    `SELECT id, code FROM atlas_entries WHERE category = 'foundation'`,
  );
  for (const row of rows) {
    const code = String(row.code);
    if (FOUNDATION_CODES.has(code)) continue;
    const buildingClash = await getAtlasEntryByCode('building', code);
    if (buildingClash) {
      await p.query(`DELETE FROM atlas_entries WHERE id = :id`, { id: row.id });
      continue;
    }
    await p.query(
      `UPDATE atlas_entries SET category = 'building', system_flag = 0 WHERE id = :id`,
      { id: row.id },
    );
  }
  // Ensure real foundations stay system/readonly
  await p.query(
    `UPDATE atlas_entries SET system_flag = 1, can_interact = 0
     WHERE category = 'foundation'`,
  );
}

/** Seed the launch cast and retain all custom atlas characters. */
export async function seedAtlasAndHeroes(): Promise<void> {
  await ensureAtlasTable();
  await reclassifyFoundationVsBuilding();
  for (const def of [...FOUNDATION_SEEDS, ...BUILDING_SEEDS, ...ROUTE_SEEDS, ...CHARACTER_SEEDS]) {
    await upsertSeed(def);
  }
  // Sync character atlas → heroes; deactivate heroes not in atlas
  const characters = await listAtlasEntries('character');
  for (const c of characters) {
    // Preserve saved breed, talent and stats instead of resetting every cat to orange.
    const builtin = STORYBOOK_CATS.find((cat) => cat.id === c.code);
    await syncHeroFromCharacter({ ...c, coverUrl: c.coverUrl || builtin?.avatar || '' });
  }
  const codes = characters.map((c) => c.code);
  if (codes.length) {
    const placeholders = codes.map((_, i) => `:c${i}`).join(',');
    const params: Record<string, string> = {};
    codes.forEach((c, i) => {
      params[`c${i}`] = c;
    });
    await getPool().query(
      `UPDATE heroes SET is_active = 0 WHERE id NOT IN (${placeholders})`,
      params,
    );
  }
}
