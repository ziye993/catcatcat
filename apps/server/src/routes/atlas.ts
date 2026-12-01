import type { FastifyInstance } from 'fastify';
import type { AtlasCategory, UpsertAtlasEntryRequest } from '@catcatcat/shared';
import { ATLAS_CATEGORIES } from '@catcatcat/shared';
import { preferPublicUrl, shareDelete, shareFetch, shareUpload } from '../share/client.js';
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
  app.get<{ Params: { code: string } }>('/atlas/model/:code', async (req, reply) => {
    const entry = (await listAtlasEntries('character')).find((item) => item.code === req.params.code);
    const modelUrl = entry?.assetVersions.model?.[0]?.url;
    if (!modelUrl) return reply.code(404).send({ error: '角色模型不存在' });
    try {
      const response = await shareFetch(modelUrl);
      const bytes = Buffer.from(await response.arrayBuffer());
      return reply
        .header('Content-Type', 'model/gltf-binary')
        .header('Cache-Control', 'public, max-age=300')
        .send(bytes);
    } catch (error) {
      return reply.code(502).send({ error: error instanceof Error ? error.message : '模型读取失败' });
    }
  });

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
      let mime = file.mimetype || 'application/octet-stream';
      const model = slot === 'model';
      if (model && !/\.glb$/i.test(file.filename)) return reply.code(400).send({error:'模型仅支持 GLB 文件，请将材质和贴图打包在模型中'});
      const imageOnly = slot === 'cover' || slot.startsWith('facing:');
      if (!model && !(imageOnly ? IMAGE_MIME : ANIMATION_MIME).has(mime)) {
        return reply.code(400).send({
          error: imageOnly ? '该槽仅支持 png / jpg / webp / gif / svg' : '动画支持 png / jpg / webp / gif / svg / mp4 / webm',
        });
      }
      const buf = await file.toBuffer();
      if (buf.length > MAX_BYTES) return reply.code(400).send({ error: '文件不能超过 100MB' });
      if(model) {
        if(buf.length<20||buf.toString('ascii',0,4)!=='glTF'||buf.readUInt32LE(4)!==2||buf.readUInt32LE(8)!==buf.length)
          return reply.code(400).send({error:'无效的 GLB 2.0 模型文件'});
        try {
          const jsonLength=buf.readUInt32LE(12);
          if(buf.readUInt32LE(16)!==0x4e4f534a||jsonLength>buf.length-20)throw new Error();
          const data=JSON.parse(buf.toString('utf8',20,20+jsonLength));
          if(data.asset?.version!=='2.0')throw new Error();
          for(const resource of [...(data.buffers??[]),...(data.images??[])]) {
            if(resource.uri&&!String(resource.uri).startsWith('data:'))throw new Error();
          }
        } catch {return reply.code(400).send({error:'模型数据无效或包含外部贴图，请导出为资源内嵌的 GLB 2.0'});}
        mime='model/gltf-binary';
      }
      const ext = model ? '.glb' : extFromMime(mime, file.filename);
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
