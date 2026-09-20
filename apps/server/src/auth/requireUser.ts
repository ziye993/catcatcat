import type { FastifyRequest } from 'fastify';
import { findUserById, type UserRow } from '../users/repo.js';

export async function requireUser(req: FastifyRequest): Promise<UserRow> {
  await req.jwtVerify();
  const payload = req.user as { sub?: string; role?: string };
  if (!payload.sub || payload.role !== 'user') {
    const err = new Error('无效的登录凭证') as Error & { statusCode: number };
    err.statusCode = 401;
    throw err;
  }
  const user = await findUserById(payload.sub);
  if (!user || user.status !== 1) {
    const err = new Error('用户不存在或已禁用') as Error & { statusCode: number };
    err.statusCode = 401;
    throw err;
  }
  return user;
}
