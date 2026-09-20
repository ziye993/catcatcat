import { randomUUID } from 'node:crypto';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { getPool } from '../db.js';

export type AlbumPhotoRow = {
  id: string;
  user_id: string;
  url: string;
  title: string | null;
  taken_at: string | null;
  sort_order: number;
  like_count: number;
  created_at: Date;
};

export type PublicAlbumPhoto = {
  id: string;
  url: string;
  title: string | null;
  takenAt: string | null;
  sortOrder: number;
  likeCount: number;
};

export function toPublicAlbum(row: AlbumPhotoRow): PublicAlbumPhoto {
  return {
    id: row.id,
    url: row.url,
    title: row.title,
    takenAt: row.taken_at,
    sortOrder: row.sort_order,
    likeCount: row.like_count,
  };
}

export async function listAlbumPhotos(userId: string): Promise<PublicAlbumPhoto[]> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT * FROM album_photos WHERE user_id = :userId ORDER BY sort_order ASC, created_at DESC`,
    { userId },
  );
  return (rows as AlbumPhotoRow[]).map(toPublicAlbum);
}

export async function getAlbumPhoto(userId: string, photoId: string): Promise<AlbumPhotoRow | null> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT * FROM album_photos WHERE id = :id AND user_id = :userId LIMIT 1`,
    { id: photoId, userId },
  );
  return (rows[0] as AlbumPhotoRow | undefined) ?? null;
}

export async function insertAlbumPhoto(input: {
  userId: string;
  url: string;
  title?: string | null;
}): Promise<PublicAlbumPhoto> {
  const id = randomUUID();
  const [maxRows] = await getPool().query<RowDataPacket[]>(
    `SELECT COALESCE(MAX(sort_order), 0) AS m FROM album_photos WHERE user_id = :userId`,
    { userId: input.userId },
  );
  const sortOrder = Number(maxRows[0]?.m ?? 0) + 1;
  const takenAt = new Date().toISOString().slice(0, 10);

  await getPool().query(
    `INSERT INTO album_photos (id, user_id, url, title, taken_at, sort_order, like_count)
     VALUES (:id, :userId, :url, :title, :takenAt, :sortOrder, 0)`,
    {
      id,
      userId: input.userId,
      url: input.url,
      title: input.title ?? null,
      takenAt,
      sortOrder,
    },
  );

  return {
    id,
    url: input.url,
    title: input.title ?? null,
    takenAt,
    sortOrder,
    likeCount: 0,
  };
}

export async function deleteAlbumPhoto(userId: string, photoId: string): Promise<boolean> {
  const [res] = await getPool().query<ResultSetHeader>(
    `DELETE FROM album_photos WHERE id = :id AND user_id = :userId`,
    { id: photoId, userId },
  );
  return res.affectedRows > 0;
}
