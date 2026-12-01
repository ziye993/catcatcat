import type { RowDataPacket } from 'mysql2';
import { findStorybookCat } from '@catcatcat/shared';
import { getPool } from '../db.js';

export type HeroDto = {
  id: string;
  name: string;
  breed: string;
  talent: string;
  avatar: string;
  speed: number;
  agility: number;
  stamina: number;
  luck: number;
  modelUrl: string;
  fixedAnims: Record<string, string>;
};

function parseModelUrl(value: unknown): string {
  if (!value) return '';
  try {
    const versions = typeof value === 'object' ? value as Record<string, Array<{ url?: string }>> : JSON.parse(String(value));
    return versions?.model?.[0]?.url ?? '';
  } catch {
    return '';
  }
}

function parseFixedAnims(value: unknown): Record<string, string> {
  if (!value) return {};
  if (typeof value === 'object') return value as Record<string, string>;
  try {
    return JSON.parse(String(value)) as Record<string, string>;
  } catch {
    return {};
  }
}

function mapHero(r: RowDataPacket): HeroDto {
  const uploadedModel = parseModelUrl(r.asset_versions_json);
  return {
    id: String(r.id),
    name: String(r.name),
    breed: String(r.breed),
    talent: String(r.talent),
    avatar: String(r.avatar_url || findStorybookCat(String(r.id))?.avatar || ''),
    speed: Number(r.speed),
    agility: Number(r.agility),
    stamina: Number(r.stamina),
    luck: Number(r.luck),
    modelUrl: uploadedModel ? `/api/atlas/model/${encodeURIComponent(String(r.id))}?v=${encodeURIComponent(uploadedModel.split('/').pop() ?? '')}` : '',
    fixedAnims: parseFixedAnims(r.fixed_anims_json),
  };
}

export async function listHeroes(): Promise<HeroDto[]> {
  const p = getPool();
  const [rows] = await p.query<RowDataPacket[]>(
    `SELECT h.id, h.name, h.breed, h.talent, h.avatar_url, h.speed, h.agility, h.stamina, h.luck,
            a.fixed_anims_json, a.asset_versions_json
     FROM heroes h
     LEFT JOIN atlas_entries a ON a.category = 'character' AND a.code = h.id
     WHERE h.is_active = 1 ORDER BY h.sort_order ASC, h.id ASC`,
  );
  return rows.map(mapHero);
}

export async function findHeroById(id: string): Promise<HeroDto | null> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT h.id, h.name, h.breed, h.talent, h.avatar_url, h.speed, h.agility, h.stamina, h.luck,
            a.fixed_anims_json, a.asset_versions_json
     FROM heroes h
     LEFT JOIN atlas_entries a ON a.category = 'character' AND a.code = h.id
     WHERE h.id = :id LIMIT 1`,
    { id },
  );
  const row = rows[0];
  return row ? mapHero(row) : null;
}
