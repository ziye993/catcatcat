import type { RowDataPacket } from 'mysql2';
import { getPool } from '../db.js';
import { listAlbumPhotos, type PublicAlbumPhoto } from './albumRepo.js';
import type { PublicUser, UserRow } from './repo.js';
import { findUserById, toPublicUser } from './repo.js';

export type ProfileRow = {
  user_id: string;
  cat_name: string | null;
  bio: string | null;
  gender: string;
  birthday: string | Date | null;
  region: string | null;
  points: number;
  wins: number;
  matches_played: number;
  likes_received: number;
  win_streak: number;
  best_win_streak: number;
  fish_lifetime: number;
  selected_hero_id: string | null;
  presence: string;
};

export type DiaryItem = {
  id: number;
  playDate: string;
  matchType: string;
  placeLabel: string;
  medalEmoji: string | null;
  pointsDelta: number;
  isHighlight: boolean;
};

export type MedalItem = {
  code: string;
  title: string;
  description: string;
  iconUrl: string;
  locked: boolean;
  unlockedAt: string | null;
};

export type FullProfile = {
  user: PublicUser;
  catName: string | null;
  bio: string | null;
  gender: string;
  birthday: string | null;
  region: string | null;
  points: number;
  wins: number;
  matchesPlayed: number;
  likesReceived: number;
  winStreak: number;
  bestWinStreak: number;
  fishLifetime: number;
  selectedHeroId: string | null;
  presence: string;
  rank: number | null;
  registeredAt: string;
  diary: DiaryItem[];
  medals: MedalItem[];
  photos: PublicAlbumPhoto[];
};

export type DailyRankRow = {
  userId: string;
  nickname: string;
  catName: string | null;
  avatarUrl: string | null;
  score: number;
  rankNo: number;
  isChampion: boolean;
};

function fmtDate(v: string | Date | null | undefined): string | null {
  if (!v) return null;
  if (typeof v === 'string') return v.slice(0, 10);
  return v.toISOString().slice(0, 10);
}

export async function ensureProfileRow(userId: string, nickname: string): Promise<void> {
  await getPool().query(
    `INSERT IGNORE INTO user_profiles (user_id, cat_name, bio, gender, points, wins)
     VALUES (:userId, :catName, :bio, '保密', 0, 0)`,
    { userId, catName: nickname, bio: '新来的小猫咪~' },
  );
}

export async function setPresence(
  userId: string,
  presence: 'online' | 'away' | 'ingame' | 'offline',
): Promise<void> {
  await getPool().query(
    `UPDATE user_profiles SET presence = :presence WHERE user_id = :userId`,
    { userId, presence },
  );
}

export async function getProfile(userId: string): Promise<ProfileRow | null> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT * FROM user_profiles WHERE user_id = :userId LIMIT 1`,
    { userId },
  );
  return (rows[0] as ProfileRow | undefined) ?? null;
}

export async function getRankByPoints(points: number): Promise<number> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT COUNT(*) + 1 AS r FROM user_profiles WHERE points > :points`,
    { points },
  );
  return Number(rows[0]?.r ?? 1);
}

export async function listDiary(userId: string, limit = 20): Promise<DiaryItem[]> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT id, play_date, match_type, place_label, medal_emoji, points_delta, is_highlight
     FROM adventure_diary
     WHERE user_id = ?
     ORDER BY play_date DESC, id DESC
     LIMIT ${Math.min(50, Math.max(1, limit))}`,
    [userId],
  );
  return rows.map((r) => ({
    id: Number(r.id),
    playDate: fmtDate(r.play_date as string | Date) ?? '',
    matchType: String(r.match_type),
    placeLabel: String(r.place_label),
    medalEmoji: (r.medal_emoji as string | null) ?? null,
    pointsDelta: Number(r.points_delta),
    isHighlight: Boolean(r.is_highlight),
  }));
}

export async function listMedalsForUser(userId: string): Promise<MedalItem[]> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT d.code, d.title, d.description, d.icon_url, d.sort_order,
            um.unlocked_at
     FROM medal_defs d
     LEFT JOIN user_medals um ON um.medal_code = d.code AND um.user_id = :userId
     WHERE d.is_active = 1
     ORDER BY d.sort_order ASC`,
    { userId },
  );
  return rows.map((r) => ({
    code: String(r.code),
    title: String(r.title),
    description: String(r.description),
    iconUrl: String(r.icon_url),
    locked: !r.unlocked_at,
    unlockedAt: r.unlocked_at ? String(r.unlocked_at) : null,
  }));
}

export async function buildFullProfile(user: UserRow): Promise<FullProfile> {
  await ensureProfileRow(user.id, user.nickname);
  const profile = await getProfile(user.id);
  const points = profile?.points ?? 0;
  const [diary, medals, photos, rank] = await Promise.all([
    listDiary(user.id),
    listMedalsForUser(user.id),
    listAlbumPhotos(user.id),
    getRankByPoints(points),
  ]);

  return {
    user: toPublicUser(user),
    catName: profile?.cat_name ?? user.nickname,
    bio: profile?.bio ?? '',
    gender: profile?.gender ?? '保密',
    birthday: fmtDate(profile?.birthday ?? null),
    region: profile?.region ?? null,
    points,
    wins: profile?.wins ?? 0,
    matchesPlayed: profile?.matches_played ?? 0,
    likesReceived: profile?.likes_received ?? 0,
    winStreak: profile?.win_streak ?? 0,
    bestWinStreak: profile?.best_win_streak ?? 0,
    fishLifetime: profile?.fish_lifetime ?? 0,
    selectedHeroId: profile?.selected_hero_id ?? null,
    presence: profile?.presence ?? 'offline',
    rank,
    registeredAt: fmtDate(user.created_at) ?? '',
    diary,
    medals,
    photos,
  };
}

export async function getDailyRankings(boardDate?: string): Promise<{
  boardDate: string;
  rows: DailyRankRow[];
  champion: DailyRankRow | null;
}> {
  const p = getPool();
  let board = boardDate?.slice(0, 10) ?? '';
  if (!board) {
    const [drows] = await p.query<RowDataPacket[]>(
      `SELECT DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 1 DAY), '%Y-%m-%d') AS d`,
    );
    board = String(drows[0]?.d ?? '');
  }

  const [rows] = await p.query<RowDataPacket[]>(
    `SELECT dr.user_id, dr.score, dr.rank_no, dr.is_champion,
            u.nickname, u.avatar_url, p.cat_name
     FROM daily_rankings dr
     JOIN users u ON u.id = dr.user_id
     LEFT JOIN user_profiles p ON p.user_id = dr.user_id
     WHERE dr.board_date = :board
     ORDER BY dr.rank_no ASC`,
    { board },
  );

  const mapped: DailyRankRow[] = rows.map((r) => ({
    userId: String(r.user_id),
    nickname: String(r.nickname),
    catName: (r.cat_name as string | null) ?? null,
    avatarUrl: (r.avatar_url as string | null) ?? null,
    score: Number(r.score),
    rankNo: Number(r.rank_no),
    isChampion: Boolean(r.is_champion),
  }));

  return {
    boardDate: board,
    rows: mapped,
    champion: mapped.find((r) => r.isChampion) ?? mapped[0] ?? null,
  };
}
