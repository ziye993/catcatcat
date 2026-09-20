-- ============================================================================
-- 《猫猫来了》完整数据库设计（MySQL 8+ / utf8mb4）
-- ----------------------------------------------------------------------------
-- 用法：在 MySQL 客户端整份复制粘贴执行即可（可重复执行）
-- 范围：登录鉴权、用户资料、英雄、好友、对局结算、日榜、勋章、相册、设置等
-- 演示账号密码统一为：123456
-- bcrypt：$2b$10$5MH2BUGGomWRImRFiVxFwOPhBLdgSyOusUOlf33G8VTAi1xzxyUc6
-- ============================================================================

CREATE DATABASE IF NOT EXISTS catcatcat
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE catcatcat;

-- 若已有旧版 users（login_type 仅 email），扩展枚举与手机号字段（可重复执行）
SET @db := DATABASE();
SET @sql := (
  SELECT IF(
    (SELECT COUNT(*) FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA=@db AND TABLE_NAME='users' AND COLUMN_NAME='phone') = 0,
    'ALTER TABLE users ADD COLUMN phone VARCHAR(32) NULL COMMENT ''手机号（预留）'' AFTER login_type, ADD UNIQUE KEY uk_users_phone (phone)',
    'SELECT ''users.phone already exists'' AS info'
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @sql := (
  SELECT IF(
    (SELECT COLUMN_TYPE FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA=@db AND TABLE_NAME='users' AND COLUMN_NAME='login_type') NOT LIKE '%wechat%',
    'ALTER TABLE users MODIFY COLUMN login_type ENUM(''email'',''phone'',''wechat'',''qq'') NOT NULL DEFAULT ''email'' COMMENT ''注册/登录渠道''',
    'SELECT ''users.login_type already extended'' AS info'
  )
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ============================================================================
-- 1. 地图（管理后台编辑；对局房间按 map_id 进入）
-- ============================================================================
CREATE TABLE IF NOT EXISTS maps (
  id            VARCHAR(36)  NOT NULL PRIMARY KEY COMMENT '地图 ID（UUID）',
  name          VARCHAR(128) NOT NULL COMMENT '地图显示名，如「暖阳草甸」',
  width         INT          NOT NULL COMMENT '画布宽度（px）',
  height        INT          NOT NULL COMMENT '画布高度（px）',
  max_players   INT          NOT NULL DEFAULT 4 COMMENT '房间人数上限',
  config        JSON         NOT NULL COMMENT '玩法配置：initialFish/pxPerFish/moveSpeedPx/matchStartAt 等',
  elements      JSON         NOT NULL COMMENT '地图元素：spawns/supplies/finish/decors',
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updated_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='赛道地图与玩法配置';

-- ============================================================================
-- 2. 用户账号（登录凭证；当前演示均为邮箱类型）
-- ============================================================================
CREATE TABLE IF NOT EXISTS users (
  id              CHAR(36)     NOT NULL PRIMARY KEY COMMENT '用户 ID',
  email           VARCHAR(191) NOT NULL COMMENT '登录邮箱（唯一）',
  password_hash   VARCHAR(255) NOT NULL COMMENT '密码 bcrypt 哈希',
  nickname        VARCHAR(64)  NOT NULL COMMENT '展示昵称（大厅默认名）',
  avatar_url      VARCHAR(512) NULL COMMENT '头像 URL',
  login_type      ENUM('email','phone','wechat','qq') NOT NULL DEFAULT 'email' COMMENT '注册/登录渠道',
  phone           VARCHAR(32)  NULL COMMENT '手机号（预留）',
  status          TINYINT      NOT NULL DEFAULT 1 COMMENT '1=正常 0=禁用',
  last_login_at   TIMESTAMP    NULL DEFAULT NULL COMMENT '最近登录时间',
  created_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '注册时间',
  updated_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  UNIQUE KEY uk_users_email (email),
  UNIQUE KEY uk_users_phone (phone),
  KEY idx_users_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户账号（鉴权）';

-- ============================================================================
-- 3. 用户资料（个人主页档案 / 统计；与 users 1:1）
--    对应界面：猫猫名称、性别、生日、地区、积分、胜场、排名、签名等
-- ============================================================================
CREATE TABLE IF NOT EXISTS user_profiles (
  user_id           CHAR(36)     NOT NULL PRIMARY KEY COMMENT '用户 ID → users.id',
  cat_name          VARCHAR(64)  NULL COMMENT '猫猫名称（如「芝士片」）',
  bio               VARCHAR(255) NULL COMMENT '个性签名',
  gender            VARCHAR(16)  NOT NULL DEFAULT '保密' COMMENT '性别：男/女/保密',
  birthday          DATE         NULL COMMENT '生日',
  region            VARCHAR(64)  NULL COMMENT '地区（如上海）',
  points            INT          NOT NULL DEFAULT 0 COMMENT '累计积分',
  wins              INT          NOT NULL DEFAULT 0 COMMENT '胜场数（第1名次数）',
  matches_played    INT          NOT NULL DEFAULT 0 COMMENT '参与对局总数',
  likes_received    INT          NOT NULL DEFAULT 0 COMMENT '获赞数（人气相关）',
  win_streak        INT          NOT NULL DEFAULT 0 COMMENT '当前连胜',
  best_win_streak   INT          NOT NULL DEFAULT 0 COMMENT '历史最高连胜',
  fish_lifetime     INT          NOT NULL DEFAULT 0 COMMENT '生涯获得小鱼干总数',
  selected_hero_id  VARCHAR(32)  NULL COMMENT '当前选用英雄 ID → heroes.id',
  presence          ENUM('online','away','ingame','offline') NOT NULL DEFAULT 'offline' COMMENT '在线状态（好友列表）',
  created_at        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_profile_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  KEY idx_profiles_points (points DESC),
  KEY idx_profiles_presence (presence)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户主页资料与生涯统计';

-- ============================================================================
-- 4b. 地图图鉴（建筑/角色驱动选人与地图摆放；地基/线路只读种子）
-- ============================================================================
CREATE TABLE IF NOT EXISTS atlas_entries (
  id                CHAR(36)     NOT NULL PRIMARY KEY,
  category          ENUM('building','foundation','character','route') NOT NULL,
  name              VARCHAR(128) NOT NULL,
  code              VARCHAR(64)  NOT NULL COMMENT '逻辑代码；角色 code = heroes.id',
  cover_url         VARCHAR(512) NOT NULL DEFAULT '' COMMENT '封面，可空待补图',
  system_flag       TINYINT      NOT NULL DEFAULT 0 COMMENT '1=系统只读',
  sort_order        INT          NOT NULL DEFAULT 0,
  can_interact      TINYINT      NOT NULL DEFAULT 0,
  facing8_json      JSON         NULL COMMENT '八面静帧',
  facing8_idle_json JSON         NULL COMMENT '八面待机动画',
  facing8_move_json JSON         NULL COMMENT '八面位移帧（角色）',
  fixed_anims_json  JSON         NULL COMMENT '固定动画槽 idle/entrance/...',
  custom_anims_json JSON         NULL COMMENT '[{code,name,url}]',
  asset_versions_json JSON       NULL COMMENT '各资源槽当前+前两版，文件位于共享服务器',
  created_at        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_atlas_cat_code (category, code),
  KEY idx_atlas_category (category, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='地图元素图鉴';

-- ============================================================================
-- 4. 英雄图鉴（选角页；由角色图鉴同步）
-- ============================================================================
CREATE TABLE IF NOT EXISTS heroes (
  id          VARCHAR(32)  NOT NULL PRIMARY KEY COMMENT '英雄 ID：orange/black/siamese…',
  name        VARCHAR(64)  NOT NULL COMMENT '显示名：橘喵~',
  breed       VARCHAR(128) NOT NULL COMMENT '品种文案',
  talent      VARCHAR(128) NOT NULL COMMENT '天赋文案',
  avatar_url  VARCHAR(512) NOT NULL COMMENT '头像图',
  speed       TINYINT      NOT NULL COMMENT '速度 1-10',
  agility     TINYINT      NOT NULL COMMENT '敏捷 1-10',
  stamina     TINYINT      NOT NULL COMMENT '耐力 1-10',
  luck        TINYINT      NOT NULL COMMENT '幸运 1-10',
  sort_order  INT          NOT NULL DEFAULT 0 COMMENT '展示排序',
  is_active   TINYINT      NOT NULL DEFAULT 1 COMMENT '是否可选',
  created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='可选猫猫英雄图鉴';

-- ============================================================================
-- 5. 用户已解锁英雄（MVP 可全员解锁；后期可做收集）
-- ============================================================================
CREATE TABLE IF NOT EXISTS user_heroes (
  user_id     CHAR(36)    NOT NULL COMMENT '用户 ID',
  hero_id     VARCHAR(32) NOT NULL COMMENT '英雄 ID',
  unlocked_at TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '解锁时间',
  PRIMARY KEY (user_id, hero_id),
  CONSTRAINT fk_uh_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_uh_hero FOREIGN KEY (hero_id) REFERENCES heroes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户英雄解锁关系';

-- ============================================================================
-- 6. 好友关系
--    status=pending：发起方 user_id → 接收方 friend_id 待处理
--    status=accepted：双向好友（存一条，user_id < friend_id 约定可选）
-- ============================================================================
CREATE TABLE IF NOT EXISTS friendships (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id     CHAR(36)        NOT NULL COMMENT '发起方 / 较小 ID 方',
  friend_id   CHAR(36)        NOT NULL COMMENT '接收方 / 较大 ID 方',
  status      ENUM('pending','accepted','blocked') NOT NULL DEFAULT 'pending' COMMENT '关系状态',
  created_at  TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_friend_pair (user_id, friend_id),
  KEY idx_friend_user (user_id, status),
  KEY idx_friend_peer (friend_id, status),
  CONSTRAINT fk_friend_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_friend_peer FOREIGN KEY (friend_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='好友 / 申请 / 拉黑';

-- ============================================================================
-- 7. 派对邀请（好友邀请加入派对赛 / 再来一局）
-- ============================================================================
CREATE TABLE IF NOT EXISTS party_invites (
  id              CHAR(36)     NOT NULL PRIMARY KEY COMMENT '邀请 ID',
  from_user_id    CHAR(36)     NOT NULL COMMENT '发起人',
  to_user_id      CHAR(36)     NOT NULL COMMENT '被邀请人',
  map_id          VARCHAR(36)  NULL COMMENT '目标地图（可空=任意）',
  room_id         VARCHAR(64)  NULL COMMENT '目标房间（运行时）',
  message         VARCHAR(255) NOT NULL DEFAULT '邀请你加入派对赛！' COMMENT '邀请文案',
  status          ENUM('pending','accepted','declined','expired') NOT NULL DEFAULT 'pending',
  expires_at      TIMESTAMP    NULL DEFAULT NULL COMMENT '过期时间',
  created_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_invite_to (to_user_id, status),
  CONSTRAINT fk_invite_from FOREIGN KEY (from_user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_invite_to FOREIGN KEY (to_user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='好友派对赛邀请';

-- ============================================================================
-- 8. 对局主表（game_over 时落库；内存房间只负责实时演算）
-- ============================================================================
CREATE TABLE IF NOT EXISTS matches (
  id            CHAR(36)     NOT NULL PRIMARY KEY COMMENT '对局 ID',
  room_id       VARCHAR(64)  NOT NULL COMMENT '运行时房间 ID',
  map_id        VARCHAR(36)  NOT NULL COMMENT '地图 ID',
  player_count  INT          NOT NULL DEFAULT 0 COMMENT '参与人数',
  started_at    TIMESTAMP    NULL DEFAULT NULL COMMENT '开跑时间',
  ended_at      TIMESTAMP    NULL DEFAULT NULL COMMENT '结算时间',
  status        ENUM('running','finished','aborted') NOT NULL DEFAULT 'finished' COMMENT '对局状态',
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_matches_map (map_id),
  KEY idx_matches_ended (ended_at),
  CONSTRAINT fk_match_map FOREIGN KEY (map_id) REFERENCES maps(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='对局记录（结算归档）';

-- ============================================================================
-- 9. 对局玩家明细（冒险日记 / 结算排行榜来源）
-- ============================================================================
CREATE TABLE IF NOT EXISTS match_players (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  match_id        CHAR(36)        NOT NULL COMMENT '对局 ID',
  user_id         CHAR(36)        NULL COMMENT '登录用户（游客可空）',
  nickname        VARCHAR(64)     NOT NULL COMMENT '当局昵称',
  hero_id         VARCHAR(32)     NULL COMMENT '选用英雄',
  color           VARCHAR(32)     NULL COMMENT '猫咪颜色标识',
  spawn_id        VARCHAR(64)     NULL COMMENT '抢到的起点',
  route_json      JSON            NULL COMMENT '最终路线折点',
  fish_final      INT             NOT NULL DEFAULT 0 COMMENT '结算鱼干',
  finish_time_ms  INT             NULL COMMENT '到达终点用时（毫秒）',
  place           INT             NULL COMMENT '名次（1=冠军）',
  points_awarded  INT             NOT NULL DEFAULT 0 COMMENT '本局获得积分',
  created_at      TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_mp_match (match_id),
  KEY idx_mp_user (user_id, created_at),
  CONSTRAINT fk_mp_match FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
  CONSTRAINT fk_mp_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='对局玩家结算明细';

-- ============================================================================
-- 10. 当局类别奖项（鱼干大王 / 闪电飞毛腿 / 派对之星）
-- ============================================================================
CREATE TABLE IF NOT EXISTS match_awards (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  match_id      CHAR(36)        NOT NULL COMMENT '对局 ID',
  category      ENUM('fish','speed','party') NOT NULL COMMENT '奖项类别',
  user_id       CHAR(36)        NULL COMMENT '获奖用户',
  nickname      VARCHAR(64)     NOT NULL COMMENT '获奖昵称快照',
  title         VARCHAR(64)     NOT NULL COMMENT '展示标题：鱼干大王/闪电飞毛腿/派对之星',
  value_num     INT             NULL COMMENT '数值：鱼干数 / 用时ms / 人气票等',
  value_label   VARCHAR(128)    NULL COMMENT '展示文案：吃了 N 个小鱼干',
  extra_json    JSON            NULL COMMENT '派对类附加：popularity_votes/interaction_count',
  created_at    TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_match_category (match_id, category),
  CONSTRAINT fk_award_match FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='单局分类颁奖（喵之王冠三类）';

-- ============================================================================
-- 11. 日榜（昨日排行榜 / 昨日积分王 / 大厅明星猫猫）
-- ============================================================================
CREATE TABLE IF NOT EXISTS daily_rankings (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  board_date  DATE            NOT NULL COMMENT '榜单日期（自然日）',
  user_id     CHAR(36)        NOT NULL COMMENT '用户 ID',
  score       INT             NOT NULL DEFAULT 0 COMMENT '当日积分',
  rank_no     INT             NOT NULL COMMENT '名次（1 起）',
  wins_day    INT             NOT NULL DEFAULT 0 COMMENT '当日胜场',
  is_champion TINYINT         NOT NULL DEFAULT 0 COMMENT '是否当日积分王',
  created_at  TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_daily_user (board_date, user_id),
  UNIQUE KEY uk_daily_rank (board_date, rank_no),
  KEY idx_daily_champ (board_date, is_champion),
  CONSTRAINT fk_daily_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='每日积分排行榜';

-- ============================================================================
-- 12. 勋章定义 + 用户勋章
-- ============================================================================
CREATE TABLE IF NOT EXISTS medal_defs (
  code         VARCHAR(64)  NOT NULL PRIMARY KEY COMMENT '勋章代码',
  title        VARCHAR(64)  NOT NULL COMMENT '标题：初来乍到',
  description  VARCHAR(255) NOT NULL COMMENT '描述：首次登录游戏',
  icon_url     VARCHAR(512) NOT NULL COMMENT '图标',
  sort_order   INT          NOT NULL DEFAULT 0,
  is_active    TINYINT      NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='勋章图鉴定义';

CREATE TABLE IF NOT EXISTS user_medals (
  user_id      CHAR(36)    NOT NULL,
  medal_code   VARCHAR(64) NOT NULL,
  unlocked_at  TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '解锁时间；未解锁不插行也可',
  PRIMARY KEY (user_id, medal_code),
  CONSTRAINT fk_um_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_um_medal FOREIGN KEY (medal_code) REFERENCES medal_defs(code) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户已解锁勋章';

-- ============================================================================
-- 13. 相册（个人主页相册 / 他人主页照片墙）
-- ============================================================================
CREATE TABLE IF NOT EXISTS album_photos (
  id          CHAR(36)     NOT NULL PRIMARY KEY,
  user_id     CHAR(36)     NOT NULL COMMENT '所属用户',
  url         VARCHAR(512) NOT NULL COMMENT '图片地址',
  title       VARCHAR(128) NULL COMMENT '标题：极速出击！',
  taken_at    DATE         NULL COMMENT '拍摄/展示日期',
  sort_order  INT          NOT NULL DEFAULT 0,
  like_count  INT          NOT NULL DEFAULT 0 COMMENT '点赞数',
  created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_album_user (user_id, sort_order),
  CONSTRAINT fk_album_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户相册照片';

-- ============================================================================
-- 14. 冒险日记（可对 match_players 查询生成；此表便于置顶/高亮）
-- ============================================================================
CREATE TABLE IF NOT EXISTS adventure_diary (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id       CHAR(36)        NOT NULL,
  match_id      CHAR(36)        NULL COMMENT '关联对局（可空=手动）',
  play_date     DATE            NOT NULL COMMENT '日记日期',
  match_type    VARCHAR(32)     NOT NULL DEFAULT '派对赛' COMMENT '类型文案',
  place_label   VARCHAR(32)     NOT NULL COMMENT '名次文案：第1名',
  medal_emoji   VARCHAR(16)     NULL COMMENT '奖牌 emoji',
  points_delta  INT             NOT NULL DEFAULT 0 COMMENT '积分变化：+52',
  is_highlight  TINYINT         NOT NULL DEFAULT 0 COMMENT '是否高亮展示',
  created_at    TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_diary_user (user_id, play_date DESC),
  CONSTRAINT fk_diary_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='冒险日记（个人主页时间线）';

-- ============================================================================
-- 15. 用户设置（可与本地缓存同步；服务端权威可选）
-- ============================================================================
CREATE TABLE IF NOT EXISTS user_settings (
  user_id            CHAR(36)     NOT NULL PRIMARY KEY,
  bgm_enabled        TINYINT      NOT NULL DEFAULT 1 COMMENT '背景音乐开关',
  sfx_enabled        TINYINT      NOT NULL DEFAULT 1 COMMENT '游戏音效开关',
  volume             TINYINT      NOT NULL DEFAULT 80 COMMENT '主音量 0-100',
  anim_enabled       TINYINT      NOT NULL DEFAULT 1 COMMENT '动画效果',
  quality            ENUM('low','mid','high') NOT NULL DEFAULT 'high' COMMENT '画质',
  invite_notify      TINYINT      NOT NULL DEFAULT 1 COMMENT '游戏邀请通知',
  event_notify       TINYINT      NOT NULL DEFAULT 0 COMMENT '活动通知',
  home_track_id      VARCHAR(64)  NULL COMMENT '大厅 BGM 曲目 ID',
  battle_track_id    VARCHAR(64)  NULL COMMENT '对战 BGM 曲目 ID',
  locale             VARCHAR(16)  NOT NULL DEFAULT 'zh-CN' COMMENT '语言',
  updated_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_settings_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户游戏设置';

-- ============================================================================
-- 16. 匹配惩罚（准备阶段逃跑等；文档中的队列冷却）
-- ============================================================================
CREATE TABLE IF NOT EXISTS match_penalties (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id     CHAR(36)        NULL,
  nickname    VARCHAR(64)     NOT NULL COMMENT '昵称键（兼容游客）',
  reason      VARCHAR(64)     NOT NULL DEFAULT 'prep_dodge' COMMENT '惩罚原因',
  until_at    TIMESTAMP       NOT NULL COMMENT '惩罚结束时间',
  created_at  TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_penalty_nick (nickname, until_at),
  KEY idx_penalty_user (user_id, until_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='匹配队列惩罚';

-- ############################################################################
-- 初始数据 INSERT（可重复执行：ON DUPLICATE KEY UPDATE）
-- ############################################################################

-- —— 英雄图鉴 ——
INSERT INTO heroes (id, name, breed, talent, avatar_url, speed, agility, stamina, luck, sort_order) VALUES
  ('orange',  '橘喵~',  '中华田园橘猫', '极速冲刺 ⚡️', '/design/figma/hero-av-1.png', 8, 6, 7, 5, 1),
  ('black',   '黑喵~',  '英短黑猫', '暗影潜行 🌑', '/design/figma/hero-av-2.png', 6, 8, 6, 7, 2),
  ('siamese', '暹罗喵~', '暹罗猫',           '灵巧跳跃 🎯', '/design/figma/hero-av-3.png', 7, 9, 5, 6, 3),
  ('white',   '白喵~',  '异国短毛白猫',                 '幸运星光 ✨', '/design/figma/hero-av-4.png', 5, 6, 7, 9, 4),
  ('gray',    '灰喵~',  '俄罗斯蓝猫',                   '冷静续航 🛡️', '/design/figma/hero-av-5.png', 6, 5, 9, 6, 5),
  ('calico',  '三花喵~', '三花猫',                      '全能派对 🎉', '/design/figma/hero-av-6.png', 7, 7, 7, 7, 6)
ON DUPLICATE KEY UPDATE
  name=VALUES(name), breed=VALUES(breed), talent=VALUES(talent),
  avatar_url=VALUES(avatar_url), speed=VALUES(speed), agility=VALUES(agility),
  stamina=VALUES(stamina), luck=VALUES(luck), sort_order=VALUES(sort_order);

-- —— 勋章定义 ——
INSERT INTO medal_defs (code, title, description, icon_url, sort_order) VALUES
  ('first_login',   '初来乍到',   '首次登录游戏',     '/design/figma/icon-badge-award.svg', 1),
  ('win_streak_3',  '连胜三场',   '获得3次连胜',      '/design/figma/icon-trophy-badge.svg', 2),
  ('fish_hoarder',  '鱼干达人',   '囤积小鱼干99',     '/design/figma/icon-snail.svg', 3),
  ('popular',       '人气王',     '获得点赞50',       '/design/figma/icon-x-circle.svg', 4),
  ('speed_pioneer', '极速先锋',   '单局最快到达终点', '/design/figma/icon-zap.svg', 5),
  ('fish_collector','小鱼干收藏家','生涯鱼干破千',    '/design/figma/icon-star-gold.svg', 6),
  ('warm_companion','暖心陪伴',   '好友互动达人',     '/design/figma/icon-paw.svg', 7)
ON DUPLICATE KEY UPDATE
  title=VALUES(title), description=VALUES(description),
  icon_url=VALUES(icon_url), sort_order=VALUES(sort_order);

-- —— 演示用户（密码均为 123456）——
INSERT INTO users (id, email, password_hash, nickname, avatar_url, login_type, status) VALUES
  ('u-demo-001', 'demo@catcatcat.dev',     '$2b$10$5MH2BUGGomWRImRFiVxFwOPhBLdgSyOusUOlf33G8VTAi1xzxyUc6', '演示猫',   '/design/figma/profile-avatar.png',    'email', 1),
  ('u-demo-002', 'orange@catcatcat.dev',   '$2b$10$5MH2BUGGomWRImRFiVxFwOPhBLdgSyOusUOlf33G8VTAi1xzxyUc6', '芝士片',   '/design/figma/profile-avatar.png',    'email', 1),
  ('u-demo-003', 'miaomiao@catcatcat.dev', '$2b$10$5MH2BUGGomWRImRFiVxFwOPhBLdgSyOusUOlf33G8VTAi1xzxyUc6', '小花猫',   '/design/figma/cat-card-mid-left.png',  'email', 1),
  ('u-demo-004', 'luna@catcatcat.dev',     '$2b$10$5MH2BUGGomWRImRFiVxFwOPhBLdgSyOusUOlf33G8VTAi1xzxyUc6', '月光',     '/design/figma/cat-card-mid-right.png', 'email', 1),
  ('u-demo-005', 'admin@catcatcat.dev',    '$2b$10$5MH2BUGGomWRImRFiVxFwOPhBLdgSyOusUOlf33G8VTAi1xzxyUc6', '管理员猫', '/design/figma/login-cat.svg',         'email', 1),
  ('u-demo-006', 'mianhua@catcatcat.dev',  '$2b$10$5MH2BUGGomWRImRFiVxFwOPhBLdgSyOusUOlf33G8VTAi1xzxyUc6', '棉花糖',   '/design/figma/friend-av-1.png',       'email', 1),
  ('u-demo-007', 'soda@catcatcat.dev',     '$2b$10$5MH2BUGGomWRImRFiVxFwOPhBLdgSyOusUOlf33G8VTAi1xzxyUc6', '橘子汽水', '/design/figma/friend-av-4.png',       'email', 1),
  ('u-demo-008', 'niangao@catcatcat.dev',  '$2b$10$5MH2BUGGomWRImRFiVxFwOPhBLdgSyOusUOlf33G8VTAi1xzxyUc6', '年糕糯米', '/design/figma/friend-av-5.png',       'email', 1)
ON DUPLICATE KEY UPDATE
  password_hash=VALUES(password_hash),
  nickname=VALUES(nickname),
  avatar_url=VALUES(avatar_url),
  login_type=VALUES(login_type),
  status=VALUES(status);

-- —— 用户资料 ——
INSERT INTO user_profiles (
  user_id, cat_name, bio, gender, birthday, region,
  points, wins, matches_played, likes_received, win_streak, best_win_streak,
  fish_lifetime, selected_hero_id, presence
) VALUES
  ('u-demo-001', '演示喵',   '欢迎来到猫猫来了！',           '保密', '2001-01-01', '杭州',  520, 12, 30, 8,  1, 3,  860,  'orange',  'online'),
  ('u-demo-002', '芝士片',   '猫猫赛跑第一名！🏆',           '保密', '2000-05-20', '上海', 1280, 45, 90, 52, 7, 7, 3200,  'orange',  'online'),
  ('u-demo-003', '小花猫',   '今天也要摸摸鱼干~',           '女',   '1999-08-08', '北京',  980, 28, 60, 20, 2, 5, 2100,  'calico',  'away'),
  ('u-demo-004', '月光',     '夜里跑得更快',                 '女',   '2002-11-11', '广州',  760, 18, 40, 15, 0, 4, 1500,  'siamese', 'offline'),
  ('u-demo-005', '管理员猫', '负责铲屎与平衡性',             '保密', NULL,         '深圳',  100,  1,  5,  3, 0, 1,  200,  'gray',    'offline'),
  ('u-demo-006', '棉花糖',   '软软的也很快',                 '女',   '2003-02-14', '成都',  640, 15, 35, 12, 1, 3, 1200,  'white',   'online'),
  ('u-demo-007', '橘子汽水', '气泡跑法了解一下',             '男',   '2001-07-07', '南京',  588, 14, 32, 10, 0, 2, 1100,  'orange',  'ingame'),
  ('u-demo-008', '年糕糯米', '黏人但不粘路线',               '保密', '2000-12-25', '武汉',  430,  9, 22,  6, 0, 2,  900,  'black',   'offline')
ON DUPLICATE KEY UPDATE
  cat_name=VALUES(cat_name), bio=VALUES(bio), gender=VALUES(gender),
  birthday=VALUES(birthday), region=VALUES(region), points=VALUES(points),
  wins=VALUES(wins), matches_played=VALUES(matches_played),
  likes_received=VALUES(likes_received), win_streak=VALUES(win_streak),
  best_win_streak=VALUES(best_win_streak), fish_lifetime=VALUES(fish_lifetime),
  selected_hero_id=VALUES(selected_hero_id), presence=VALUES(presence);

-- —— 全员解锁全部英雄 ——
INSERT IGNORE INTO user_heroes (user_id, hero_id)
SELECT u.id, h.id FROM users u CROSS JOIN heroes h
WHERE u.id LIKE 'u-demo-%';

-- —— 好友关系（芝士片为中心社交圈）——
INSERT INTO friendships (user_id, friend_id, status) VALUES
  ('u-demo-002', 'u-demo-001', 'accepted'),
  ('u-demo-002', 'u-demo-003', 'accepted'),
  ('u-demo-002', 'u-demo-006', 'accepted'),
  ('u-demo-002', 'u-demo-007', 'accepted'),
  ('u-demo-002', 'u-demo-008', 'accepted'),
  ('u-demo-001', 'u-demo-003', 'accepted'),
  ('u-demo-003', 'u-demo-006', 'accepted'),
  ('u-demo-004', 'u-demo-002', 'pending'),  -- 月光 → 芝士片 待处理
  ('u-demo-005', 'u-demo-002', 'pending')   -- 管理员 → 芝士片 待处理
ON DUPLICATE KEY UPDATE status=VALUES(status);

-- —— 用户设置 ——
INSERT INTO user_settings (user_id, bgm_enabled, sfx_enabled, volume, home_track_id, battle_track_id) VALUES
  ('u-demo-001', 1, 1, 80, 'home-paw-1', 'battle-paw-1'),
  ('u-demo-002', 1, 1, 80, 'home-paw-1', 'battle-paw-1'),
  ('u-demo-003', 1, 1, 70, 'home-cloud-1', 'battle-paw-2'),
  ('u-demo-004', 1, 1, 60, 'home-cloud-2', 'battle-paw-1'),
  ('u-demo-005', 1, 1, 50, 'home-paw-1', 'battle-paw-1'),
  ('u-demo-006', 1, 1, 80, 'home-paw-2', 'battle-paw-2'),
  ('u-demo-007', 1, 1, 90, 'home-cloud-3', 'battle-paw-1'),
  ('u-demo-008', 0, 1, 40, 'home-paw-1', 'battle-paw-1')
ON DUPLICATE KEY UPDATE volume=VALUES(volume);

-- —— 勋章解锁（芝士片几乎集齐；人气王留给未解锁展示）——
INSERT INTO user_medals (user_id, medal_code) VALUES
  ('u-demo-001', 'first_login'),
  ('u-demo-002', 'first_login'),
  ('u-demo-002', 'win_streak_3'),
  ('u-demo-002', 'fish_hoarder'),
  ('u-demo-002', 'speed_pioneer'),
  ('u-demo-002', 'fish_collector'),
  ('u-demo-003', 'first_login'),
  ('u-demo-003', 'win_streak_3'),
  ('u-demo-004', 'first_login'),
  ('u-demo-006', 'first_login'),
  ('u-demo-007', 'first_login'),
  ('u-demo-008', 'first_login')
ON DUPLICATE KEY UPDATE unlocked_at=VALUES(unlocked_at);

-- —— 相册 ——
INSERT INTO album_photos (id, user_id, url, title, taken_at, sort_order, like_count) VALUES
  ('alb-002-1', 'u-demo-002', '/design/figma/album-1.png', '极速出击！', '2024-10-12', 1, 18),
  ('alb-002-2', 'u-demo-002', '/design/figma/album-2.png', '鱼干丰收',   '2024-10-08', 2, 12),
  ('alb-002-3', 'u-demo-002', '/design/figma/album-3.png', '草甸午后',   '2024-09-30', 3, 9),
  ('alb-002-4', 'u-demo-002', '/design/figma/album-4.png', '派对合影',   '2024-09-21', 4, 25),
  ('alb-002-5', 'u-demo-002', '/design/figma/album-5.png', '终点冲线',   '2024-09-15', 5, 14),
  ('alb-002-6', 'u-demo-002', '/design/figma/album-6.png', '连胜纪念',   '2024-09-01', 6, 30),
  ('alb-003-1', 'u-demo-003', '/design/figma/album-1.png', '第一次夺冠', '2024-10-01', 1, 6),
  ('alb-001-1', 'u-demo-001', '/design/figma/album-2.png', '新手报道',   '2024-10-10', 1, 2)
ON DUPLICATE KEY UPDATE title=VALUES(title), url=VALUES(url), like_count=VALUES(like_count);

-- —— 昨日日榜（用「昨天」日期；应用层按 CURDATE()-1 查询）——
INSERT INTO daily_rankings (board_date, user_id, score, rank_no, wins_day, is_champion) VALUES
  (DATE_SUB(CURDATE(), INTERVAL 1 DAY), 'u-demo-002', 342, 1, 5, 1),
  (DATE_SUB(CURDATE(), INTERVAL 1 DAY), 'u-demo-003', 298, 2, 3, 0),
  (DATE_SUB(CURDATE(), INTERVAL 1 DAY), 'u-demo-006', 256, 3, 2, 0),
  (DATE_SUB(CURDATE(), INTERVAL 1 DAY), 'u-demo-007', 220, 4, 2, 0),
  (DATE_SUB(CURDATE(), INTERVAL 1 DAY), 'u-demo-001', 198, 5, 1, 0),
  (DATE_SUB(CURDATE(), INTERVAL 1 DAY), 'u-demo-008', 180, 6, 1, 0),
  (DATE_SUB(CURDATE(), INTERVAL 1 DAY), 'u-demo-004', 165, 7, 1, 0)
ON DUPLICATE KEY UPDATE score=VALUES(score), rank_no=VALUES(rank_no), wins_day=VALUES(wins_day), is_champion=VALUES(is_champion);

-- —— 示例对局 + 明细 + 奖项 + 日记（依赖至少一张地图；无地图则跳过对局种子）——
-- 若库中尚无地图，先启动一次服务自动写入「暖阳草甸」，或后台创建后再执行下方。

SET @seed_map_id := (SELECT id FROM maps ORDER BY created_at ASC LIMIT 1);

INSERT INTO matches (id, room_id, map_id, player_count, started_at, ended_at, status)
SELECT 'm-demo-001', 'room-demo-001', @seed_map_id, 4,
       DATE_SUB(NOW(), INTERVAL 2 DAY), DATE_SUB(NOW(), INTERVAL 2 DAY) + INTERVAL 6 MINUTE, 'finished'
WHERE @seed_map_id IS NOT NULL
ON DUPLICATE KEY UPDATE player_count=VALUES(player_count), status=VALUES(status);

DELETE FROM match_players WHERE match_id='m-demo-001';
INSERT INTO match_players (match_id, user_id, nickname, hero_id, fish_final, finish_time_ms, place, points_awarded)
SELECT * FROM (
  SELECT 'm-demo-001' AS match_id, 'u-demo-002' AS user_id, '芝士片' AS nickname, 'orange' AS hero_id, 96 AS fish_final, 185000 AS finish_time_ms, 1 AS place, 52 AS points_awarded UNION ALL
  SELECT 'm-demo-001', 'u-demo-003', '小花猫',   'calico',  80, 192000, 2, 35 UNION ALL
  SELECT 'm-demo-001', 'u-demo-006', '棉花糖',   'white',   72, 201000, 3, 28 UNION ALL
  SELECT 'm-demo-001', 'u-demo-001', '演示猫',   'orange',  55, 220000, 4, 16
) AS t
WHERE @seed_map_id IS NOT NULL
  AND EXISTS (SELECT 1 FROM matches WHERE id='m-demo-001');

-- 清理后重插奖项/日记，保证可重复执行
DELETE FROM match_awards WHERE match_id='m-demo-001';
INSERT INTO match_awards (match_id, category, user_id, nickname, title, value_num, value_label, extra_json)
SELECT * FROM (
  SELECT 'm-demo-001', 'fish',  'u-demo-002', '芝士片', '鱼干大王',   96,     '吃了 96 个小鱼干', NULL UNION ALL
  SELECT 'm-demo-001', 'speed', 'u-demo-002', '芝士片', '闪电飞毛腿', 185000, '用时 3:05',       NULL UNION ALL
  SELECT 'm-demo-001', 'party', 'u-demo-006', '棉花糖', '派对之星',   42,     '人气票 42',       CAST('{"popularity_votes":42,"interaction_count":18}' AS JSON)
) AS a
WHERE EXISTS (SELECT 1 FROM matches WHERE id='m-demo-001');

DELETE FROM adventure_diary WHERE user_id IN ('u-demo-001','u-demo-002','u-demo-003') AND (match_id='m-demo-001' OR match_id IS NULL);
INSERT INTO adventure_diary (user_id, match_id, play_date, match_type, place_label, medal_emoji, points_delta, is_highlight) VALUES
  ('u-demo-002', 'm-demo-001', DATE_SUB(CURDATE(), INTERVAL 2 DAY), '派对赛', '第1名', '🏆', 52, 1),
  ('u-demo-003', 'm-demo-001', DATE_SUB(CURDATE(), INTERVAL 2 DAY), '派对赛', '第2名', '🥈', 35, 0),
  ('u-demo-001', 'm-demo-001', DATE_SUB(CURDATE(), INTERVAL 2 DAY), '派对赛', '第4名', NULL, 16, 0),
  ('u-demo-002', NULL, DATE_SUB(CURDATE(), INTERVAL 1 DAY), '派对赛', '第3名', '🥉', 28, 0),
  ('u-demo-002', NULL, DATE_SUB(CURDATE(), INTERVAL 3 DAY), '派对赛', '第2名', '🥈', 35, 0);

-- ============================================================================
-- 演示账号速查
--   demo@catcatcat.dev     / 123456  演示猫
--   orange@catcatcat.dev   / 123456  芝士片（资料最完整：相册/勋章/日榜冠军）
--   miaomiao@catcatcat.dev / 123456  小花猫
--   luna@catcatcat.dev     / 123456  月光
--   admin@catcatcat.dev    / 123456  管理员猫
--   mianhua@catcatcat.dev  / 123456  棉花糖
--   soda@catcatcat.dev     / 123456  橘子汽水
--   niangao@catcatcat.dev  / 123456  年糕糯米
-- ============================================================================
