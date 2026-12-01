import type { CatStatus } from '@catcatcat/shared';

export const DIRECTIONS = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'] as const;
export type Direction = typeof DIRECTIONS[number];
export const CAT_ACTIONS = ['Idle', 'Run', 'Collect', 'Play', 'Rob', 'Hit', 'Boost', 'Finish', 'Victory', 'Defeat', 'Entrance', 'Selected', 'LookAround', 'Bump', 'Tired', 'Emote'] as const;
export type CatAction = typeof CAT_ACTIONS[number];
export type Frame = { texture: number; rect: { x: number; y: number; w: number; h: number }; trimOffset: { x: number; y: number }; durationMs: number; lift?: number; event?: string };
export type DirectionClip = { frames: Frame[]; mirrorOf?: never } | { mirrorOf: Direction; frames?: never };
export type Character = {
  schemaVersion: number; assetId: string; version: string;
  logicalSize: { width: number; height: number }; pivot: { x: number; y: number }; displayWidth: number;
  shadow: { rx: number; ry: number; y: number };
  textures: { src: string; width: number; height: number; scale?: number }[];
  clips: Record<string, { loop: boolean; directions: Partial<Record<Direction, DirectionClip>> }>;
  fallbackSrc?: string; silhouetteSrc?: string;
};
export function directionFromVelocity(vx: number, vy: number, previous: Direction = 'E'): Direction {
  if (Math.hypot(vx, vy) < 0.01) return previous;
  const angle = Math.atan2(vy, vx), old = DIRECTIONS.indexOf(previous) * Math.PI / 4;
  const delta = Math.atan2(Math.sin(angle - old), Math.cos(angle - old));
  if (Math.abs(delta) <= Math.PI / 8 + Math.PI / 60) return previous;
  return DIRECTIONS[(Math.round(angle / (Math.PI / 4)) + 8) % 8];
}
const ACTION_ALIASES: Record<string, CatAction> = { idle: 'Idle', run: 'Run', eat: 'Collect', collecting: 'Collect', collect: 'Collect', play: 'Play', playing: 'Play', rob: 'Rob', fighting: 'Rob', hit: 'Hit', boost: 'Boost', arrive: 'Finish', finish: 'Finish', finished: 'Finish', victory: 'Victory', defeat: 'Defeat', entrance: 'Entrance', selected: 'Selected', lookaround: 'LookAround', bump: 'Bump', tired: 'Tired', emote: 'Emote' };
export function actionForStatus(status: CatStatus, moving = true): CatAction {
  if (status === 'collecting') return 'Collect';
  if (status === 'playing') return 'Play';
  if (status === 'fighting') return 'Rob';
  if (status === 'finished') return 'Finish';
  return moving ? 'Run' : 'Idle';
}
function clipKey(c: Character, action: string) {
  if (c.clips[action]) return action;
  const canonical = ACTION_ALIASES[action.toLowerCase()] ?? action;
  return Object.keys(c.clips).find(key => (ACTION_ALIASES[key.toLowerCase()] ?? key) === canonical);
}
export function validateCharacter(c: Character) {
  const errors: string[] = [], warnings: string[] = [];
  const positive = (n: number) => Number.isFinite(n) && n > 0;
  if (!c || typeof c !== 'object') return { errors: ['Missing character'], warnings };
  if (c.schemaVersion !== 1) errors.push('Unsupported schemaVersion');
  if (!positive(c.logicalSize?.width) || !positive(c.logicalSize?.height) || !positive(c.displayWidth)) errors.push('Invalid logical size/display width');
  if (!c.pivot || !Number.isFinite(c.pivot.x) || !Number.isFinite(c.pivot.y) || c.pivot.x < 0 || c.pivot.y < 0 || c.pivot.x > (c.logicalSize?.width ?? 0) || c.pivot.y > (c.logicalSize?.height ?? 0)) errors.push('Invalid pivot');
  if (!c.shadow || !positive(c.shadow.rx) || !positive(c.shadow.ry) || !Number.isFinite(c.shadow.y)) errors.push('Invalid contact shadow');
  if (!Array.isArray(c.textures) || !c.textures.length || !c.clips || typeof c.clips !== 'object') return { errors: [...errors, 'Missing textures or clips'], warnings };
  c.textures.forEach((texture, index) => {
    if (!texture || typeof texture.src !== 'string' || !texture.src || !positive(texture.width) || !positive(texture.height)) errors.push(`Texture ${index}: invalid source or size`);
  });
  for (const action of CAT_ACTIONS.slice(0, 10)) if (!clipKey(c, action)) warnings.push(`Missing action ${action}`);
  for (const [action, clip] of Object.entries(c.clips)) {
    if (!clip || typeof clip.loop !== 'boolean' || !clip.directions || typeof clip.directions !== 'object') { errors.push(`${action}: invalid clip`); continue; }
    if (!DIRECTIONS.some(dir => clip.directions[dir])) errors.push(`${action}: empty clip`);
    for (const dir of DIRECTIONS) {
    let entry = clip.directions[dir];
    if (!entry) { warnings.push(`${action}: missing direction ${dir}`); continue; }
    const seen = new Set<string>([dir]);
    while (entry?.mirrorOf) {
      if (seen.has(entry.mirrorOf)) { errors.push(`${action}/${dir}: mirror cycle`); entry = undefined; break; }
      seen.add(entry.mirrorOf); entry = clip.directions[entry.mirrorOf];
      if (!entry) errors.push(`${action}/${dir}: missing mirror reference`);
    }
    if (!entry) continue;
    if (!Array.isArray(entry.frames) || !entry.frames.length) { errors.push(`${action}/${dir}: empty frames`); continue; }
    entry.frames.forEach((f, i) => {
      if (!f || !f.rect || !f.trimOffset) { errors.push(`${action}/${dir}/${i}: incomplete frame`); return; }
      const t = c.textures[f.texture], r = f.rect, o = f.trimOffset;
      if (!positive(f.durationMs) || !Number.isInteger(f.texture) || !positive(r.w) || !positive(r.h) || ![r.x, r.y, o.x, o.y].every(Number.isFinite) || r.x < 0 || r.y < 0 || o.x < 0 || o.y < 0 || !t || r.x + r.w > t.width || r.y + r.h > t.height || o.x + r.w > (c.logicalSize?.width ?? 0) || o.y + r.h > (c.logicalSize?.height ?? 0)) errors.push(`${action}/${dir}/${i}: invalid frame`);
    });
    }
  }
  if (!clipKey(c, 'Idle')) errors.push('Missing Idle fallback');
  return { errors, warnings };
}
type CompiledClip = { frames: Frame[]; mirror: boolean; duration: number; resolved: Direction; missing: boolean; loop: boolean };
const clipCache = new WeakMap<Character, Map<string, CompiledClip>>();
function resolveClip(c: Character, action: string, direction: Direction): CompiledClip {
  let cache = clipCache.get(c);
  if (!cache) { cache = new Map(); clipCache.set(c, cache); }
  const cacheKey = `${action}:${direction}`, existing = cache.get(cacheKey);
  if (existing) return existing;
  const requested = clipKey(c, action), key = requested ?? clipKey(c, 'Idle');
  const clip = key ? c.clips[key] : undefined;
  if (!clip) throw new Error('Character has no Idle fallback');
  let resolved = direction;
  if (!clip.directions[resolved]) {
    const origin = DIRECTIONS.indexOf(direction);
    const candidates = DIRECTIONS.filter(d => clip.directions[d]);
    const distance = (d: Direction) => Math.min((DIRECTIONS.indexOf(d) - origin + 8) % 8, (origin - DIRECTIONS.indexOf(d) + 8) % 8);
    candidates.sort((a, b) => distance(a) - distance(b));
    if (!candidates.length) throw new Error('Empty clip');
    resolved = candidates[0];
  }
  let entry = clip.directions[resolved]!, mirror = false;
  const seen = new Set<Direction>([resolved]);
  while (entry.mirrorOf) {
    if (seen.has(entry.mirrorOf)) throw new Error('Mirror cycle');
    seen.add(entry.mirrorOf); mirror = !mirror;
    entry = clip.directions[entry.mirrorOf]!;
    if (!entry) throw new Error('Missing mirror reference');
  }
  const frames = entry.frames!;
  const compiled = { frames, mirror, duration: frames.reduce((n, f) => n + f.durationMs, 0), resolved, missing: !requested || resolved !== direction, loop: clip.loop };
  cache.set(cacheKey, compiled);
  return compiled;
}
export function sampleCharacter(c: Character, action: string, direction: Direction, elapsed: number) {
  const { frames, mirror, duration, resolved, missing, loop } = resolveClip(c, action, direction);
  const done = !loop && elapsed >= duration;
  let time = loop ? Math.max(0, elapsed) % duration : Math.min(Math.max(0, elapsed), duration - .001), index = 0;
  while (index < frames.length - 1 && time >= frames[index].durationMs) time -= frames[index++].durationMs;
  return { frame: frames[index], index, mirror, duration, done, resolved, missing };
}
