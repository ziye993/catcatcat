import type { RowDataPacket, ResultSetHeader } from 'mysql2';
import { getPool } from '../db.js';

export type FriendPresence = 'online' | 'away' | 'ingame' | 'offline';

export type FriendDto = {
  id: string;
  friendshipId: number;
  name: string;
  badge: string;
  meta: string;
  status: FriendPresence;
  avatar: string;
  pending: boolean;
  /** true = current user sent the request */
  outgoing?: boolean;
};

type FriendRow = RowDataPacket & {
  friendship_id: number;
  peer_id: string;
  nickname: string;
  avatar_url: string | null;
  status: 'pending' | 'accepted' | 'blocked';
  presence: FriendPresence | null;
  points: number | null;
  wins: number | null;
  cat_name: string | null;
  initiator_id: string;
};

function mapFriend(row: FriendRow, me: string): FriendDto {
  const points = Number(row.points ?? 0);
  const wins = Number(row.wins ?? 0);
  const presence = (row.presence ?? 'offline') as FriendPresence;
  const pending = row.status === 'pending';
  return {
    id: row.peer_id,
    friendshipId: Number(row.friendship_id),
    name: row.nickname,
    badge: wins > 0 ? `🏆x${Math.min(wins, 99)}` : '⭐',
    meta: `${row.cat_name ? `猫猫·${row.cat_name}` : '猫友'} · ${points}分`,
    status: presence,
    avatar: row.avatar_url || 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/friend-av-1.png',
    pending,
    outgoing: pending ? row.initiator_id === me : undefined,
  };
}

export async function listFriendsForUser(userId: string): Promise<FriendDto[]> {
  const p = getPool();
  const [rows] = await p.query<FriendRow[]>(
    `SELECT f.id AS friendship_id, f.status, f.user_id AS initiator_id,
            CASE WHEN f.user_id = :me THEN f.friend_id ELSE f.user_id END AS peer_id,
            u.nickname, u.avatar_url,
            pr.presence, pr.points, pr.wins, pr.cat_name
     FROM friendships f
     JOIN users u ON u.id = CASE WHEN f.user_id = :me THEN f.friend_id ELSE f.user_id END
     LEFT JOIN user_profiles pr ON pr.user_id = u.id
     WHERE (f.user_id = :me OR f.friend_id = :me)
       AND f.status IN ('pending', 'accepted')
       AND u.status = 1
     ORDER BY
       CASE f.status WHEN 'pending' THEN 0 ELSE 1 END,
       CASE pr.presence
         WHEN 'online' THEN 0 WHEN 'away' THEN 1 WHEN 'ingame' THEN 2 ELSE 3 END,
       pr.points DESC,
       u.nickname ASC`,
    { me: userId },
  );
  return rows.map((r) => mapFriend(r, userId));
}

export async function searchUsers(q: string, me: string, limit = 12) {
  const p = getPool();
  const needle = `%${q.trim()}%`;
  const [rows] = await p.query<RowDataPacket[]>(
    `SELECT u.id, u.nickname, u.avatar_url, pr.cat_name, pr.points, pr.presence
     FROM users u
     LEFT JOIN user_profiles pr ON pr.user_id = u.id
     WHERE u.status = 1 AND u.id <> :me
       AND (u.nickname LIKE :needle OR u.email LIKE :needle OR u.id = :exact)
     ORDER BY pr.points DESC
     LIMIT ${Math.min(20, Math.max(1, limit))}`,
    { me, needle, exact: q.trim() },
  );
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.nickname),
    avatar: (r.avatar_url as string | null) || 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/add-friend-av-1.png',
    catName: (r.cat_name as string | null) ?? null,
    points: Number(r.points ?? 0),
    status: (r.presence as FriendPresence | null) ?? 'offline',
  }));
}

export async function requestFriend(me: string, peerId: string): Promise<{ ok: true } | { error: string }> {
  if (me === peerId) return { error: '不能添加自己' };
  const p = getPool();
  const [users] = await p.query<RowDataPacket[]>(
    `SELECT id FROM users WHERE id = :id AND status = 1`,
    { id: peerId },
  );
  if (!users[0]) return { error: '用户不存在' };

  const [existing] = await p.query<RowDataPacket[]>(
    `SELECT id, status, user_id, friend_id FROM friendships
     WHERE (user_id = :a AND friend_id = :b) OR (user_id = :b AND friend_id = :a)
     LIMIT 1`,
    { a: me, b: peerId },
  );
  if (existing[0]) {
    const st = String(existing[0].status);
    if (st === 'accepted') return { error: '已经是好友了' };
    if (st === 'pending') return { error: '好友申请已发送' };
    if (st === 'blocked') return { error: '无法添加该用户' };
  }

  await p.query(
    `INSERT INTO friendships (user_id, friend_id, status) VALUES (:me, :peer, 'pending')`,
    { me, peer: peerId },
  );
  return { ok: true };
}

export async function acceptFriend(me: string, friendshipId: number): Promise<{ ok: true } | { error: string }> {
  const p = getPool();
  const [rows] = await p.query<RowDataPacket[]>(
    `SELECT id, user_id, friend_id, status FROM friendships WHERE id = :id`,
    { id: friendshipId },
  );
  const row = rows[0];
  if (!row) return { error: '申请不存在' };
  if (String(row.status) !== 'pending') return { error: '申请已处理' };
  // only receiver can accept
  if (String(row.friend_id) !== me) return { error: '无权处理该申请' };
  await p.query(`UPDATE friendships SET status = 'accepted' WHERE id = :id`, { id: friendshipId });
  return { ok: true };
}

export async function removeFriendship(me: string, friendshipId: number): Promise<{ ok: true } | { error: string }> {
  const p = getPool();
  const [res] = await p.query<ResultSetHeader>(
    `DELETE FROM friendships
     WHERE id = :id AND (user_id = :me OR friend_id = :me)`,
    { id: friendshipId, me },
  );
  if (res.affectedRows === 0) return { error: '记录不存在' };
  return { ok: true };
}

export async function areAcceptedFriends(a: string, b: string): Promise<boolean> {
  const p = getPool();
  const [rows] = await p.query<RowDataPacket[]>(
    `SELECT id FROM friendships
     WHERE status = 'accepted'
       AND ((user_id = :a AND friend_id = :b) OR (user_id = :b AND friend_id = :a))
     LIMIT 1`,
    { a, b },
  );
  return Boolean(rows[0]);
}
