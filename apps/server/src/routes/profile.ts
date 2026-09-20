import type { FastifyInstance } from 'fastify';
import multipart from '@fastify/multipart';
import { requireUser } from '../auth/requireUser.js';
import { preferPublicUrl, shareDelete, shareRelativePathFromUrl, shareUpload } from '../share/client.js';
import { toPublicUser, updateUserAvatar } from '../users/repo.js';
import { deleteAlbumPhoto, getAlbumPhoto, insertAlbumPhoto, listAlbumPhotos } from '../users/albumRepo.js';
import { buildFullProfile } from '../users/metaRepo.js';

const IMAGE_MIME = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']);
const MAX_BYTES = 8 * 1024 * 1024;
const MULTIPART_MAX_BYTES = 100 * 1024 * 1024;

function extFromMime(mime: string, original = '') {
  const fromName = original.includes('.') ? original.slice(original.lastIndexOf('.')).toLowerCase() : '';
  if (fromName && ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(fromName)) return fromName;
  switch (mime) {
    case 'image/png':
      return '.png';
    case 'image/webp':
      return '.webp';
    case 'image/gif':
      return '.gif';
    default:
      return '.jpg';
  }
}

function safeFilename(name: string) {
  return name.replace(/[^\w.\u4e00-\u9fff-]+/g, '_').slice(0, 80) || 'photo.jpg';
}

export async function registerProfileRoutes(app: FastifyInstance): Promise<void> {
  await app.register(multipart, {
    // Atlas videos share this multipart parser; individual routes enforce their own limits.
    limits: { fileSize: MULTIPART_MAX_BYTES, files: 1 },
  });

  app.get('/auth/profile', async (req, reply) => {
    try {
      const user = await requireUser(req);
      const profile = await buildFullProfile(user);
      return { profile };
    } catch (e) {
      const err = e as Error & { statusCode?: number };
      return reply.code(err.statusCode ?? 401).send({ error: err.message });
    }
  });

  app.post('/auth/avatar', async (req, reply) => {
    let user;
    try {
      user = await requireUser(req);
    } catch (e) {
      const err = e as Error & { statusCode?: number };
      return reply.code(err.statusCode ?? 401).send({ error: err.message });
    }

    const file = await req.file();
    if (!file) return reply.code(400).send({ error: '请选择图片文件' });

    const mime = file.mimetype || 'application/octet-stream';
    if (!IMAGE_MIME.has(mime)) {
      return reply.code(400).send({ error: '仅支持 png / jpg / webp / gif' });
    }

    const buf = await file.toBuffer();
    if (buf.length > MAX_BYTES) {
      return reply.code(400).send({ error: '图片不能超过 8MB' });
    }

    const ext = extFromMime(mime, file.filename);
    const filename = `${user.id}${ext}`;

    try {
      const uploaded = await shareUpload('avatars', filename, buf, mime);
      const url = preferPublicUrl(uploaded);
      const updated = await updateUserAvatar(user.id, url);
      const previousPath = shareRelativePathFromUrl(user.avatar_url);
      if (previousPath && !uploaded.relativePath.endsWith(`/${previousPath}`)) {
        await shareDelete(previousPath).catch((error) => req.log.warn(error, '旧头像文件清理失败'));
      }
      return { user: toPublicUser(updated!), url };
    } catch (e) {
      req.log.error(e);
      return reply.code(502).send({
        error: e instanceof Error ? e.message : '头像上传失败',
      });
    }
  });

  app.get('/auth/album', async (req, reply) => {
    let user;
    try {
      user = await requireUser(req);
    } catch (e) {
      const err = e as Error & { statusCode?: number };
      return reply.code(err.statusCode ?? 401).send({ error: err.message });
    }
    try {
      const photos = await listAlbumPhotos(user.id);
      return { photos };
    } catch (e) {
      req.log.error(e);
      return reply.code(500).send({ error: '相册读取失败' });
    }
  });

  app.post('/auth/album', async (req, reply) => {
    let user;
    try {
      user = await requireUser(req);
    } catch (e) {
      const err = e as Error & { statusCode?: number };
      return reply.code(err.statusCode ?? 401).send({ error: err.message });
    }

    const file = await req.file();
    if (!file) return reply.code(400).send({ error: '请选择图片文件' });

    const mime = file.mimetype || 'application/octet-stream';
    if (!IMAGE_MIME.has(mime)) {
      return reply.code(400).send({ error: '仅支持 png / jpg / webp / gif' });
    }

    const buf = await file.toBuffer();
    if (buf.length > MAX_BYTES) {
      return reply.code(400).send({ error: '图片不能超过 8MB' });
    }

    const ext = extFromMime(mime, file.filename);
    const base = safeFilename(file.filename || `photo${ext}`).replace(/\.[^.]+$/, '') || 'photo';
    const filename = `${Date.now()}-${base}${ext}`;
    const titleField = (file.fields?.title as { value?: string } | undefined)?.value;

    try {
      const uploaded = await shareUpload(`albums/${user.id}`, filename, buf, mime);
      const url = preferPublicUrl(uploaded);
      const photo = await insertAlbumPhoto({
        userId: user.id,
        url,
        title: titleField?.trim() || null,
      });
      return { photo };
    } catch (e) {
      req.log.error(e);
      return reply.code(502).send({
        error: e instanceof Error ? e.message : '相册上传失败',
      });
    }
  });

  app.delete<{ Params: { id: string } }>('/auth/album/:id', async (req, reply) => {
    let user;
    try {
      user = await requireUser(req);
    } catch (e) {
      const err = e as Error & { statusCode?: number };
      return reply.code(err.statusCode ?? 401).send({ error: err.message });
    }
    const photo = await getAlbumPhoto(user.id, req.params.id);
    const ok = await deleteAlbumPhoto(user.id, req.params.id);
    if (!ok) return reply.code(404).send({ error: '照片不存在' });
    const relativePath = shareRelativePathFromUrl(photo?.url);
    if (relativePath) {
      await shareDelete(relativePath).catch((error) => req.log.warn(error, '相册源文件清理失败'));
    }
    return { ok: true };
  });
}
