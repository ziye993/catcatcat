import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { DIRECTIONS, validateCharacter, type Character } from './characterAnimation';

export const CAT_HERO_IDS = ['orange', 'black', 'siamese', 'white', 'gray', 'calico'] as const;
export type CatHeroId = typeof CAT_HERO_IDS[number];
export type CatManifest = {
  schemaVersion: number; heroId?: string; version?: string; reviewStatus?: string;
  hero: Character; game: Character;
  game2x?: Character;
  qualityVariants?: { game2x?: Character };
  portrait: string; card: string; silhouette: string; fallback: string;
};
export type CatQuality = 'auto' | '1x' | '2x';
let qualityPreference: CatQuality = 'auto';
const qualityListeners = new Set<() => void>();
/** A session-only preference; production starts in automatic DPR selection. */
export function setCatQualityPreference(quality: CatQuality) { qualityPreference = quality; qualityListeners.forEach(listener => listener()); }
function automaticQuality(): '1x' | '2x' {
  if (typeof window === 'undefined') return '1x';
  const device = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return window.devicePixelRatio >= 1.5 && !device.connection?.saveData && (device.deviceMemory ?? 8) >= 4 ? '2x' : '1x';
}
function subscribeQuality(listener: () => void) {
  qualityListeners.add(listener); window.addEventListener('resize', listener);
  return () => { qualityListeners.delete(listener); window.removeEventListener('resize', listener); };
}
export function getPreferredCatQuality() { return qualityPreference === 'auto' ? automaticQuality() : qualityPreference; }
/** Preserve custom identities: a missing custom asset must never become a different cat. */
export function resolveCatHeroId(heroId?: string | null): string {
  if (!heroId) return 'orange';
  if (heroId === 'russian-blue' || heroId === 'grey') return 'gray';
  return /^[a-z0-9-]+$/i.test(heroId) ? heroId : 'unknown';
}
export function getCatAsset(heroId?: string | null) {
  const id = resolveCatHeroId(heroId), baseUrl = `/assets/cats/${id}/storybook-v1`;
  return { heroId: id, baseUrl, manifest: `${baseUrl}/manifest.json`, portrait: `${baseUrl}/portrait.webp`, card: `${baseUrl}/card.webp`, silhouette: `${baseUrl}/silhouette.webp`, fallback: `${baseUrl}/fallback.webp` };
}
const manifests = new Map<string, Promise<CatManifest>>();
const loadedManifests = new Map<string, CatManifest>();
const images = new Map<string, Promise<HTMLImageElement>>();
const decodedImages = new Map<string, HTMLImageElement>();
const fallbacks = new Map<string, Character>();
export function loadCatImage(src: string): Promise<HTMLImageElement> {
  const existing = images.get(src);
  if (existing) return existing;
  const pending = new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    let settled = false;
    const fail = (reason: string) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      image.onload = null; image.onerror = null;
      images.delete(src); decodedImages.delete(src);
      reject(new Error(`${reason} ${src}`));
    };
    // Decoding is part of loading: a corrupt or stalled 2x atlas must keep 1x visible.
    const timeout = window.setTimeout(() => { fail('Cat image timed out'); image.src = ''; }, 15000);
    image.onload = async () => {
      if (!image.naturalWidth) { fail('Empty cat image'); return; }
      try { await image.decode(); } catch { fail('Unable to decode cat image'); return; }
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      decodedImages.set(src, image);
      resolve(image);
    };
    image.onerror = () => fail('Unable to load cat image');
    image.src = src;
  });
  images.set(src, pending);
  return pending;
}
export function getLoadedCatImage(src: string) { return decodedImages.get(src); }
export function getLoadedCatManifest(heroId?: string | null) { return loadedManifests.get(resolveCatHeroId(heroId)); }
export function loadCatManifest(heroId?: string | null): Promise<CatManifest> {
  const asset = getCatAsset(heroId), existing = manifests.get(asset.heroId);
  if (existing) return existing;
  const pending = fetch(asset.manifest, { signal: AbortSignal.timeout(15000) }).then(async response => {
    if (!response.ok) throw new Error(`Cat manifest returned ${response.status}`);
    const raw = await response.json() as CatManifest;
    if (raw.schemaVersion !== 1 || !raw.hero || !raw.game) throw new Error('Invalid cat manifest');
    if (raw.heroId && (raw.heroId !== asset.heroId || raw.game.assetId !== raw.heroId || raw.hero.assetId !== raw.heroId)) throw new Error('Cat manifest identity does not match the requested hero');
    if (raw.reviewStatus === 'unapproved' || raw.reviewStatus === 'draft') throw new Error('Cat manifest is not approved for play');
    const local = (src: string) => {
      if (typeof src !== 'string' || !src || /(?:^|\/)\.\.(?:\/|$)|\\|%|^[a-z]+:/i.test(src)) throw new Error('Invalid local cat asset source');
      const resolved = src.startsWith('/') ? src : `${asset.baseUrl}/${src}`;
      if (!resolved.startsWith(`${asset.baseUrl}/`)) throw new Error('Cat asset source escapes its hero version');
      return resolved;
    };
    const result = { ...raw, portrait: local(raw.portrait), card: local(raw.card), silhouette: local(raw.silhouette), fallback: local(raw.fallback) };
    for (const mode of ['hero', 'game'] as const) {
      const c = raw[mode], validation = validateCharacter(c);
      if (validation.errors.length) throw new Error(`${mode}: ${validation.errors.join(', ')}`);
      result[mode] = { ...c, textures: c.textures.map(t => ({ ...t, src: local(t.src) })), fallbackSrc: result.fallback, silhouetteSrc: result.silhouette };
    }
    const high = raw.game2x ?? raw.qualityVariants?.game2x;
    result.game2x = undefined;
    result.qualityVariants = undefined;
    if (high && (!raw.heroId || high.assetId === raw.heroId) && validateCharacter(high).errors.length === 0) {
      try {
        const game2x = { ...high, textures: high.textures.map(t => ({ ...t, src: local(t.src) })), fallbackSrc: result.fallback, silhouetteSrc: result.silhouette };
        result.game2x = game2x;
        result.qualityVariants = { ...raw.qualityVariants, game2x };
      } catch { /* Invalid optional 2x sources keep the validated 1x character. */ }
    }
    loadedManifests.set(asset.heroId, result);
    return result;
  }).catch(error => { manifests.delete(asset.heroId); throw error; });
  manifests.set(asset.heroId, pending);
  return pending;
}
export const loadCatAssets = loadCatManifest;
export function getFallbackCatCharacter(heroId?: string | null): Character {
  const asset = getCatAsset(heroId), cached = fallbacks.get(asset.heroId);
  if (cached) return cached;
  const frame = { texture: 0, rect: { x: 0, y: 0, w: 1024, h: 1024 }, trimOffset: { x: 0, y: 0 }, durationMs: 1000 };
  const fallback: Character = {
    schemaVersion: 1, assetId: asset.heroId, version: 'storybook-v1', logicalSize: { width: 1024, height: 1024 }, pivot: { x: 512, y: 920 }, displayWidth: 74, shadow: { rx: 20, ry: 5, y: 0 },
    textures: [{ src: asset.fallback, width: 1024, height: 1024 }],
    clips: { Idle: { loop: true, directions: Object.fromEntries(DIRECTIONS.map(dir => [dir, { frames: [frame] }])) } },
    fallbackSrc: asset.fallback, silhouetteSrc: asset.silhouette,
  };
  fallbacks.set(asset.heroId, fallback);
  return fallback;
}
export function useCatCharacter(heroId?: string | null, mode: 'hero' | 'game' = 'game', quality: CatQuality = 'auto') {
  const id = resolveCatHeroId(heroId);
  const automatic = useSyncExternalStore(subscribeQuality, getPreferredCatQuality, () => '1x' as const);
  const requestedQuality = quality === 'auto' ? automatic : quality;
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ id: string; manifest?: CatManifest; failed: boolean }>({ id, manifest: loadedManifests.get(id), failed: false });
  useEffect(() => {
    let cancelled = false;
    setResult({ id, manifest: loadedManifests.get(id), failed: false });
    void loadCatManifest(id).then(manifest => { if (!cancelled) setResult({ id, manifest, failed: false }); }).catch(() => { if (!cancelled) setResult({ id, failed: true }); });
    return () => { cancelled = true; };
  }, [id, revision]);
  const retry = useCallback(() => { manifests.delete(id); setRevision(n => n + 1); }, [id]);
  const manifest = result.id === id ? result.manifest : loadedManifests.get(id);
  const high = mode === 'game' && requestedQuality === '2x' ? manifest?.game2x : undefined;
  const [decodedHigh, setDecodedHigh] = useState<Character>();
  useEffect(() => {
    if (!high) return;
    let cancelled = false;
    // Keep the decoded 1x actor visible until every high-resolution atlas is ready.
    void Promise.all(high.textures.map(texture => loadCatImage(texture.src))).then(() => { if (!cancelled) setDecodedHigh(high); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [high]);
  const useHigh = high && decodedHigh === high;
  return { character: (useHigh ? high : manifest?.[mode]) ?? getFallbackCatCharacter(id), manifest, loading: !manifest && !(result.id === id && result.failed), failed: result.id === id && result.failed, quality: useHigh ? '2x' : '1x', requestedQuality, retry };
}
export async function preloadCatAssets(heroIds: readonly (string | null | undefined)[], mode: 'hero' | 'game' = 'game', onProgress?: (loaded: number, total: number) => void) {
  const ids = [...new Set(heroIds.map(resolveCatHeroId))], failed: string[] = [];
  let loaded = 0;
  const total = ids.length;
  onProgress?.(0, total);
  await Promise.all(ids.map(async id => {
    try {
      const manifest = await loadCatManifest(id);
      // Presentation pages are grouped by action. Load the initial appearance now;
      // HeroPortrait requests Selected/Victory/etc. when those actions are shown.
      const textures = mode === 'hero'
        ? [...new Set(['Idle', 'Entrance'].flatMap(action => Object.values(manifest.hero.clips[action]?.directions ?? {}).flatMap(direction => direction?.frames?.map(frame => frame.texture) ?? [])))].map(index => manifest.hero.textures[index].src)
        : manifest.game.textures.map(texture => texture.src);
      const sources = [...new Set([manifest.portrait, manifest.fallback, ...textures])];
      const settled = await Promise.allSettled(sources.map(loadCatImage));
      settled.forEach((result, index) => { if (result.status === 'rejected') failed.push(sources[index]); });
    } catch { failed.push(getCatAsset(id).manifest); await loadCatImage(getCatAsset(id).fallback).catch(() => undefined); }
    onProgress?.(++loaded, total);
  }));
  return { failed };
}
