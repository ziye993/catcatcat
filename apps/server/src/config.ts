import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function loadEnvFile(filePath: string): number {
  if (!fs.existsSync(filePath)) return 0;
  let text = fs.readFileSync(filePath, 'utf8');
  // strip UTF-8 BOM / normalize newlines
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  text = text.replace(/^\uFEFF/, '');
  let loaded = 0;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
      loaded += 1;
    }
  }
  return loaded;
}

const rootEnv = path.resolve(__dirname, '../../../.env');
const localEnv = path.resolve(__dirname, '../../.env');
const loadedRoot = loadEnvFile(rootEnv);
const loadedLocal = loadEnvFile(localEnv);

export const config = {
  port: Number(process.env.PORT ?? 3001),
  host: process.env.HOST ?? '0.0.0.0',
  adminPassword: process.env.ADMIN_PASSWORD ?? 'admin123',
  jwtSecret: process.env.JWT_SECRET ?? 'dev-secret-change-me',
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  mysql: {
    host: process.env.MYSQL_HOST ?? '127.0.0.1',
    fallbackHost: process.env.MYSQL_HOST_FALLBACK || '',
    port: Number(process.env.MYSQL_PORT ?? 3306),
    user: process.env.MYSQL_USER ?? 'catcatcat',
    password: process.env.MYSQL_PASSWORD ?? 'catcatcat',
    database: process.env.MYSQL_DATABASE ?? 'catcatcat',
  },
  /** 测试用：>0 时强制匹配开局人数（例如 1=一人可开） */
  matchStartAtOverride: Number(process.env.MATCH_START_AT ?? 0) || 0,
  /**
   * 击掌超时是否踢出未确认玩家。
   * 开发默认 false（未击掌也可继续玩）；上线设 PREP_KICK_DODGERS=1。
   */
  prepKickDodgers:
    process.env.PREP_KICK_DODGERS === '1' || process.env.PREP_KICK_DODGERS === 'true',
  tickHz: 60,
  /**
   * LAN Sharing 文件服务：
   * - apiBase：服务端上传用（建议本机/局域网可写地址，如 http://127.0.0.1:30014）
   * - publicBase：写入业务库 / 前端展示用的公网前缀
   * - root：共享根下的项目目录，对应 /static/share/{root}/...
   */
  share: {
    apiBase: process.env.SHARE_API_BASE ?? 'https://ziye993.cn:40014',
    apiFallback: process.env.SHARE_API_BASE_FALLBACK ?? '',
    publicBase: process.env.SHARE_PUBLIC_BASE ?? 'https://ziye993.cn:40014',
    root: process.env.SHARE_ROOT ?? 'CatCatCat',
  },
};

console.log(
  `[config] .env keys=${loadedRoot + loadedLocal} | MySQL ${config.mysql.user}@${config.mysql.host}:${config.mysql.port}/${config.mysql.database}` +
    (config.matchStartAtOverride > 0 ? ` | MATCH_START_AT=${config.matchStartAtOverride}` : '') +
    (config.prepKickDodgers ? ' | PREP_KICK_DODGERS=on' : ' | PREP_KICK_DODGERS=off') +
    ` | SHARE ${config.share.apiBase} → ${config.share.publicBase}/static/share/${config.share.root}`,
);
