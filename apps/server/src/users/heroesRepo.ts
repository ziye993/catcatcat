import type { RowDataPacket } from 'mysql2';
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
  fixedAnims: Record<string, string>;
};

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
  return {
    id: String(r.id),
    name: String(r.name),
    breed: String(r.breed),
    talent: String(r.talent),
    avatar: String(r.avatar_url),
    speed: Number(r.speed),
    agility: Number(r.agility),
    stamina: Number(r.stamina),
    luck: Number(r.luck),
    fixedAnims: parseFixedAnims(r.fixed_anims_json),
  };
}

export async function listHeroes(): Promise<HeroDto[]> {
  const p = getPool();
  const [rows] = await p.query<RowDataPacket[]>(
    `SELECT h.id, h.name, h.breed, h.talent, h.avatar_url, h.speed, h.agility, h.stamina, h.luck,
            a.fixed_anims_json
     FROM heroes h
     LEFT JOIN atlas_entries a ON a.category = 'character' AND a.code = h.id
     WHERE h.is_active = 1 ORDER BY h.sort_order ASC, h.id ASC`,
  );
  return rows.map(mapHero);
}

export async function findHeroById(id: string): Promise<HeroDto | null> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT h.id, h.name, h.breed, h.talent, h.avatar_url, h.speed, h.agility, h.stamina, h.luck,
            a.fixed_anims_json
     FROM heroes h
     LEFT JOIN atlas_entries a ON a.category = 'character' AND a.code = h.id
     WHERE h.id = :id LIMIT 1`,
    { id },
  );
  const row = rows[0];
  return row ? mapHero(row) : null;
}
