import { listMaps } from './api';

/** 随机挑一张地图，用于匹配 / 再来一局 */
export async function pickRandomMapId(): Promise<string> {
  const maps = await listMaps();
  if (maps.length === 0) throw new Error('还没有地图喵，去管理后台放一张吧～');
  return maps[Math.floor(Math.random() * maps.length)]!.id;
}
