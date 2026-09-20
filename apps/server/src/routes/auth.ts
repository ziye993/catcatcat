import type { FastifyInstance } from 'fastify';
import bcrypt from 'bcryptjs';
import {
  findUserByAccount,
  findUserById,
  toPublicUser,
  touchLastLogin,
} from '../users/repo.js';

type LoginBody = {
  email?: string;
  account?: string;
  password?: string;
};

export async function registerAuthRoutes(app: FastifyInstance): Promise<void> {
  app.post<{ Body: LoginBody }>('/auth/login', async (req, reply) => {
    const account = (req.body?.account ?? req.body?.email ?? '').trim();
    const password = req.body?.password ?? '';

    if (!account || !password) {
      return reply.code(400).send({ error: '请输入账号和密码' });
    }

    const user = await findUserByAccount(account);
    if (!user || user.status !== 1) {
      return reply.code(401).send({ error: '账号或密码错误' });
    }

    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) {
      return reply.code(401).send({ error: '账号或密码错误' });
    }

    await touchLastLogin(user.id);

    const token = await reply.jwtSign(
      { sub: user.id, email: user.email, role: 'user' },
      { expiresIn: '7d' },
    );

    return {
      token,
      user: toPublicUser(user),
    };
  });

  app.get('/auth/me', async (req, reply) => {
    try {
      await req.jwtVerify();
    } catch {
      return reply.code(401).send({ error: '未登录或登录已过期' });
    }

    const payload = req.user as { sub?: string; role?: string };
    if (!payload.sub || payload.role !== 'user') {
      return reply.code(401).send({ error: '无效的登录凭证' });
    }

    const user = await findUserById(payload.sub);
    if (!user || user.status !== 1) {
      return reply.code(401).send({ error: '用户不存在或已禁用' });
    }

    return { user: toPublicUser(user) };
  });
}
