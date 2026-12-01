import { config } from '../config.js';

type ShareApiResponse<T> = {
  success: boolean;
  code: number | string;
  msg: string;
  data: T;
};

type DownloadLink = { type: string; label: string; url: string };

export type UploadItem = {
  name: string;
  originalName: string;
  size: number;
  relativePath: string;
  source: string;
  downloadLinks: DownloadLink[];
};

function joinSharePath(...parts: string[]) {
  return parts
    .map((p) => p.replace(/^\/+|\/+$/g, ''))
    .filter(Boolean)
    .join('/');
}

/** 公网静态地址：https://host/static/share/CatCatCat/... */
export function publicShareUrl(relativeUnderRoot: string): string {
  const rel = joinSharePath(config.share.root, relativeUnderRoot);
  return `${config.share.publicBase.replace(/\/$/, '')}/static/share/${rel}`;
}

export function preferPublicUrl(item: UploadItem): string {
  const links = item.downloadLinks ?? [];
  const preferred =
    links.find((l) => l.type === 'public') ||
    links.find((l) => l.url.includes(config.share.publicBase)) ||
    links[0];
  if (preferred?.url) {
    // 统一改写为配置的公网前缀（上传通道可能是 localhost）
    const marker = '/static/share/';
    const idx = preferred.url.indexOf(marker);
    if (idx >= 0) {
      return `${config.share.publicBase.replace(/\/$/, '')}${preferred.url.slice(idx)}`;
    }
    return preferred.url;
  }
  return publicShareUrl(item.relativePath.replace(new RegExp(`^${config.share.root}/?`), ''));
}

/** 上传到 LAN Sharing。relativeDir 相对 CatCatCat 根，如 avatars / albums/u-xxx */
export async function shareUpload(
  relativeDir: string,
  filename: string,
  bytes: Buffer,
  contentType = 'application/octet-stream',
): Promise<UploadItem> {
  const relativePath = joinSharePath(config.share.root, relativeDir);
  const bases = [config.share.apiBase, config.share.apiFallback].filter(Boolean);
  let lastError: unknown;
  for (const base of bases) {
    try {
      const form = new FormData();
      form.append('relativePath', relativePath);
      form.append('files', new Blob([new Uint8Array(bytes)], { type: contentType }), filename);
      const res = await fetch(`${base.replace(/\/$/, '')}/api/share/upload`, {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(12_000),
      });
      const json = (await res.json()) as ShareApiResponse<UploadItem[]>;
      if (!res.ok || !json.success || !json.data?.[0]) {
        throw new Error(json.msg || `文件上传失败 (${res.status})`);
      }
      return json.data[0];
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('文件上传失败');
}

export async function shareFetch(publicUrl: string): Promise<Response> {
  const parsed = new URL(publicUrl);
  const bases = [config.share.publicBase, config.share.apiBase, config.share.apiFallback].filter(Boolean);
  let lastError: unknown;
  for (const base of [...new Set(bases)]) {
    try {
      const target = `${base.replace(/\/$/, '')}${parsed.pathname}`;
      const response = await fetch(target, { signal: AbortSignal.timeout(20_000) });
      if (!response.ok) throw new Error(`文件读取失败 (${response.status})`);
      return response;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('文件读取失败');
}

/** Convert one of our public share URLs back to a path accepted by shareDelete. */
export function shareRelativePathFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const pathname = new URL(url).pathname;
    const marker = `/static/share/${config.share.root}/`;
    const index = pathname.indexOf(marker);
    return index >= 0 ? decodeURIComponent(pathname.slice(index + marker.length)) : null;
  } catch {
    return null;
  }
}

export async function shareDelete(relativePathUnderRoot: string): Promise<void> {
  const clean = relativePathUnderRoot.replace(/^\/+|\/+$/g, '');
  const relativePath = clean === config.share.root || clean.startsWith(`${config.share.root}/`)
    ? clean
    : joinSharePath(config.share.root, clean);
  const bases = [config.share.apiBase, config.share.apiFallback].filter(Boolean);
  let lastError: unknown;
  for (const base of bases) {
    try {
      const res = await fetch(`${base.replace(/\/$/, '')}/api/share/delete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ relativePath }),
        signal: AbortSignal.timeout(12_000),
      });
      const json = (await res.json()) as ShareApiResponse<null>;
      if (!res.ok || !json.success) throw new Error(json.msg || `文件删除失败 (${res.status})`);
      return;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('文件删除失败');
}
