import type { FastifyInstance } from 'fastify';
import type { AtlasCategory, UpsertAtlasEntryRequest } from '@catcatcat/shared';
import { ATLAS_CATEGORIES } from '@catcatcat/shared';
import { preferPublicUrl, shareDelete, shareUpload } from '../share/client.js';
import { requireAdmin } from '../auth/requireAdmin.js';
import {
  createAtlasEntry,
  activateAtlasAssetVersion,
  deleteAtlasEntry,
  getAtlasEntry,
  listAtlasEntries,
  setAtlasAsset,
  updateAtlasEntry,
} from '../atlas/repo.js';

const IMAGE_MIME = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif', 'image/svg+xml']);
const ANIMATION_MIME = new Set([...IMAGE_MIME, 'video/mp4', 'video/webm']);
const MAX_BYTES = 100 * 1024 * 1024;

function extFromMime(mime: string, original = '') {
  const fromName = original.includes('.') ? original.slice(original.lastIndexOf('.')).toLowerCase() : '';
  if (fromName && ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.mp4', '.webm'].includes(fromName)) return fromName;
  switch (mime) {
    case 'image/png':
      return '.png';
    case 'image/webp':
      return '.webp';
    case 'image/gif':
      return '.gif';
    case 'image/svg+xml':
      return '.svg';
    case 'video/mp4':
      return '.mp4';
    case 'video/webm':
      return '.webm';
    default:
      return '.jpg';
  }
}

function asCategory(raw: string | undefined): AtlasCategory | undefined {
  if (!raw) return undefined;
  return ATLAS_CATEGORIES.includes(raw as AtlasCategory) ? (raw as AtlasCategory) : undefined;
}

export async function registerAtlasRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Querystring: { category?: string } }>('/atlas', async (req) => {
    const category = asCategory(req.query.category);
    return { entries: await listAtlasEntries(category) };
  });

  app.get<{ Params: { id: string } }>('/atlas/:id', async (req, reply) => {
    const entry = await getAtlasEntry(req.params.id);
    if (!entry) return reply.code(404).send({ error: '图鉴条目不存在' });
    return entry;
  });

  app.post<{ Body: UpsertAtlasEntryRequest }>('/admin/atlas', async (req, reply) => {
    try {
      await requireAdmin(req);
      const entry = await createAtlasEntry(req.body);
      return reply.code(201).send(entry);
    } catch (e) {
      const err = e as Error & { statusCode?: number };
      return reply.code(err.statusCode ?? 500).send({ error: err.message });
    }
  });

  app.put<{ Params: { id: string }; Body: Partial<UpsertAtlasEntryRequest> }>(
    '/admin/atlas/:id',
    async (req, reply) => {
      try {
        await requireAdmin(req);
        const entry = await updateAtlasEntry(req.params.id, req.body);
        if (!entry) return reply.code(404).send({ error: '图鉴条目不存在' });
        return entry;
      } catch (e) {
        const err = e as Error & { statusCode?: number };
        return reply.code(err.statusCode ?? 500).send({ error: err.message });
      }
    },
  );

  app.delete<{ Params: { id: string } }>('/admin/atlas/:id', async (req, reply) => {
    try {
      await requireAdmin(req);
      const existing = await getAtlasEntry(req.params.id);
      const ok = await deleteAtlasEntry(req.params.id);
      if (!ok) return reply.code(404).send({ error: '图鉴条目不存在' });
      const paths = new Set(
        Object.values(existing?.assetVersions ?? {}).flat().map((item) => item.relativePath),
      );
      await Promise.allSettled([...paths].map((relativePath) => shareDelete(relativePath)));
      return { ok: true };
    } catch (e) {
      const err = e as Error & { statusCode?: number };
      return reply.code(err.statusCode ?? 500).send({ error: err.message });
    }
  });

  app.post<{ Params: { id: string; slot: string } }>(
    '/admin/atlas/:id/assets/:slot',
    async (req, reply) => {
      try {
        await requireAdmin(req);
      } catch (e) {
        const err = e as Error & { statusCode?: number };
        return reply.code(err.statusCode ?? 401).send({ error: err.message });
      }
      const entry = await getAtlasEntry(req.params.id);
      if (!entry) return reply.code(404).send({ error: '图鉴条目不存在' });
      const slot = req.params.slot;
      const file = await req.file();
      if (!file) return reply.code(400).send({ error: '请选择资源文件' });
      const mime = file.mimetype || 'application/octet-stream';
      const imageOnly = slot === 'cover' || slot.startsWith('facing:');
      if (!(imageOnly ? IMAGE_MIME : ANIMATION_MIME).has(mime)) {
        return reply.code(400).send({
          error: imageOnly ? '该槽仅支持 png / jpg / webp / gif / svg' : '动画支持 png / jpg / webp / gif / svg / mp4 / webm',
        });
      }
      const buf = await file.toBuffer();
      if (buf.length > MAX_BYTES) return reply.code(400).send({ error: '文件不能超过 100MB' });
      const ext = extFromMime(mime, file.filename);
      const filename = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}${ext}`;
      const safeSlot = slot.replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 80);
      const dir = `atlas/${entry.category}/${entry.code}/${safeSlot}`;
      let relativePath = '';
      try {
        const uploaded = await shareUpload(dir, filename, buf, mime);
        relativePath = uploaded.relativePath;
        const result = await setAtlasAsset(entry.id, slot, {
          url: preferPublicUrl(uploaded),
          relativePath,
          filename,
          mime,
          size: buf.length,
          uploadedAt: new Date().toISOString(),
        });
        if (!result) {
          await shareDelete(relativePath).catch(() => undefined);
          return reply.code(404).send({ error: '图鉴条目不存在' });
        }
        const cleanup = await Promise.allSettled(
          result.expired.map((asset) => shareDelete(asset.relativePath)),
        );
        const cleanupFailed = cleanup.filter((item) => item.status === 'rejected').length;
        return { entry: result.entry, cleanupFailed };
      } catch (e) {
        if (relativePath) await shareDelete(relativePath).catch(() => undefined);
        req.log.error(e);
        const err = e as Error & { statusCode?: number };
        return reply.code(err.statusCode ?? 502).send({ error: err.message || '上传失败' });
      }
    },
  );

  app.put<{ Params: { id: string; slot: string }; Body: { url?: string } }>(
    '/admin/atlas/:id/assets/:slot/current',
    async (req, reply) => {
      try {
        await requireAdmin(req);
        const url = String(req.body?.url ?? '');
        if (!url) return reply.code(400).send({ error: '缺少资源版本地址' });
        const entry = await activateAtlasAssetVersion(req.params.id, req.params.slot, url);
        if (!entry) return reply.code(404).send({ error: '图鉴条目不存在' });
        return { entry };
      } catch (e) {
        const err = e as Error & { statusCode?: number };
        return reply.code(err.statusCode ?? 500).send({ error: err.message });
      }
    },
  );
}
