import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { build } from 'esbuild';

// The loader is exercised directly with deterministic image/network failures;
// no browser FPS or visual-quality conclusions are derived from these tests.
const bundled = await build({ entryPoints: ['apps/web/src/core/catAssets.ts'], bundle: true, platform: 'node', format: 'cjs', packages: 'external', write: false });
const module = { exports: {} };
new Function('require', 'module', 'exports', bundled.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
const assets = module.exports;
const plans = new Map(), requests = new Map(), timers = new Map();
let timerId = 0;
globalThis.window = { devicePixelRatio: 1, setTimeout(callback) { timers.set(++timerId, callback); return timerId; }, clearTimeout(id) { timers.delete(id); } };
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { deviceMemory: 8, connection: { saveData: false } } });
globalThis.Image = class FakeImage {
  set src(value) {
    this.url = value;
    if (!value) return;
    requests.set(value, (requests.get(value) ?? 0) + 1);
    queueMicrotask(() => plans.get(value) === 'network-error' ? this.onerror?.() : this.onload?.());
  }
  get naturalWidth() { return plans.get(this.url) === 'empty' ? 0 : 256; }
  decode() {
    if (plans.get(this.url) === 'decode-error') return Promise.reject(new Error('Corrupt image'));
    if (plans.get(this.url) === 'decode-stall') return new Promise(() => {});
    return Promise.resolve();
  }
};
assert.equal(assets.getPreferredCatQuality(), '1x');
window.devicePixelRatio = 2;
assert.equal(assets.getPreferredCatQuality(), '2x');
navigator.connection.saveData = true;
assert.equal(assets.getPreferredCatQuality(), '1x');
navigator.connection.saveData = false; navigator.deviceMemory = 2;
assert.equal(assets.getPreferredCatQuality(), '1x');
assets.setCatQualityPreference('2x');
assert.equal(assets.getPreferredCatQuality(), '2x');
assets.setCatQualityPreference('auto'); navigator.deviceMemory = 8;
assert.equal(assets.resolveCatHeroId('custom-cat'), 'custom-cat');
assert.equal(assets.resolveCatHeroId('../../wrong'), 'unknown');
assert.equal(assets.resolveCatHeroId('grey'), 'gray');

const first = assets.loadCatImage('/shared.webp');
assert.equal(assets.loadCatImage('/shared.webp'), first);
await first;
assert.equal(requests.get('/shared.webp'), 1);
assert.ok(assets.getLoadedCatImage('/shared.webp'));
for (const failure of ['network-error', 'empty', 'decode-error']) {
  const src = `/${failure}.webp`;
  plans.set(src, failure);
  await assert.rejects(assets.loadCatImage(src));
  assert.equal(assets.getLoadedCatImage(src), undefined);
  plans.delete(src);
  await assets.loadCatImage(src);
  assert.equal(requests.get(src), 2, `${failure} must be retryable`);
}
plans.set('/stalled.webp', 'decode-stall');
const stalled = assets.loadCatImage('/stalled.webp');
const timedOut = assert.rejects(stalled, /timed out/);
await Promise.resolve();
assert.equal(timers.size, 1, 'decode must remain covered by the timeout');
for (const callback of [...timers.values()]) callback();
await timedOut;
assert.equal(assets.getLoadedCatImage('/stalled.webp'), undefined);

