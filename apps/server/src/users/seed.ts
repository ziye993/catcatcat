/** bcrypt hash of plaintext "123456" (cost 10) — keep in sync with docs/schema.sql */
export const SEED_PASSWORD_HASH =
  '$2b$10$5MH2BUGGomWRImRFiVxFwOPhBLdgSyOusUOlf33G8VTAi1xzxyUc6';

export const SEED_USERS = [
  {
    id: 'u-demo-001',
    email: 'demo@catcatcat.dev',
    nickname: '演示猫',
    avatar_url: 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/profile-avatar.png',
  },
  {
    id: 'u-demo-002',
    email: 'orange@catcatcat.dev',
    nickname: '芝士片',
    avatar_url: 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/profile-avatar.png',
  },
  {
    id: 'u-demo-003',
    email: 'miaomiao@catcatcat.dev',
    nickname: '小花猫',
    avatar_url: 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/cat-card-mid-left.png',
  },
  {
    id: 'u-demo-004',
    email: 'luna@catcatcat.dev',
    nickname: '月光',
    avatar_url: 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/cat-card-mid-right.png',
  },
  {
    id: 'u-demo-005',
    email: 'admin@catcatcat.dev',
    nickname: '管理员猫',
    avatar_url: 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/login-cat.svg',
  },
] as const;
