import type { CatState } from '@catcatcat/shared';
import { actionForStatus, directionFromVelocity, sampleCharacter, type Direction } from './characterAnimation';
import { getCatAsset, getLoadedCatImage, getLoadedCatManifest, loadCatImage, preloadCatAssets } from './catAssets';

type CanvasPose = { x: number; y: number; direction: Direction; action: string; started: number; seen: number };
const worlds = new WeakMap<CanvasRenderingContext2D, Map<string, CanvasPose>>();
const requested = new Map<string, number>();
export function drawCanvasCat(ctx: CanvasRenderingContext2D, cat: Pick<CatState, 'playerId' | 'x' | 'y' | 'status'>, heroId: string | null | undefined, color: string, time: number, size: number, isSelf = false) {
  const asset = getCatAsset(heroId), manifest = getLoadedCatManifest(heroId);
  if (!manifest && time - (requested.get(asset.heroId) ?? -Infinity) > 10) {
    requested.set(asset.heroId, time); void preloadCatAssets([heroId]);
  }
  let poses = worlds.get(ctx);
  if (!poses) { poses = new Map(); worlds.set(ctx, poses); }
  for (const [id, pose] of poses) if (time - pose.seen > 10) poses.delete(id);
  const previous = poses.get(cat.playerId), action = actionForStatus(cat.status);
  const direction = previous ? directionFromVelocity(cat.x - previous.x, cat.y - previous.y, previous.direction) : 'SE';
  const started = previous?.action === action ? previous.started : time;
  poses.set(cat.playerId, { x: cat.x, y: cat.y, direction, action, started, seen: time });
  const width = Math.max(isSelf ? 42 : 32, size * 5);
  ctx.save(); ctx.translate(cat.x, cat.y);
  const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, width * .36);
  shadow.addColorStop(0, '#40343a55'); shadow.addColorStop(1, '#40343a00');
  ctx.save(); ctx.scale(1, .28); ctx.fillStyle = shadow; ctx.beginPath(); ctx.arc(0, 0, width * .36, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  if (isSelf) {
    ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0, 0, width * .34, width * .1, 0, 0, Math.PI * 2); ctx.stroke();
  }
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const character = manifest?.game;
  if (character) {
    let elapsed = (time - started) * 1000;
    let sampled = sampleCharacter(character, action, direction, reduced ? 0 : elapsed);
    if (action === 'Finish' && sampled.done) sampled = sampleCharacter(character, 'Victory', direction, elapsed - sampled.duration);
    const f = sampled.frame, texture = character.textures[f.texture], image = getLoadedCatImage(texture.src);
    if (image) {
      const scale = width / character.logicalSize.width;
      ctx.scale(sampled.mirror ? -scale : scale, scale);
      ctx.drawImage(image, f.rect.x, f.rect.y, f.rect.w, f.rect.h, f.trimOffset.x - character.pivot.x, f.trimOffset.y - character.pivot.y - (reduced ? 0 : Math.max(0, f.lift ?? 0)), f.rect.w, f.rect.h);
      ctx.restore(); return;
    }
    if (time - (requested.get(texture.src) ?? -Infinity) > 10) {
      requested.set(texture.src, time); void loadCatImage(texture.src).catch(() => undefined);
    }
  }
  const fallbackSources = [manifest?.fallback ?? asset.fallback, manifest?.silhouette ?? asset.silhouette];
  const image = fallbackSources.map(getLoadedCatImage).find(Boolean);
  if (image) ctx.drawImage(image, -width * .5, -width * .9, width, width);
  for (const src of fallbackSources) if (!getLoadedCatImage(src) && time - (requested.get(src) ?? -Infinity) > 10) {
    requested.set(src, time); void loadCatImage(src).catch(() => undefined);
  }
  ctx.restore();
}
