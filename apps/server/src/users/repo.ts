import { randomUUID } from 'node:crypto';
import type { RowDataPacket, ResultSetHeader } from 'mysql2';
import { getPool } from '../db.js';

export type UserRow = {
  id: string;
  email: string;
  password_hash: string;
  nickname: string;
  avatar_url: string | null;
  login_type: 'email';
  status: number;
  last_login_at: Date | null;
  created_at: Date;
  updated_at: Date;
};

export type PublicUser = {
  id: string;
  email: string;
  nickname: string;
  avatarUrl: string | null;
  loginType: 'email';
};

export function toPublicUser(row: UserRow): PublicUser {
  return {
    id: row.id,
    email: row.email,
    nickname: row.nickname,
    avatarUrl: row.avatar_url,
    loginType: row.login_type,
  };
}

export async function findUserByEmail(email: string): Promise<UserRow | null> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT * FROM users WHERE email = :email LIMIT 1`,
    { email: email.trim().toLowerCase() },
  );
  return (rows[0] as UserRow | undefined) ?? null;
}

export async function findUserByNickname(nickname: string): Promise<UserRow | null> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT * FROM users WHERE nickname = :nickname LIMIT 1`,
    { nickname: nickname.trim() },
  );
  return (rows[0] as UserRow | undefined) ?? null;
}

/** Login identifier: email if it looks like one, otherwise nickname. */
export async function findUserByAccount(account: string): Promise<UserRow | null> {
  const ident = account.trim();
  if (!ident) return null;
  if (ident.includes('@')) return findUserByEmail(ident);
  return (await findUserByNickname(ident)) ?? findUserByEmail(ident);
}

export async function findUserById(id: string): Promise<UserRow | null> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT * FROM users WHERE id = :id LIMIT 1`,
    { id },
  );
  return (rows[0] as UserRow | undefined) ?? null;
}

export async function countUsers(): Promise<number> {
  const [rows] = await getPool().query<RowDataPacket[]>(`SELECT COUNT(*) AS n FROM users`);
  return Number(rows[0]?.n ?? 0);
}

export async function touchLastLogin(id: string): Promise<void> {
  await getPool().query<ResultSetHeader>(
    `UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE id = :id`,
    { id },
  );
}

export async function updateUserAvatar(id: string, avatarUrl: string): Promise<UserRow | null> {
  await getPool().query<ResultSetHeader>(
    `UPDATE users SET avatar_url = :avatarUrl WHERE id = :id`,
    { id, avatarUrl },
  );
  return findUserById(id);
}

export async function insertUser(input: {
  email: string;
  passwordHash: string;
  nickname: string;
  avatarUrl?: string | null;
}): Promise<UserRow> {
  const id = randomUUID();
  await getPool().query(
    `INSERT INTO users (id, email, password_hash, nickname, avatar_url, login_type, status)
     VALUES (:id, :email, :passwordHash, :nickname, :avatarUrl, 'email', 1)`,
    {
      id,
      email: input.email.trim().toLowerCase(),
      passwordHash: input.passwordHash,
      nickname: input.nickname,
      avatarUrl: input.avatarUrl ?? null,
    },
  );
  const user = await findUserById(id);
  if (!user) throw new Error('insert user failed');
  return user;
}
