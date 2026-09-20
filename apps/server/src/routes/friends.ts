import type { FastifyInstance } from 'fastify';
import { findUserById } from '../users/repo.js';
import {
  acceptFriend,
  listFriendsForUser,
  removeFriendship,
  requestFriend,
  searchUsers,
} from '../users/friendsRepo.js';

async function requireLogin(
  req: { jwtVerify: () => Promise<unknown>; user: unknown },
  reply: { code: (n: number) => { send: (b: unknown) => unknown } },
) {
  try {
    await req.jwtVerify();
  } catch {
    reply.code(401).send({ error: '未登录或登录已过期' });
    return null;
  }
  const payload = req.user as { sub?: string; role?: string };
  if (!payload.sub || payload.role !== 'user') {
    reply.code(401).send({ error: '无效的登录凭证' });
    return null;
  }
  const user = await findUserById(payload.sub);
  if (!user || user.status !== 1) {
    reply.code(401).send({ error: '用户不存在或已禁用' });
    return null;
  }
  return user;
}

export async function registerFriendRoutes(app: FastifyInstance): Promise<void> {
  app.get('/friends', async (req, reply) => {
    const user = await requireLogin(req, reply);
    if (!user) return;
    return { friends: await listFriendsForUser(user.id) };
  });

  app.get<{ Querystring: { q?: string } }>('/friends/search', async (req, reply) => {
    const user = await requireLogin(req, reply);
    if (!user) return;
    const q = (req.query.q ?? '').trim();
    if (q.length < 1) return { users: [] };
    return { users: await searchUsers(q, user.id) };
  });

  app.post<{ Body: { userId?: string } }>('/friends/request', async (req, reply) => {
    const user = await requireLogin(req, reply);
    if (!user) return;
    const peerId = (req.body?.userId ?? '').trim();
    if (!peerId) return reply.code(400).send({ error: '请指定用户' });
    const result = await requestFriend(user.id, peerId);
    if ('error' in result) return reply.code(400).send(result);
    return result;
  });

  app.post<{ Body: { friendshipId?: number } }>('/friends/accept', async (req, reply) => {
    const user = await requireLogin(req, reply);
    if (!user) return;
    const id = Number(req.body?.friendshipId);
    if (!Number.isFinite(id)) return reply.code(400).send({ error: '参数错误' });
    const result = await acceptFriend(user.id, id);
    if ('error' in result) return reply.code(400).send(result);
    return result;
  });

  app.delete<{ Params: { id: string } }>('/friends/:id', async (req, reply) => {
    const user = await requireLogin(req, reply);
    if (!user) return;
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return reply.code(400).send({ error: '参数错误' });
    const result = await removeFriendship(user.id, id);
    if ('error' in result) return reply.code(400).send(result);
    return result;
  });
}
