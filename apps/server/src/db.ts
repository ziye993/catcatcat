import dns from 'node:dns/promises';
import mysql from 'mysql2/promise';
import type { RowDataPacket } from 'mysql2';
import { config } from './config.js';
import { SEED_PASSWORD_HASH, SEED_USERS } from './users/seed.js';
import { ensureMetaSchemaAndSeed } from './users/ensureMeta.js';

let pool: mysql.Pool | null = null;

const CONNECT_TIMEOUT_MS = 4000;
const INIT_ATTEMPTS = 6;

function mysqlHosts(): string[] {
  return [config.mysql.host, config.mysql.fallbackHost].filter(
    (host, index, all): host is string => Boolean(host) && all.indexOf(host) === index,
  );
}

function isFakeIp(address: string): boolean {
  return address.startsWith('198.18.') || address.startsWith('198.19.');
}

function isPrivateIp(address: string): boolean {
  return (
    address.startsWith('10.') ||
    address.startsWith('127.') ||
    address.startsWith('192.168.') ||
    address.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(address)
  );
}

async function orderedHosts(): Promise<string[]> {
  const hosts = mysqlHosts();
  const primary = hosts[0];
  const fallback = config.mysql.fallbackHost;
  if (!primary || !fallback || /^\d+\.\d+\.\d+\.\d+$/.test(primary)) return hosts;
  try {
    const { address } = await dns.lookup(primary);
    // Clash fake-ip, or public DNS while MySQL is only reachable on LAN.
    if (isFakeIp(address) || !isPrivateIp(address)) {
      console.warn(`[db] ${primary} resolved to ${address}, trying ${fallback} first`);
      return [fallback, ...hosts.filter((host) => host !== fallback)];
    }
  } catch {
    console.warn(`[db] ${primary} DNS failed, trying ${fallback} first`);
    return [fallback, ...hosts.filter((host) => host !== fallback)];
  }
  return hosts;
}

function poolOptions(host: string): mysql.PoolOptions {
  return {
    host,
    port: config.mysql.port,
    user: config.mysql.user,
    password: config.mysql.password,
    database: config.mysql.database,
    waitForConnections: true,
    connectionLimit: 10,
    namedPlaceholders: true,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10_000,
    connectTimeout: CONNECT_TIMEOUT_MS,
  };
}

export function getPool(): mysql.Pool {
  if (!pool) {
    pool = mysql.createPool(poolOptions(mysqlHosts()[0] ?? '127.0.0.1'));
  }
  return pool;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function openPool(host: string): Promise<mysql.Pool> {
  const next = mysql.createPool(poolOptions(host));
  try {
    await next.query('SELECT 1');
    return next;
  } catch (err) {
    await next.end().catch(() => undefined);
    throw err;
  }
}

async function ensureDatabaseExists(): Promise<void> {
  const hosts = mysqlHosts();
  let lastErr: unknown;
  for (const host of hosts) {
    const bootstrap = await mysql
      .createConnection({
        host,
        port: config.mysql.port,
        user: config.mysql.user,
        password: config.mysql.password,
        multipleStatements: true,
        enableKeepAlive: true,
        connectTimeout: CONNECT_TIMEOUT_MS,
      })
      .catch((err) => {
        lastErr = err;
        return null;
      });
    if (!bootstrap) continue;
    try {
      await bootstrap.query(
        `CREATE DATABASE IF NOT EXISTS \`${config.mysql.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
      );
      return;
    } finally {
      await bootstrap.end().catch(() => undefined);
    }
  }
  throw lastErr ?? new Error('Failed to create database');
}

function isMissingDatabase(err: unknown): boolean {
  return Boolean(err && typeof err === 'object' && 'code' in err && err.code === 'ER_BAD_DB_ERROR');
}

async function connectPool(): Promise<string> {
  const hosts = await orderedHosts();
  let lastErr: unknown;
  for (let attempt = 1; attempt <= INIT_ATTEMPTS; attempt++) {
    for (const host of hosts) {
      try {
        if (isMissingDatabase(lastErr)) {
          await ensureDatabaseExists();
        }
        if (pool) await pool.end().catch(() => undefined);
        pool = await openPool(host);
        return host;
      } catch (err) {
        lastErr = err;
        const code = err && typeof err === 'object' && 'code' in err ? String(err.code) : 'ERR';
        console.warn(
          `[db] ${config.mysql.user}@${host}:${config.mysql.port} failed (${code}) attempt ${attempt}/${INIT_ATTEMPTS}`,
        );
        if (isMissingDatabase(err)) {
          try {
            await ensureDatabaseExists();
            pool = await openPool(host);
            return host;
          } catch (createErr) {
            lastErr = createErr;
          }
        }
      }
    }
    if (attempt < INIT_ATTEMPTS) await sleep(Math.min(1000 * attempt, 4000));
  }
  throw lastErr instanceof Error ? lastErr : new Error('MySQL connection failed');
}

export async function initDb(): Promise<void> {
  const host = await connectPool();
  console.log(
    `[db] connected ${config.mysql.user}@${host}:${config.mysql.port}/${config.mysql.database}`,
  );

  const p = getPool();
  await p.query(`
    CREATE TABLE IF NOT EXISTS maps (
      id VARCHAR(36) PRIMARY KEY,
      name VARCHAR(128) NOT NULL,
      width INT NOT NULL,
      height INT NOT NULL,
      max_players INT NOT NULL DEFAULT 4,
      config JSON NOT NULL,
      elements JSON NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await p.query(`
    CREATE TABLE IF NOT EXISTS users (
      id CHAR(36) NOT NULL PRIMARY KEY,
      email VARCHAR(191) NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      nickname VARCHAR(64) NOT NULL,
      avatar_url VARCHAR(512) NULL,
      login_type ENUM('email') NOT NULL DEFAULT 'email',
      status TINYINT NOT NULL DEFAULT 1,
      last_login_at TIMESTAMP NULL DEFAULT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uk_users_email (email),
      KEY idx_users_status (status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await p.query(`
    CREATE TABLE IF NOT EXISTS album_photos (
      id CHAR(36) NOT NULL PRIMARY KEY,
      user_id CHAR(36) NOT NULL,
      url VARCHAR(512) NOT NULL,
      title VARCHAR(128) NULL,
      taken_at DATE NULL,
      sort_order INT NOT NULL DEFAULT 0,
      like_count INT NOT NULL DEFAULT 0,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_album_user (user_id, sort_order)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await ensureSeedUsers();
  await ensureMetaSchemaAndSeed();
}

async function ensureSeedUsers(): Promise<void> {
  const p = getPool();
  const [rows] = await p.query<RowDataPacket[]>(`SELECT COUNT(*) AS n FROM users`);
  const n = Number(rows[0]?.n ?? 0);
  if (n > 0) return;

  for (const u of SEED_USERS) {
    await p.query(
      `INSERT INTO users (id, email, password_hash, nickname, avatar_url, login_type, status)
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
  console.log(`已自动写入 ${SEED_USERS.length} 个演示用户（密码均为 123456）`);
}
