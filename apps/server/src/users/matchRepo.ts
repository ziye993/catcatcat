import { randomUUID } from 'node:crypto';
import type { RowDataPacket } from 'mysql2';
import { getPool } from '../db.js';

export type MatchRankRow = {
  userId: string | null;
  nickname: string;
  heroId: string | null;
  avatarUrl: string | null;
  fish: number;
  finishTimeMs: number | null;
  place: number | null;
  pointsAwarded: number;
};

export type PersistPlayer = {
  userId?: string | null;
  nickname: string;
  heroId?: string | null;
  color?: string | null;
  spawnId?: string | null;
  fishFinal: number;
  finishTimeMs?: number | null;
  place: number;
  pointsAwarded: number;
};

function formatMs(ms: number | null): string {
  if (ms == null || !Number.isFinite(ms)) return '—';
  const sec = Math.floor(ms / 1000);
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export async function getLatestMatchPlayers(): Promise<{
  matchId: string | null;
  rows: MatchRankRow[];
}> {
  const p = getPool();
  const [matches] = await p.query<RowDataPacket[]>(
    `SELECT id FROM matches WHERE status = 'finished' ORDER BY ended_at DESC, created_at DESC LIMIT 1`,
  );
  const matchId = matches[0] ? String(matches[0].id) : null;
  if (!matchId) return { matchId: null, rows: [] };

  const [rows] = await p.query<RowDataPacket[]>(
    `SELECT mp.user_id, mp.nickname, mp.hero_id, mp.fish_final, mp.finish_time_ms, mp.place, mp.points_awarded,
            u.avatar_url
     FROM match_players mp
     LEFT JOIN users u ON u.id = mp.user_id
     WHERE mp.match_id = :matchId
     ORDER BY
       CASE WHEN mp.place IS NULL THEN 999 ELSE mp.place END ASC,
       mp.fish_final DESC`,
    { matchId },
  );

  return {
    matchId,
    rows: rows.map((r) => ({
      userId: r.user_id ? String(r.user_id) : null,
      nickname: String(r.nickname),
      heroId: r.hero_id ? String(r.hero_id) : null,
      avatarUrl: (r.avatar_url as string | null) ?? null,
      fish: Number(r.fish_final ?? 0),
      finishTimeMs: r.finish_time_ms == null ? null : Number(r.finish_time_ms),
      place: r.place == null ? null : Number(r.place),
      pointsAwarded: Number(r.points_awarded ?? 0),
    })),
  };
}

export function sortMatchRows(
  rows: MatchRankRow[],
  category: 'fish' | 'speed' | 'party',
): Array<MatchRankRow & { displayFish: number; displayTime: string; crown: boolean }> {
  let sorted = [...rows];
  if (category === 'fish') {
    sorted.sort((a, b) => b.fish - a.fish || (a.place ?? 99) - (b.place ?? 99));
  } else if (category === 'speed') {
    sorted.sort((a, b) => {
      const at = a.finishTimeMs ?? Number.POSITIVE_INFINITY;
      const bt = b.finishTimeMs ?? Number.POSITIVE_INFINITY;
      return at - bt || (a.place ?? 99) - (b.place ?? 99);
    });
  } else {
    sorted.sort((a, b) => (a.place ?? 99) - (b.place ?? 99) || b.fish - a.fish);
  }
  return sorted.map((r, i) => ({
    ...r,
    displayFish: r.fish,
    displayTime: formatMs(r.finishTimeMs),
    crown: i === 0,
  }));
}

export async function persistFinishedMatch(input: {
  roomId: string;
  mapId: string;
  startedAt?: Date | null;
  players: PersistPlayer[];
}): Promise<string> {
  const p = getPool();
  const matchId = randomUUID();
  const now = new Date();

  await p.query(
    `INSERT INTO matches (id, room_id, map_id, player_count, started_at, ended_at, status)
     VALUES (:id, :roomId, :mapId, :count, :startedAt, :endedAt, 'finished')`,
    {
      id: matchId,
      roomId: input.roomId,
      mapId: input.mapId,
      count: input.players.length,
      startedAt: input.startedAt ?? null,
      endedAt: now,
    },
  );

  for (const pl of input.players) {
    let userId = pl.userId ?? null;
    if (!userId) {
      const [found] = await p.query<RowDataPacket[]>(
        `SELECT id FROM users WHERE nickname = :nick AND status = 1 LIMIT 1`,
        { nick: pl.nickname },
      );
      userId = found[0] ? String(found[0].id) : null;
    }

    await p.query(
      `INSERT INTO match_players
         (match_id, user_id, nickname, hero_id, color, spawn_id, fish_final, finish_time_ms, place, points_awarded)
       VALUES
         (:matchId, :userId, :nickname, :heroId, :color, :spawnId, :fish, :finishMs, :place, :points)`,
      {
        matchId,
        userId,
        nickname: pl.nickname,
        heroId: pl.heroId ?? null,
        color: pl.color ?? null,
        spawnId: pl.spawnId ?? null,
        fish: pl.fishFinal,
        finishMs: pl.finishTimeMs ?? null,
        place: pl.place,
        points: pl.pointsAwarded,
      },
    );

    if (userId) {
      const won = pl.place === 1 ? 1 : 0;
      await p.query(
        `INSERT INTO user_profiles (user_id, points, wins, matches_played, fish_lifetime, win_streak, best_win_streak)
         VALUES (:userId, :points, :wins, 1, :fish, :streak, :streak)
         ON DUPLICATE KEY UPDATE
           points = points + :points,
           wins = wins + :wins,
           matches_played = matches_played + 1,
           fish_lifetime = fish_lifetime + :fish,
           win_streak = IF(:wins = 1, win_streak + 1, 0),
           best_win_streak = GREATEST(best_win_streak, IF(:wins = 1, win_streak + 1, 0))`,
        {
          userId,
          points: pl.pointsAwarded,
          wins: won,
          fish: pl.fishFinal,
          streak: won,
        },
      );

      const placeLabel = pl.place ? `第${pl.place}名` : '完赛';
      const medal =
        pl.place === 1 ? '🏆' : pl.place === 2 ? '🥈' : pl.place === 3 ? '🥉' : null;
      await p.query(
        `INSERT INTO adventure_diary
           (user_id, match_id, play_date, match_type, place_label, medal_emoji, points_delta, is_highlight)
         VALUES
           (:userId, :matchId, CURDATE(), '派对赛', :placeLabel, :medal, :points, :hl)`,
        {
          userId,
          matchId,
          placeLabel,
          medal,
          points: pl.pointsAwarded,
          hl: pl.place === 1 ? 1 : 0,
        },
      );
    }
  }

  // awards
  const byFish = [...input.players].sort((a, b) => b.fishFinal - a.fishFinal)[0];
  const bySpeed = [...input.players]
    .filter((p) => p.finishTimeMs != null)
    .sort((a, b) => (a.finishTimeMs ?? 0) - (b.finishTimeMs ?? 0))[0];
  const byParty = [...input.players].sort((a, b) => a.place - b.place)[0];

  const awards: Array<{
    category: 'fish' | 'speed' | 'party';
    title: string;
    player: PersistPlayer | undefined;
    valueNum: number | null;
    valueLabel: string;
  }> = [
    {
      category: 'fish',
      title: '鱼干大王',
      player: byFish,
      valueNum: byFish?.fishFinal ?? null,
      valueLabel: byFish ? `吃了 ${byFish.fishFinal} 个小鱼干` : '',
    },
    {
      category: 'speed',
      title: '闪电飞毛腿',
      player: bySpeed,
      valueNum: bySpeed?.finishTimeMs ?? null,
      valueLabel: bySpeed ? `用时 ${formatMs(bySpeed.finishTimeMs ?? null)}` : '',
    },
    {
      category: 'party',
      title: '派对之星',
      player: byParty,
      valueNum: byParty?.place ?? null,
      valueLabel: byParty ? `第 ${byParty.place} 名完赛` : '',
    },
  ];

  for (const a of awards) {
    if (!a.player) continue;
    let userId = a.player.userId ?? null;
    if (!userId) {
      const [found] = await p.query<RowDataPacket[]>(
        `SELECT id FROM users WHERE nickname = :nick AND status = 1 LIMIT 1`,
        { nick: a.player.nickname },
      );
      userId = found[0] ? String(found[0].id) : null;
    }
    await p.query(
      `INSERT INTO match_awards (match_id, category, user_id, nickname, title, value_num, value_label)
       VALUES (:matchId, :category, :userId, :nickname, :title, :valueNum, :valueLabel)
       ON DUPLICATE KEY UPDATE nickname=VALUES(nickname), value_num=VALUES(value_num), value_label=VALUES(value_label)`,
      {
        matchId,
        category: a.category,
        userId,
        nickname: a.player.nickname,
        title: a.title,
        valueNum: a.valueNum,
        valueLabel: a.valueLabel,
      },
    );
  }

  return matchId;
}