const frame = { texture: 0, rect: { x: 0, y: 0, w: 32, h: 32 }, trimOffset: { x: 0, y: 0 }, durationMs: 100 };
const character = { schemaVersion: 1, assetId: 'test', version: 'v1', logicalSize: { width: 32, height: 32 }, pivot: { x: 16, y: 30 }, displayWidth: 74, shadow: { rx: 20, ry: 5, y: 0 }, textures: [{ src: 'atlas.webp', width: 32, height: 32 }], clips: { Idle: { loop: true, directions: { SE: { frames: [frame] } } } } };
const manifest = { schemaVersion: 1, reviewStatus: 'candidate', game: character, hero: character, qualityVariants: { game2x: character }, portrait: 'portrait.webp', card: 'card.webp', fallback: 'fallback.webp', silhouette: 'silhouette.webp' };
const responses = new Map(), fetches = new Map();
globalThis.fetch = async url => {
  fetches.set(url, (fetches.get(url) ?? 0) + 1);
  const raw = responses.get(url) ?? manifest;
  return { ok: raw !== '404', status: raw === '404' ? 404 : 200, json: async () => structuredClone(raw) };
};
const m1 = assets.loadCatManifest('orange');
assert.equal(assets.loadCatManifest('orange'), m1);
const normalized = await m1;
assert.equal(normalized.game.textures[0].src, '/assets/cats/orange/storybook-v1/atlas.webp');
assert.equal(normalized.game2x.textures[0].src, normalized.game.textures[0].src);
assert.equal(normalized.game2x.fallbackSrc, '/assets/cats/orange/storybook-v1/fallback.webp');
assert.equal(assets.getLoadedCatManifest('orange'), normalized);
const damaged = structuredClone(manifest);
damaged.qualityVariants.game2x = structuredClone(damaged.game);
damaged.qualityVariants.game2x.clips.Idle.directions = {};
responses.set(assets.getCatAsset('black').manifest, damaged);
const lowOnly = await assets.loadCatManifest('black');
assert.ok(lowOnly.game);
assert.equal(lowOnly.game2x, undefined, 'invalid 2x must preserve valid 1x');
const escapedHigh = structuredClone(manifest);
escapedHigh.qualityVariants.game2x = structuredClone(escapedHigh.game);
escapedHigh.qualityVariants.game2x.textures[0].src = '../wrong-cat/atlas.webp';
responses.set(assets.getCatAsset('high-bad-source').manifest, escapedHigh);
const sourceSafe = await assets.loadCatManifest('high-bad-source');
assert.ok(sourceSafe.game);
assert.equal(sourceSafe.game2x, undefined, 'an invalid optional 2x source must preserve valid 1x');
responses.set(assets.getCatAsset('white').manifest, '404');
await assert.rejects(assets.loadCatManifest('white'), /404/);
responses.delete(assets.getCatAsset('white').manifest);
await assets.loadCatManifest('white');
assert.equal(fetches.get(assets.getCatAsset('white').manifest), 2);
responses.set(assets.getCatAsset('gray').manifest, { ...manifest, reviewStatus: 'draft' });
await assert.rejects(assets.loadCatManifest('gray'), /not approved/);
const wrongIdentity = structuredClone(manifest);
wrongIdentity.heroId = 'orange';
responses.set(assets.getCatAsset('calico').manifest, wrongIdentity);
await assert.rejects(assets.loadCatManifest('calico'), /identity/, 'a manifest for a different cat must never render');
const wrongFallback = structuredClone(manifest);
wrongFallback.fallback = '/assets/cats/orange/storybook-v1/fallback.webp';
responses.set(assets.getCatAsset('calico').manifest, wrongFallback);
await assert.rejects(assets.loadCatManifest('calico'), /escapes/, 'fallback must remain inside the same hero version');
const actionPaged = structuredClone(manifest);
actionPaged.hero.textures = ['idle.webp', 'entrance.webp', 'victory.webp'].map(src => ({ src, width: 32, height: 32 }));
actionPaged.hero.clips.Entrance = { loop: false, directions: { SE: { frames: [{ ...frame, texture: 1 }] } } };
actionPaged.hero.clips.Victory = { loop: true, directions: { SE: { frames: [{ ...frame, texture: 2 }] } } };
responses.set(assets.getCatAsset('siamese').manifest, actionPaged);
await assets.preloadCatAssets(['siamese'], 'hero');
assert.equal(requests.get('/assets/cats/siamese/storybook-v1/idle.webp'), 1);
assert.equal(requests.get('/assets/cats/siamese/storybook-v1/entrance.webp'), 1);
assert.equal(requests.get('/assets/cats/siamese/storybook-v1/victory.webp'), undefined, 'later presentation actions must not enter the initial download');
assert.equal(requests.get('/assets/cats/siamese/storybook-v1/portrait.webp'), 1);
assert.equal(requests.get('/assets/cats/siamese/storybook-v1/fallback.webp'), 1);
assert.equal(timers.size, 0, 'all image timers must be released');
console.log('PASS: DPR/save-data/low-memory quality choice, same-hero identity and source enforcement, shared decode, network/decode failure retry, decode timeout, manifest cache, normalized 2x paths, invalid-2x fallback, manifest retry, draft rejection, action-lazy presentation preload.');
