import {
  SPECIAL_ASSETS,
  mapItemAssetUrl,
  mapItemDef,
  type DecorKind,
} from '@catcatcat/shared';

const cache = new Map<string, HTMLImageElement | null>();
const inflight = new Map<string, Promise<HTMLImageElement | null>>();

export function loadImage(url: string): Promise<HTMLImageElement | null> {
  if (cache.has(url)) return Promise.resolve(cache.get(url)!);
  const existing = inflight.get(url);
  if (existing) return existing;
  const p = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      cache.set(url, img);
      inflight.delete(url);
      resolve(img);
    };
    img.onerror = () => {
      cache.set(url, null);
      inflight.delete(url);
      resolve(null);
    };
    img.src = url;
  });
  inflight.set(url, p);
  return p;
}

export function getCachedImage(url: string): HTMLImageElement | null | undefined {
  return cache.get(url);
}

export function decorAssetUrl(kind: DecorKind | string): string | null {
  const asset = mapItemDef(kind)?.asset;
  return asset ? mapItemAssetUrl(asset) : null;
}

export function spawnAssetUrl(): string {
  return mapItemAssetUrl(SPECIAL_ASSETS.spawn.asset);
}

export function finishAssetUrl(): string {
  return mapItemAssetUrl(SPECIAL_ASSETS.finish.asset);
}

export function supplyAssetUrl(): string {
  return mapItemAssetUrl(SPECIAL_ASSETS.supply_fish.asset);
}

export const BG_URL = 'https://ziye993.cn:40014/static/share/CatCatCat/media/bg.png';
export const CAT_WALK_URL = 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/sprites/cat-walk.png';
const REMOTE_MEDIA_BASE = 'https://ziye993.cn:40014/static/share/CatCatCat/media';

let catWalkSheet: HTMLCanvasElement | null | undefined;
let catWalkLoading = false;

function keyOutBlack(img: HTMLImageElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.drawImage(img, 0, 0);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const px = image.data;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i] < 10 && px[i + 1] < 10 && px[i + 2] < 10) px[i + 3] = 0;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/** Walk sprite with black keyed out. `undefined` = still loading. */
export function getCatWalkSheet(): HTMLCanvasElement | null | undefined {
  if (catWalkSheet !== undefined) return catWalkSheet;
  const img = getCachedImage(CAT_WALK_URL);
  if (img === undefined) {
    if (!catWalkLoading) {
      catWalkLoading = true;
      void loadImage(CAT_WALK_URL).then((loaded) => {
        catWalkSheet = loaded ? keyOutBlack(loaded) : null;
      });
    }
    return undefined;
  }
  catWalkSheet = img ? keyOutBlack(img) : null;
  return catWalkSheet;
}

export function resolveBgUrl(url?: string | null): string {
  const u = (url ?? '').trim();
  if (!u || u === '/bg.png') return BG_URL;
  if (/^\/(design|mapItems|music|cats|models)\//.test(u)) return `${REMOTE_MEDIA_BASE}${u}`;
  return u;
}

/** Prefetch common map assets. */
export function prefetchMapAssets(kinds: string[] = [], bgUrl?: string | null) {
  void loadImage(resolveBgUrl(bgUrl));
  void loadImage(spawnAssetUrl());
  void loadImage(finishAssetUrl());
  void loadImage(supplyAssetUrl());
  void loadImage(CAT_WALK_URL);
  for (const k of kinds) {
    const url = decorAssetUrl(k);
    if (url) void loadImage(url);
  }
}
