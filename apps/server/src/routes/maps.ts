import type { FastifyInstance } from 'fastify';
import type { UpsertMapRequest } from '@catcatcat/shared';
import { createMap, deleteMap, getMap, listMaps, updateMap } from '../maps/repo.js';
import { requireAdmin } from '../auth/requireAdmin.js';
import { config } from '../config.js';

export async function registerMapRoutes(app: FastifyInstance): Promise<void> {
  app.get('/maps', async (req, reply) => {
    try {
      return await listMaps();
    } catch (err) {
      req.log.error(err);
      return reply.code(503).send({ error: '地图服务暂时不可用' });
    }
  });

  app.get<{ Params: { id: string } }>('/maps/:id', async (req, reply) => {
    const map = await getMap(req.params.id);
    if (!map) return reply.code(404).send({ error: '地图不存在' });
    return map;
  });

  app.post<{ Body: { password: string } }>('/admin/login', async (req, reply) => {
    const password = req.body?.password ?? '';
    if (password !== config.adminPassword) {
      return reply.code(401).send({ error: '密码错误' });
    }
    const token = await reply.jwtSign({ role: 'admin' }, { expiresIn: '7d' });
    return { token };
  });

  app.get('/admin/me', async (req) => {
    await requireAdmin(req);
    return { ok: true, role: 'admin' };
  });

  app.post<{ Body: UpsertMapRequest }>('/admin/maps', async (req, reply) => {
    await requireAdmin(req);
    const map = await createMap(req.body);
    return reply.code(201).send(map);
  });

  app.put<{ Params: { id: string }; Body: UpsertMapRequest }>('/admin/maps/:id', async (req, reply) => {
    await requireAdmin(req);
    const map = await updateMap(req.params.id, req.body);
    if (!map) return reply.code(404).send({ error: '地图不存在' });
    return map;
  });

  app.delete<{ Params: { id: string } }>('/admin/maps/:id', async (req, reply) => {
    await requireAdmin(req);
    const ok = await deleteMap(req.params.id);
    if (!ok) return reply.code(404).send({ error: '地图不存在' });
    return { ok: true };
  });
}
