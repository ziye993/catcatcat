import type { FastifyInstance } from 'fastify';
import { findUserById } from '../users/repo.js';
import { buildFullProfile, getDailyRankings } from '../users/metaRepo.js';
import { getLatestMatchPlayers, sortMatchRows } from '../users/matchRepo.js';
import { listHeroes } from '../users/heroesRepo.js';

export async function registerMetaRoutes(app: FastifyInstance): Promise<void> {
  /** 昨日（或指定日）积分榜 */
  app.get<{ Querystring: { date?: string } }>('/rankings/daily', async (req) => {
    return getDailyRankings(req.query.date);
  });

  /** 大厅明星猫猫：取昨日榜前 N */
  app.get<{ Querystring: { limit?: string } }>('/home/stars', async (req) => {
    const limit = Math.min(8, Math.max(1, Number(req.query.limit ?? 5) || 5));
    const board = await getDailyRankings();
    return {
      boardDate: board.boardDate,
      champion: board.champion,
      stars: board.rows.slice(0, limit),
    };
  });

  /** 最近一局分类排名（鱼干 / 速度 / 派对） */
  app.get<{ Params: { category: string } }>('/rankings/match/:category', async (req) => {
    const cat = req.params.category;
    const category =
      cat === 'speed' || cat === 'party' || cat === 'fish' ? cat : 'fish';
    const { matchId, rows } = await getLatestMatchPlayers();
    return {
      matchId,
      category,
      rows: sortMatchRows(rows, category),
    };
  });

  /** 可选英雄图鉴 */
  app.get('/heroes', async () => {
    return { heroes: await listHeroes() };
  });

  /** 他人主页 */
  app.get<{ Params: { id: string } }>('/users/:id/profile', async (req, reply) => {
    const user = await findUserById(req.params.id);
    if (!user || user.status !== 1) {
      return reply.code(404).send({ error: '用户不存在' });
    }
    const profile = await buildFullProfile(user);
    // 不把邮箱完整暴露给他人
    profile.user = {
      ...profile.user,
      email: profile.user.email.replace(/(.{2}).+(@.+)/, '$1***$2'),
    };
    return { profile };
  });
}
