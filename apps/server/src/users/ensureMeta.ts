import type { RowDataPacket } from 'mysql2';
import { getPool } from '../db.js';
import { publicShareUrl } from '../share/client.js';
import { SEED_PASSWORD_HASH, SEED_USERS } from './seed.js';

const MEDALS = [
  ['first_login', '初来乍到', '首次登录游戏', 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-badge-award.svg', 1],
  ['win_streak_3', '连胜三场', '获得3次连胜', 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-trophy-badge.svg', 2],
  ['fish_hoarder', '鱼干达人', '囤积小鱼干99', 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-snail.svg', 3],
  ['popular', '人气王', '获得点赞50', 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-x-circle.svg', 4],
  ['speed_pioneer', '极速先锋', '单局最快到达终点', 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-zap.svg', 5],
  ['fish_collector', '小鱼干收藏家', '生涯鱼干破千', 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-star-gold.svg', 6],
  ['warm_companion', '暖心陪伴', '好友互动达人', 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/icon-paw.svg', 7],
] as const;

/** 补齐 meta 表结构与演示数据（可重复执行） */
export async function ensureMetaSchemaAndSeed(): Promise<void> {
  const p = getPool();

  await p.query(`
    CREATE TABLE IF NOT EXISTS user_profiles (
      user_id CHAR(36) NOT NULL PRIMARY KEY,
      cat_name VARCHAR(64) NULL,
      bio VARCHAR(255) NULL,
      gender VARCHAR(16) NOT NULL DEFAULT '保密',
      birthday DATE NULL,
      region VARCHAR(64) NULL,
      points INT NOT NULL DEFAULT 0,
      wins INT NOT NULL DEFAULT 0,
      matches_played INT NOT NULL DEFAULT 0,
      likes_received INT NOT NULL DEFAULT 0,
      win_streak INT NOT NULL DEFAULT 0,
      best_win_streak INT NOT NULL DEFAULT 0,
      fish_lifetime INT NOT NULL DEFAULT 0,
      selected_hero_id VARCHAR(32) NULL,
      presence ENUM('online','away','ingame','offline') NOT NULL DEFAULT 'offline',
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_profiles_points (points)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await p.query(`
    CREATE TABLE IF NOT EXISTS medal_defs (
      code VARCHAR(64) NOT NULL PRIMARY KEY,
      title VARCHAR(64) NOT NULL,
      description VARCHAR(255) NOT NULL,
      icon_url VARCHAR(512) NOT NULL,
      sort_order INT NOT NULL DEFAULT 0,
      is_active TINYINT NOT NULL DEFAULT 1
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await p.query(`
    CREATE TABLE IF NOT EXISTS user_medals (
      user_id CHAR(36) NOT NULL,
      medal_code VARCHAR(64) NOT NULL,
      unlocked_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, medal_code)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await p.query(`
    CREATE TABLE IF NOT EXISTS adventure_diary (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      user_id CHAR(36) NOT NULL,
      match_id CHAR(36) NULL,
      play_date DATE NOT NULL,
      match_type VARCHAR(32) NOT NULL DEFAULT '派对赛',
      place_label VARCHAR(32) NOT NULL,
      medal_emoji VARCHAR(16) NULL,
      points_delta INT NOT NULL DEFAULT 0,
      is_highlight TINYINT NOT NULL DEFAULT 0,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_diary_user (user_id, play_date)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await p.query(`
    CREATE TABLE IF NOT EXISTS daily_rankings (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      board_date DATE NOT NULL,
      user_id CHAR(36) NOT NULL,
      score INT NOT NULL DEFAULT 0,
      rank_no INT NOT NULL,
      wins_day INT NOT NULL DEFAULT 0,
      is_champion TINYINT NOT NULL DEFAULT 0,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uk_daily_user (board_date, user_id),
      UNIQUE KEY uk_daily_rank (board_date, rank_no)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // medals defs
  for (const [code, title, description, icon, sort] of MEDALS) {
    await p.query(
      `INSERT INTO medal_defs (code, title, description, icon_url, sort_order)
       VALUES (:code, :title, :description, :icon, :sort)
       ON DUPLICATE KEY UPDATE title=VALUES(title), description=VALUES(description),
         icon_url=VALUES(icon_url), sort_order=VALUES(sort_order)`,
      { code, title, description, icon, sort },
    );
  }

  // ensure demo users exist (in case only partial seed)
  for (const u of SEED_USERS) {
    await p.query(
      `INSERT IGNORE INTO users (id, email, password_hash, nickname, avatar_url, login_type, status)
       VALUES (:id, :email, :passwordHash, :nickname, :avatarUrl, 'email', 1)`,
      {
        id: u.id,
        email: u.email,
        passwordHash: SEED_PASSWORD_HASH,
        nickname: u.nickname,
        avatarUrl: u.avatar_url,
      },
    );
  }

  const extraUsers = [
    ['u-demo-006', 'mianhua@catcatcat.dev', '棉花糖', 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/friend-av-1.png'],
    ['u-demo-007', 'soda@catcatcat.dev', '橘子汽水', 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/friend-av-4.png'],
    ['u-demo-008', 'niangao@catcatcat.dev', '年糕糯米', 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/friend-av-5.png'],
  ] as const;
  for (const [id, email, nickname, avatar] of extraUsers) {
    await p.query(
      `INSERT IGNORE INTO users (id, email, password_hash, nickname, avatar_url, login_type, status)
       VALUES (:id, :email, :passwordHash, :nickname, :avatarUrl, 'email', 1)`,
      { id, email, passwordHash: SEED_PASSWORD_HASH, nickname, avatarUrl: avatar },
    );
  }

  const profiles: Array<{
    id: string;
    cat: string;
    bio: string;
    gender: string;
    birthday: string | null;
    region: string;
    points: number;
    wins: number;
    matches: number;
    likes: number;
    streak: number;
    best: number;
    fish: number;
    hero: string;
    presence: string;
  }> = [
    { id: 'u-demo-001', cat: '演示喵', bio: '欢迎来到猫猫来了！', gender: '保密', birthday: '2001-01-01', region: '杭州', points: 520, wins: 12, matches: 30, likes: 8, streak: 1, best: 3, fish: 860, hero: 'orange', presence: 'online' },
    { id: 'u-demo-002', cat: '芝士片', bio: '猫猫赛跑第一名！🏆', gender: '保密', birthday: '2000-05-20', region: '上海', points: 1280, wins: 45, matches: 90, likes: 52, streak: 7, best: 7, fish: 3200, hero: 'orange', presence: 'online' },
    { id: 'u-demo-003', cat: '小花猫', bio: '今天也要摸摸鱼干~', gender: '女', birthday: '1999-08-08', region: '北京', points: 980, wins: 28, matches: 60, likes: 20, streak: 2, best: 5, fish: 2100, hero: 'calico', presence: 'away' },
    { id: 'u-demo-004', cat: '月光', bio: '夜里跑得更快', gender: '女', birthday: '2002-11-11', region: '广州', points: 760, wins: 18, matches: 40, likes: 15, streak: 0, best: 4, fish: 1500, hero: 'siamese', presence: 'offline' },
    { id: 'u-demo-005', cat: '管理员猫', bio: '负责铲屎与平衡性', gender: '保密', birthday: null, region: '深圳', points: 100, wins: 1, matches: 5, likes: 3, streak: 0, best: 1, fish: 200, hero: 'gray', presence: 'offline' },
    { id: 'u-demo-006', cat: '棉花糖', bio: '软软的也很快', gender: '女', birthday: '2003-02-14', region: '成都', points: 640, wins: 15, matches: 35, likes: 12, streak: 1, best: 3, fish: 1200, hero: 'white', presence: 'online' },
    { id: 'u-demo-007', cat: '橘子汽水', bio: '气泡跑法了解一下', gender: '男', birthday: '2001-07-07', region: '南京', points: 588, wins: 14, matches: 32, likes: 10, streak: 0, best: 2, fish: 1100, hero: 'orange', presence: 'ingame' },
    { id: 'u-demo-008', cat: '年糕糯米', bio: '黏人但不粘路线', gender: '保密', birthday: '2000-12-25', region: '武汉', points: 430, wins: 9, matches: 22, likes: 6, streak: 0, best: 2, fish: 900, hero: 'black', presence: 'offline' },
  ];

  for (const pr of profiles) {
    await p.query(
      `INSERT INTO user_profiles (
         user_id, cat_name, bio, gender, birthday, region, points, wins, matches_played,
         likes_received, win_streak, best_win_streak, fish_lifetime, selected_hero_id, presence
       ) VALUES (
         :id, :cat, :bio, :gender, :birthday, :region, :points, :wins, :matches,
         :likes, :streak, :best, :fish, :hero, :presence
       )
       ON DUPLICATE KEY UPDATE
         cat_name=VALUES(cat_name), bio=VALUES(bio), gender=VALUES(gender),
         birthday=VALUES(birthday), region=VALUES(region), points=VALUES(points),
         wins=VALUES(wins), matches_played=VALUES(matches_played),
         likes_received=VALUES(likes_received), win_streak=VALUES(win_streak),
         best_win_streak=VALUES(best_win_streak), fish_lifetime=VALUES(fish_lifetime),
         selected_hero_id=VALUES(selected_hero_id), presence=VALUES(presence)`,
      pr,
    );
  }

  const unlocks: Array<[string, string]> = [
    ['u-demo-001', 'first_login'],
    ['u-demo-002', 'first_login'],
    ['u-demo-002', 'win_streak_3'],
    ['u-demo-002', 'fish_hoarder'],
    ['u-demo-002', 'speed_pioneer'],
    ['u-demo-002', 'fish_collector'],
    ['u-demo-003', 'first_login'],
    ['u-demo-003', 'win_streak_3'],
    ['u-demo-004', 'first_login'],
    ['u-demo-006', 'first_login'],
    ['u-demo-007', 'first_login'],
    ['u-demo-008', 'first_login'],
  ];
  for (const [userId, code] of unlocks) {
    await p.query(
      `INSERT IGNORE INTO user_medals (user_id, medal_code) VALUES (:userId, :code)`,
      { userId, code },
    );
  }

  // diary: only seed if user has none
  const [diaryCount] = await p.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS n FROM adventure_diary WHERE user_id = 'u-demo-002'`,
  );
  if (Number(diaryCount[0]?.n ?? 0) === 0) {
    await p.query(
      `INSERT INTO adventure_diary (user_id, match_id, play_date, match_type, place_label, medal_emoji, points_delta, is_highlight) VALUES
       ('u-demo-002', NULL, DATE_SUB(CURDATE(), INTERVAL 1 DAY), '派对赛', '第1名', '🏆', 52, 1),
       ('u-demo-002', NULL, DATE_SUB(CURDATE(), INTERVAL 2 DAY), '派对赛', '第3名', '🥉', 28, 0),
       ('u-demo-002', NULL, DATE_SUB(CURDATE(), INTERVAL 3 DAY), '派对赛', '第2名', '🥈', 35, 0),
       ('u-demo-001', NULL, DATE_SUB(CURDATE(), INTERVAL 2 DAY), '派对赛', '第4名', NULL, 16, 0),
       ('u-demo-003', NULL, DATE_SUB(CURDATE(), INTERVAL 2 DAY), '派对赛', '第2名', '🥈', 35, 0)`,
    );
  }

  // daily rankings for yesterday
  await p.query(
    `INSERT INTO daily_rankings (board_date, user_id, score, rank_no, wins_day, is_champion) VALUES
      (DATE_SUB(CURDATE(), INTERVAL 1 DAY), 'u-demo-002', 342, 1, 5, 1),
      (DATE_SUB(CURDATE(), INTERVAL 1 DAY), 'u-demo-003', 298, 2, 3, 0),
      (DATE_SUB(CURDATE(), INTERVAL 1 DAY), 'u-demo-006', 256, 3, 2, 0),
      (DATE_SUB(CURDATE(), INTERVAL 1 DAY), 'u-demo-007', 220, 4, 2, 0),
      (DATE_SUB(CURDATE(), INTERVAL 1 DAY), 'u-demo-001', 198, 5, 1, 0),
      (DATE_SUB(CURDATE(), INTERVAL 1 DAY), 'u-demo-008', 180, 6, 1, 0),
      (DATE_SUB(CURDATE(), INTERVAL 1 DAY), 'u-demo-004', 165, 7, 1, 0)
     ON DUPLICATE KEY UPDATE score=VALUES(score), rank_no=VALUES(rank_no),
       wins_day=VALUES(wins_day), is_champion=VALUES(is_champion)`,
  );

  // seed album for cheese if empty
  const [albCount] = await p.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS n FROM album_photos WHERE user_id = 'u-demo-002'`,
  );
  if (Number(albCount[0]?.n ?? 0) === 0) {
    await p.query(
      `INSERT INTO album_photos (id, user_id, url, title, taken_at, sort_order, like_count) VALUES
       ('alb-002-1', 'u-demo-002', 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/album-1.png', '极速出击！', '2024-10-12', 1, 18),
       ('alb-002-2', 'u-demo-002', 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/album-2.png', '鱼干丰收', '2024-10-08', 2, 12),
       ('alb-002-3', 'u-demo-002', 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/album-3.png', '草甸午后', '2024-09-30', 3, 9),
       ('alb-002-4', 'u-demo-002', 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/album-4.png', '派对合影', '2024-09-21', 4, 25),
       ('alb-002-5', 'u-demo-002', 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/album-5.png', '终点冲线', '2024-09-15', 5, 14),
       ('alb-002-6', 'u-demo-002', 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/album-6.png', '连胜纪念', '2024-09-01', 6, 30)`,
    );
  }

  await p.query(`
    CREATE TABLE IF NOT EXISTS friendships (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      user_id CHAR(36) NOT NULL,
      friend_id CHAR(36) NOT NULL,
      status ENUM('pending','accepted','blocked') NOT NULL DEFAULT 'pending',
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uk_friend_pair (user_id, friend_id),
      KEY idx_friend_user (user_id, status),
      KEY idx_friend_peer (friend_id, status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await p.query(`
    CREATE TABLE IF NOT EXISTS heroes (
      id VARCHAR(32) NOT NULL PRIMARY KEY,
      name VARCHAR(64) NOT NULL,
      breed VARCHAR(128) NOT NULL,
      talent VARCHAR(128) NOT NULL,
      avatar_url VARCHAR(512) NOT NULL,
      speed TINYINT NOT NULL,
      agility TINYINT NOT NULL,
      stamina TINYINT NOT NULL,
      luck TINYINT NOT NULL,
      sort_order INT NOT NULL DEFAULT 0,
      is_active TINYINT NOT NULL DEFAULT 1,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  const heroesSeed = [
    ['orange', '橘喵~', '中华田园橘猫', '极速冲刺 ⚡️', '', 8, 6, 7, 5, 1],
  ] as const;
  for (const [id, name, breed, talent, avatar, speed, agility, stamina, luck, sort] of heroesSeed) {
    await p.query(
      `INSERT INTO heroes (id, name, breed, talent, avatar_url, speed, agility, stamina, luck, sort_order, is_active)
       VALUES (:id, :name, :breed, :talent, :avatar, :speed, :agility, :stamina, :luck, :sort, 1)
       ON DUPLICATE KEY UPDATE name=VALUES(name), breed=VALUES(breed), talent=VALUES(talent),
         speed=VALUES(speed), agility=VALUES(agility),
         stamina=VALUES(stamina), luck=VALUES(luck), sort_order=VALUES(sort_order), is_active=1`,
      { id, name, breed, talent, avatar, speed, agility, stamina, luck, sort },
    );
  }
  // Deactivate legacy multi-hero seeds; atlas character list is source of truth
  await p.query(`UPDATE heroes SET is_active = 0 WHERE id <> 'orange'`);

  await p.query(`
    CREATE TABLE IF NOT EXISTS matches (
      id CHAR(36) NOT NULL PRIMARY KEY,
      room_id VARCHAR(64) NOT NULL,
      map_id VARCHAR(36) NOT NULL,
      player_count INT NOT NULL DEFAULT 0,
      started_at TIMESTAMP NULL DEFAULT NULL,
      ended_at TIMESTAMP NULL DEFAULT NULL,
      status ENUM('running','finished','aborted') NOT NULL DEFAULT 'finished',
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_matches_ended (ended_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await p.query(`
    CREATE TABLE IF NOT EXISTS match_players (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      match_id CHAR(36) NOT NULL,
      user_id CHAR(36) NULL,
      nickname VARCHAR(64) NOT NULL,
      hero_id VARCHAR(32) NULL,
      color VARCHAR(32) NULL,
      spawn_id VARCHAR(64) NULL,
      route_json JSON NULL,
      fish_final INT NOT NULL DEFAULT 0,
      finish_time_ms INT NULL,
      place INT NULL,
      points_awarded INT NOT NULL DEFAULT 0,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_mp_match (match_id),
      KEY idx_mp_user (user_id, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await p.query(`
    CREATE TABLE IF NOT EXISTS match_awards (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      match_id CHAR(36) NOT NULL,
      category ENUM('fish','speed','party') NOT NULL,
      user_id CHAR(36) NULL,
      nickname VARCHAR(64) NOT NULL,
      title VARCHAR(64) NOT NULL,
      value_num INT NULL,
      value_label VARCHAR(128) NULL,
      extra_json JSON NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uk_match_category (match_id, category)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  // friendships for orange (u-demo-002)
  const friendPairs: Array<[string, string, string]> = [
    ['u-demo-002', 'u-demo-006', 'accepted'],
    ['u-demo-002', 'u-demo-003', 'accepted'],
    ['u-demo-002', 'u-demo-001', 'accepted'],
    ['u-demo-002', 'u-demo-007', 'accepted'],
    ['u-demo-002', 'u-demo-008', 'accepted'],
    ['u-demo-002', 'u-demo-004', 'accepted'],
  ];
  for (const [a, b, status] of friendPairs) {
    await p.query(
      `INSERT IGNORE INTO friendships (user_id, friend_id, status) VALUES (:a, :b, :status)`,
      { a, b, status },
    );
  }
  // pending incoming to orange
  await p.query(
    `INSERT IGNORE INTO friendships (user_id, friend_id, status) VALUES ('u-demo-005', 'u-demo-002', 'pending')`,
  );
  await p.query(
    `INSERT IGNORE INTO friendships (user_id, friend_id, status) VALUES ('u-demo-004', 'u-demo-001', 'pending')`,
  );

  // demo finished match for category ranking
  const [matchCount] = await p.query<RowDataPacket[]>(`SELECT COUNT(*) AS n FROM matches`);
  if (Number(matchCount[0]?.n ?? 0) === 0) {
    const [maps] = await p.query<RowDataPacket[]>(`SELECT id FROM maps LIMIT 1`);
    const mapId = maps[0] ? String(maps[0].id) : 'warmup-meadow';
    const mid = 'match-demo-001';
    await p.query(
      `INSERT INTO matches (id, room_id, map_id, player_count, started_at, ended_at, status)
       VALUES (:id, 'room-demo', :mapId, 6, DATE_SUB(NOW(), INTERVAL 10 MINUTE), NOW(), 'finished')`,
      { id: mid, mapId },
    );
    const players = [
      ['u-demo-007', '橘子汽水', 28, 83000, 1, 52],
      ['u-demo-002', '芝士片', 22, 105000, 2, 35],
      ['u-demo-006', '棉花糖', 18, 121000, 3, 28],
      ['u-demo-003', '小花猫', 15, 135000, 4, 16],
      ['u-demo-001', '演示喵', 12, 150000, 5, 12],
      ['u-demo-008', '年糕糯米', 9, 168000, 6, 8],
    ] as const;
    for (const [uid, nick, fish, ms, place, pts] of players) {
      await p.query(
        `INSERT INTO match_players
           (match_id, user_id, nickname, fish_final, finish_time_ms, place, points_awarded)
         VALUES (:mid, :uid, :nick, :fish, :ms, :place, :pts)`,
        { mid, uid, nick, fish, ms, place, pts },
      );
    }
    await p.query(
      `INSERT INTO match_awards (match_id, category, user_id, nickname, title, value_num, value_label) VALUES
       (:mid, 'fish', 'u-demo-007', '橘子汽水', '鱼干大王', 28, '吃了 28 个小鱼干'),
       (:mid, 'speed', 'u-demo-007', '橘子汽水', '闪电飞毛腿', 83000, '用时 01:23'),
       (:mid, 'party', 'u-demo-007', '橘子汽水', '派对之星', 1, '第 1 名完赛')`,
      { mid },
    );
  }

  // One-time/idempotent migration for legacy bundled-media URLs. User uploads
  // already use their own remote share paths and do not match these prefixes.
  const mediaBase = publicShareUrl('media');
  await p.query(
    `UPDATE users SET avatar_url = CONCAT(:mediaBase, avatar_url)
     WHERE avatar_url LIKE '/design/%'`,
    { mediaBase },
  );
  await p.query(
    `UPDATE album_photos SET url = CONCAT(:mediaBase, url)
     WHERE url LIKE '/design/%'`,
    { mediaBase },
  );
  await p.query(
    `UPDATE medal_defs SET icon_url = CONCAT(:mediaBase, icon_url)
     WHERE icon_url LIKE '/design/%'`,
    { mediaBase },
  );

  console.log('[meta] 用户资料 / 勋章 / 日记 / 日榜 / 好友 / 对局种子已就绪');
}
