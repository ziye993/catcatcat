import type { FastifyRequest } from 'fastify';

export async function requireAdmin(req: FastifyRequest): Promise<void> {
  const header = req.headers.authorization;
  if (!header) {
    const err = new Error('请先登录管理后台') as Error & { statusCode: number };
    err.statusCode = 401;
    throw err;
  }
  try {
    await req.jwtVerify();
  } catch {
    const err = new Error('登录已过期，请重新登录') as Error & { statusCode: number };
    err.statusCode = 401;
    throw err;
  }
  const payload = req.user as { role?: string };
  if (payload.role !== 'admin') {
    const err = new Error('需要管理员权限') as Error & { statusCode: number };
    err.statusCode = 401;
    throw err;
  }
}
