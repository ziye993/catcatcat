import { findHeroById } from '../users/heroesRepo.js';
import { getProfile, listMedalsForUser } from '../users/metaRepo.js';
import { findUserById } from '../users/repo.js';

const FALLBACK_AVATAR = 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/home-avatar.png';
const FALLBACK_TITLE = '猫猫选手';

export type PlayerJoinMeta = {
  userId: string | null;
  avatarUrl: string;
  heroId: string | null;
  heroName: string;
  title: string;
};

export async function resolvePlayerMeta(
  userId: string | undefined,
  heroIdFromClient: string | undefined,
): Promise<PlayerJoinMeta> {
  let avatarUrl = FALLBACK_AVATAR;
  let heroId = (heroIdFromClient || '').trim() || null;
  let heroName = FALLBACK_TITLE;
  let title = FALLBACK_TITLE;

  if (userId) {
    const user = await findUserById(userId);
    if (user?.avatar_url) avatarUrl = user.avatar_url;
    const profile = await getProfile(userId);
    if (!heroId && profile?.selected_hero_id) heroId = profile.selected_hero_id;
    try {
      const medals = await listMedalsForUser(userId);
      const unlocked = medals.find((m) => !m.locked);
      if (unlocked) title = unlocked.title;
    } catch {
      /* medals table may be empty in early boot */
    }
  }

  if (heroId) {
    const hero = await findHeroById(heroId);
    if (hero) {
      heroName = hero.talent || hero.name;
      if (title === FALLBACK_TITLE) title = hero.talent || hero.name;
    }
  }

  return {
    userId: userId ?? null,
    avatarUrl,
    heroId,
    heroName,
    title,
  };
}
