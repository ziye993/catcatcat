#!/usr/bin/env node
/** Independent, read-only audit of the generated delivery. Never upgrades a visual or FPS check to a pass. */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';

const workspace = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(workspace, '.tmp/art-tools/package.json'));
let sharp;
try { sharp = require('sharp'); } catch { throw new Error('Install image inspection dependency: npm install --prefix .tmp/art-tools sharp'); }
sharp.cache(false); sharp.concurrency(1);
const args = process.argv.slice(2);
const option = (name, fallback) => args.includes(name) ? args[args.indexOf(name) + 1] : fallback;
const version = option('--version', 'storybook-v1');
const output = path.resolve(workspace, option('--output', 'artifacts/cat-delivery-validation.json'));
const cats = ['orange', 'black', 'siamese', 'white', 'gray', 'calico'];
const directions = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'];
const actions = ['Idle', 'Run', 'Collect', 'Play', 'Rob', 'Hit', 'Boost', 'Finish', 'Victory', 'Defeat'];
const deliveryActions = [...actions, 'Entrance', 'Selected', 'LookAround', 'Bump', 'Tired', 'Emote'];
const minimumFrames = { Idle: 4, Run: 8, Collect: 6, Play: 6, Rob: 6, Hit: 6, Boost: 6, Finish: 6, Victory: 6, Defeat: 6 };
const timing = { Idle: [4000, 6000], Run: [650, 900], Collect: [1200, 1800], Play: [2000, 3000], Rob: [800, 1200], Hit: [500, 800], Boost: [600, 1000], Finish: [1500, 2500], Victory: [2000, 4000], Defeat: [2000, 3000] };
const requiredEvents = { Collect: 'collect', Play: 'play', Rob: 'rob', Finish: 'finish' };
const MiB = 1048576;
const checks = [], catReports = {};
const digest = buffer => createHash('sha256').update(buffer).digest('hex');
const relative = file => path.relative(workspace, file).replaceAll('\\', '/');
const within = (root, file) => file === root || file.startsWith(root + path.sep);
const check = (id, ok, detail, observed) => checks.push({ id, status: ok ? 'pass' : 'fail', detail, ...(observed === undefined ? {} : { observed }) });
const untested = (id, reason) => checks.push({ id, status: 'not-tested', reason });
function localFile(root, source) {
  if (typeof source !== 'string' || !source || /^(https?:|data:|blob:)/i.test(source)) throw new Error(`Non-local or absent asset: ${source}`);
  const file = source.startsWith('/assets/') ? path.resolve(workspace, 'apps/web/public', '.' + source) : path.resolve(root, source);
  if (!within(root, file)) throw new Error(`Asset escapes its cat/version directory: ${source}`);
  return file;
}
function frameKey(frame) { const r = frame.rect; return `${frame.texture}:${r.x}:${r.y}:${r.w}:${r.h}`; }
function cropRaw(raw, width, rect) {
  const result = Buffer.alloc(rect.w * rect.h * 4);
  for (let row = 0; row < rect.h; row++) raw.copy(result, row * rect.w * 4, ((rect.y + row) * width + rect.x) * 4, ((rect.y + row) * width + rect.x + rect.w) * 4);
  // Invisible WebP RGB data must not make two visually identical frames appear different.
  for (let i = 0; i < result.length; i += 4) if (result[i + 3] === 0) result[i] = result[i + 1] = result[i + 2] = 0;
  return result;
}
function logicalFrame(raw, width, frame, logical) {
  const pixels = cropRaw(raw, width, frame.rect), canvas = Buffer.alloc(logical.width * logical.height * 4);
  for (let row = 0; row < frame.rect.h; row++) pixels.copy(canvas, ((frame.trimOffset.y + row) * logical.width + frame.trimOffset.x) * 4, row * frame.rect.w * 4, (row + 1) * frame.rect.w * 4);
  return canvas;
}
function alphaStats(raw) {
  let transparent = 0, opaque = 0;
  for (let i = 3; i < raw.length; i += 4) { if (raw[i] === 0) transparent++; if (raw[i] >= 128) opaque++; }
  return { transparentFraction: transparent / (raw.length / 4), opaqueFraction: opaque / (raw.length / 4) };
}
function paddingHasAlpha(raw, width, r, pad = 4) {
  for (let y = r.y - pad; y < r.y + r.h + pad; y++) for (let x = r.x - pad; x < r.x + r.w + pad; x++) {
    if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) continue;
    if (raw[(y * width + x) * 4 + 3] !== 0) return true;
  }
  return false;
}
function difference(a, b) {
  if (a.length !== b.length) return { alphaMeanAbsoluteError: Infinity, visibleRgbMeanAbsoluteError: Infinity };
  let alpha = 0, rgb = 0, channels = 0;
  for (let i = 0; i < a.length; i += 4) {
    alpha += Math.abs(a[i + 3] - b[i + 3]);
    if (Math.min(a[i + 3], b[i + 3]) > 128) { rgb += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); channels += 3; }
  }
  return { alphaMeanAbsoluteError: alpha / (a.length / 4), visibleRgbMeanAbsoluteError: channels ? rgb / channels : Infinity };
}
async function decoded(file) { return sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); }

async function auditCharacter(id, mode, character, root, expectedLogical) {
  const prefix = `${id}.${mode}`;
  if (!character?.textures?.length || !character?.clips) { check(prefix + '.present', false, 'Character and texture list must exist'); return {}; }
  check(prefix + '.identity', character.assetId === id && character.version === version, 'Character identity and version must match the enclosing package', { assetId: character.assetId, version: character.version });
  check(prefix + '.logical-size', character.logicalSize?.width === expectedLogical && character.logicalSize?.height === expectedLogical, 'Logical canvas matches its explicitly declared resolution; actual values remain recorded', character.logicalSize);
  const pivot = character.pivot, logical = character.logicalSize;
  check(prefix + '.pivot', Boolean(pivot && pivot.x >= 0 && pivot.y >= 0 && pivot.x <= logical?.width && pivot.y <= logical?.height), 'Foot pivot remains inside the shared logical canvas', pivot);
  const frames = new Map(), invalid = [];
  for (const [action, clip] of Object.entries(character.clips)) for (const [direction, entry] of Object.entries(clip.directions ?? {})) {
    for (const [index, frame] of (entry.frames ?? []).entries()) {
      const r = frame.rect, offset = frame.trimOffset, texture = character.textures[frame.texture];
      const valid = r && offset && texture && [r.x, r.y, r.w, r.h, offset.x, offset.y].every(Number.isInteger) && r.x >= 0 && r.y >= 0 && r.w > 0 && r.h > 0 && offset.x >= 0 && offset.y >= 0 && r.x + r.w <= texture.width && r.y + r.h <= texture.height && offset.x + r.w <= logical.width && offset.y + r.h <= logical.height && Number.isFinite(frame.durationMs) && frame.durationMs > 0;
      if (!valid) invalid.push(`${action}/${direction}/${index}`);
      else frames.set(frameKey(frame), frame);
    }
  }
  check(prefix + '.frame-bounds', invalid.length === 0 && frames.size > 0, 'Every frame has finite timing, valid trim bounds and a valid atlas rectangle', { uniqueRectangles: frames.size, invalid });
  const heroIdle = mode === 'hero' ? character.clips.Idle?.directions.S?.frames ?? character.clips.Idle?.directions.SE?.frames ?? [] : [];
  const idleKeys = new Set(heroIdle.filter(f => f.rect).map(frameKey)), idlePixels = new Set();
  let firstIdle, totalBytes = 0, decodedRgbaBytes = 0;
  for (const [textureIndex, texture] of character.textures.entries()) {
    const file = localFile(root, texture.src), metadata = await sharp(file).metadata(), stat = await fs.stat(file);
    totalBytes += stat.size;
    decodedRgbaBytes += metadata.width * metadata.height * 4;
    check(`${prefix}.texture-${textureIndex}.size`, metadata.width === texture.width && metadata.height === texture.height && metadata.width <= 4096 && metadata.height <= 4096, 'Decoded atlas size matches the manifest and stays at most 4096 on each axis', { width: metadata.width, height: metadata.height, bytes: stat.size });
    check(`${prefix}.texture-${textureIndex}.alpha`, metadata.hasAlpha === true, 'The decoded atlas has an actual alpha channel');
    const { data, info } = await decoded(file);
    const rectangles = [...frames.entries()].filter(([, frame]) => frame.texture === textureIndex);
    const paddingErrors = [], overlapping = [];
    for (const [key, frame] of rectangles) {
      const r = frame.rect;
      const safe = r.x >= 4 && r.y >= 4 && r.x + r.w + 4 <= info.width && r.y + r.h + 4 <= info.height;
      if (!safe || paddingHasAlpha(data, info.width, r)) paddingErrors.push(key);
      if (idleKeys.has(key)) {
        // Alpha-trimmed sprites must be restored at trimOffset, never stretched.
        const pixels = logicalFrame(data, info.width, frame, logical); idlePixels.add(digest(pixels));
        if (heroIdle[0] && key === frameKey(heroIdle[0])) firstIdle = { data: pixels, width: logical.width, height: logical.height };
      }
    }
    for (let i = 0; i < rectangles.length; i++) for (let j = i + 1; j < rectangles.length; j++) {
      const a = rectangles[i][1].rect, b = rectangles[j][1].rect;
      if (a.x - 4 < b.x + b.w + 4 && a.x + a.w + 4 > b.x - 4 && a.y - 4 < b.y + b.h + 4 && a.y + a.h + 4 > b.y - 4) overlapping.push([rectangles[i][0], rectangles[j][0]]);
    }
    check(`${prefix}.texture-${textureIndex}.padding`, paddingErrors.length === 0 && overlapping.length === 0, 'Every unique frame has four transparent pixels on each edge; padded regions never overlap', { checkedRectangles: rectangles.length, unsafe: paddingErrors, overlapping: overlapping.slice(0, 10) });
  }
  if (mode === 'hero') check(prefix + '.idle-four-distinct-frames', idlePixels.size >= 4, 'Hero Idle contains at least four different decoded visible pixel frames', { sequenceFrames: heroIdle.length, uniquePixelFrames: idlePixels.size });
  return { bytes: totalBytes, decodedRgbaBytes, firstIdle };
}

async function auditCat(id) {
  const root = path.resolve(workspace, 'apps/web/public/assets/cats', id, version);
  const manifestFile = path.join(root, 'manifest.json'), manifestText = await fs.readFile(manifestFile, 'utf8'), manifest = JSON.parse(manifestText);
  const report = catReports[id] = { manifest: relative(manifestFile), manifestSha256: digest(manifestText), reviewStatus: manifest.reviewStatus, resolutions: { game1x: manifest.game?.logicalSize, game2x: (manifest.game2x ?? manifest.qualityVariants?.game2x)?.logicalSize, hero: manifest.hero?.logicalSize }, actions: {}, sourceMethods: {}, bytes: {}, knownGaps: manifest.knownGaps ?? [] };
  check(`${id}.manifest`, manifest.schemaVersion === 1 && manifest.heroId === id && manifest.version === version, 'Manifest schema, hero ID and immutable directory version match');
  check(`${id}.no-glb-references`, !/\.glb(?:["'?#\s]|$)/i.test(manifestText), 'The character manifest contains no GLB references');
  check(`${id}.declared-padding`, manifest.technical?.padding >= 4, 'Manifest declares at least four pixels of frame padding', manifest.technical?.padding);
  for (const action of deliveryActions) {
    const clip = manifest.game?.clips?.[action], coverage = manifest.animationCoverage?.[action];
    const actionReport = report.actions[action] = {};
    for (const direction of directions) {
      const entry = clip?.directions?.[direction], frames = entry?.frames ?? [], sourceMethod = coverage?.sourceMethod?.[direction];
      const count = frames.length, uniqueFrameReferences = new Set(frames.filter(f => f.rect).map(frameKey)).size;
      const durationMs = frames.reduce((n, f) => n + (f.durationMs ?? 0), 0), events = frames.flatMap((frame, index) => frame.event ? [{ frame: index, event: frame.event }] : []);
      actionReport[direction] = { priority: actions.includes(action) ? 'P0' : 'extra', frameCount: count, uniqueFrameReferences, durationMs, sourceMethod: sourceMethod ?? null, sourceImages: coverage?.sourceImages?.[direction] ?? [], events, mirrorOf: entry?.mirrorOf ?? null };
      check(`${id}.${action}.${direction}.coverage`, count > 0 && !entry?.mirrorOf, 'Delivered action has a concrete direction clip; absent directions are not counted via nearest-direction fallback');
      check(`${id}.${action}.${direction}.frame-count`, count >= (minimumFrames[action] ?? 2) && uniqueFrameReferences >= 2, 'Clip meets the minimum frame count and is not one repeated static rectangle', { minimumFrames: minimumFrames[action] ?? 2, frameCount: count, uniqueFrameReferences });
      const range = timing[action];
      if (range) check(`${id}.${action}.${direction}.timing`, durationMs >= range[0] - 1 && durationMs <= range[1] + 1, 'Clip duration falls in the action specification', { durationMs, minimumMs: range[0], maximumMs: range[1] });
      check(`${id}.${action}.${direction}.source-method`, typeof sourceMethod === 'string' && sourceMethod.trim().length > 0, 'The production method is recorded explicitly; registration does not prove hand-drawn animation quality', sourceMethod);
      check(`${id}.${action}.${direction}.coverage-consistency`, coverage?.frames?.[direction] === count && coverage?.directions?.includes(direction) && !coverage?.missingDirections?.includes(direction), 'Coverage inventory agrees with actual clip frames and directions');
      if (sourceMethod) report.sourceMethods[sourceMethod] = (report.sourceMethods[sourceMethod] ?? 0) + 1;
      if (requiredEvents[action]) check(`${id}.${action}.${direction}.event`, events.some(item => item.event === requiredEvents[action]), 'The interaction moment has its named frame event', { expected: requiredEvents[action], events });
    }
  }
  check(`${id}.calico-mirror-safety`, id !== 'calico' || ((manifest.directionCorrections ?? []).every(correction => !correction.mirrorOf) && !Object.keys(report.sourceMethods).some(method => /mirror/i.test(method))), 'Asymmetric calico markings are never produced by a horizontal mirror correction');
  report.heroActions = Object.fromEntries(Object.entries(manifest.hero?.clips ?? {}).map(([action, clip]) => [action, { loop: clip.loop, directions: Object.fromEntries(Object.entries(clip.directions ?? {}).map(([direction, entry]) => [direction, { frames: entry.frames?.length ?? 0, durationMs: (entry.frames ?? []).reduce((sum, frame) => sum + frame.durationMs, 0), sourceMethod: manifest.heroCoverage?.[action]?.sourceMethod?.[direction] ?? null }])) }]));
  const files = new Map((manifest.files ?? []).map(file => [file.file, file]));
  let allFileHashesValid = true;
  for (const record of files.values()) {
    const file = localFile(root, record.file), bytes = await fs.readFile(file), metadata = await sharp(bytes).metadata();
    const valid = /^[a-f0-9]{64}$/i.test(record.sha256 ?? '') && digest(bytes) === record.sha256 && bytes.length === record.bytes && metadata.width === record.width && metadata.height === record.height;
    allFileHashesValid &&= valid;
    check(`${id}.file.${record.file}.integrity`, valid, 'Exported SHA256, byte count and image dimensions match real files', { bytes: bytes.length, sha256: digest(bytes), width: metadata.width, height: metadata.height });
  }
  const highCharacter = manifest.game2x ?? manifest.qualityVariants?.game2x;
  const referenced = new Set([manifest.portrait, manifest.card, manifest.silhouette, manifest.fallback, ...manifest.game.textures.map(t => t.src), ...manifest.hero.textures.map(t => t.src), ...(highCharacter?.textures.map(t => t.src) ?? [])].map(src => path.basename(localFile(root, src))));
  check(`${id}.all-files-registered`, [...referenced].every(file => files.has(file)), 'Every runtime atlas and static fallback has an integrity record', { referenced: [...referenced], registered: files.size });
  for (const [index, record] of (manifest.sourceRecords ?? []).entries()) {
    const file = path.resolve(workspace, record.file);
    if (!within(workspace, file)) throw new Error('Source proof escapes the workspace');
    const bytes = await fs.readFile(file), metadata = await sharp(bytes).metadata();
    check(`${id}.source-${index}.sha256`, digest(bytes) === record.sha256 && metadata.width === record.width && metadata.height === record.height && metadata.hasAlpha === true, 'Source artwork matches its saved hash, dimensions and actual alpha', { file: record.file, width: metadata.width, height: metadata.height, extractedCells: record.extractedCells });
  }
  const cells = (manifest.sourceRecords ?? []).reduce((sum, record) => sum + (record.extractedCells ?? 0), 0);
  check(`${id}.source-records`, (manifest.sourceRecords?.length ?? 0) >= 4 && cells >= 148, 'Master, run, action and hero source sheets register at least 148 source cells', { count: manifest.sourceRecords?.length ?? 0, extractedCells: cells });
  const baseResolution = manifest.technical?.game1xFrameSize;
  check(`${id}.resolution-contract`, [128, 256].includes(baseResolution) && manifest.technical?.game2xFrameSize === baseResolution * 2 && manifest.technical?.heroFrameSize === 1024, 'Delivery records its accepted 128/256 or 256/512 gameplay tier and 1024 presentation size; 128 is not labelled 256', { base: baseResolution, high: manifest.technical?.game2xFrameSize, hero: manifest.technical?.heroFrameSize });
  const game = await auditCharacter(id, 'game', manifest.game, root, baseResolution);
  const hero = await auditCharacter(id, 'hero', manifest.hero, root, 1024);
  let high;
  if (highCharacter) {
    high = await auditCharacter(id, 'game2x', highCharacter, root, baseResolution * 2);
    check(`${id}.quality-parity`, highCharacter.pivot.x === manifest.game.pivot.x * 2 && highCharacter.pivot.y === manifest.game.pivot.y * 2 && highCharacter.displayWidth === manifest.game.displayWidth, 'Switching resolution keeps the foot pivot and world display width stable');
  } else check(`${id}.game2x.present`, false, 'The agreed 2x Character is present');
  const staticSizes = { portrait: [512, 512], card: [1024, 1280], silhouette: [256, 256], fallback: [1024, 1024] };
  const statics = {};
  for (const [kind, [width, height]] of Object.entries(staticSizes)) {
    const file = localFile(root, manifest[kind]), metadata = await sharp(file).metadata(), raw = await decoded(file), stat = await fs.stat(file), alpha = alphaStats(raw.data);
    statics[kind] = { ...raw, bytes: stat.size };
    check(`${id}.${kind}.dimensions`, metadata.width === width && metadata.height === height, 'Static image dimensions match the agreed role', { width: metadata.width, height: metadata.height, expected: [width, height] });
    check(`${id}.${kind}.real-transparency`, metadata.hasAlpha === true && alpha.transparentFraction >= .03 && alpha.opaqueFraction >= .01, 'The static image contains visible artwork and a real transparent surround', alpha);
  }
  if (hero.firstIdle && statics.fallback) {
    const expected = await sharp(hero.firstIdle.data, { raw: { width: hero.firstIdle.width, height: hero.firstIdle.height, channels: 4 } }).resize(1024, 1024).raw().toBuffer();
    const diff = difference(expected, statics.fallback.data);
    check(`${id}.fallback-same-hero`, diff.alphaMeanAbsoluteError <= 3 && diff.visibleRgbMeanAbsoluteError <= 12, 'Fallback pixels match this cat\'s own hero Idle keyframe (allowing WebP compression differences)', diff);
    const mask = await sharp(statics.fallback.data, { raw: { width: 1024, height: 1024, channels: 4 } }).resize(256, 256).raw().toBuffer();
    const silhouetteDiff = difference(mask, statics.silhouette.data);
    check(`${id}.silhouette-same-hero`, silhouetteDiff.alphaMeanAbsoluteError <= 3, 'Silhouette alpha follows this cat\'s own fallback outline', { alphaMeanAbsoluteError: silhouetteDiff.alphaMeanAbsoluteError });
  } else untested(`${id}.fallback-same-hero`, 'The hero Idle frame could not be decoded for comparison');
  const firstHeroTextures = new Set(['Idle', 'Entrance'].flatMap(action => Object.values(manifest.hero.clips[action]?.directions ?? {}).flatMap(direction => direction.frames?.map(frame => manifest.hero.textures[frame.texture].src) ?? [])));
  let heroInitialAtlasBytes = 0;
  for (const source of firstHeroTextures) heroInitialAtlasBytes += (await fs.stat(localFile(root, source))).size;
  const heroInitialRgbaBytes = manifest.hero.textures.filter(texture => firstHeroTextures.has(texture.src)).reduce((sum, texture) => sum + texture.width * texture.height * 4, 0);
  report.decodedRgbaMiB = { game1x: game.decodedRgbaBytes / MiB, game2x: (high?.decodedRgbaBytes ?? 0) / MiB, gameBothTiers: (game.decodedRgbaBytes + (high?.decodedRgbaBytes ?? 0)) / MiB, heroAllActions: hero.decodedRgbaBytes / MiB, heroFirstActions: heroInitialRgbaBytes / MiB, note: 'Texture width × height × 4, not measured browser RAM or GPU allocation. Both gameplay tiers can remain cached after a quality upgrade; static images, canvas buffers and mipmaps are additional.' };
  report.bytes = { gameAtlases1x: game.bytes, heroAtlases: hero.bytes, heroInitialAtlasBytes, heroInitialTextureFiles: [...firstHeroTextures], manifest: Buffer.byteLength(manifestText), gameFirstLoad1x: game.bytes + statics.portrait.bytes + statics.fallback.bytes + Buffer.byteLength(manifestText), heroFirstLoad: heroInitialAtlasBytes + statics.portrait.bytes + statics.fallback.bytes + Buffer.byteLength(manifestText) };
  check(`${id}.hero-first-load-budget`, report.bytes.heroFirstLoad <= 4 * MiB, 'Hero first load, including real preload dependencies and manifest, is at most 4 MiB', report.bytes);
  check(`${id}.byte-inventory`, manifest.bytes?.game1x === game.bytes && manifest.bytes?.hero === hero.bytes, 'Manifest atlas-byte inventory matches actual texture files');
  report.fileIntegrity = allFileHashesValid ? 'pass' : 'fail';
  const provenance = manifest.provenance ?? {}, recordPaths = [provenance.licenseRecord, ...(Array.isArray(provenance.promptRecord) ? provenance.promptRecord : [])].filter(Boolean);
  const proofRecords = [];
  for (const recordPath of recordPaths) {
    const file = path.resolve(workspace, recordPath);
    if (!within(workspace, file)) throw new Error('Provenance proof escapes the workspace');
    const bytes = await fs.readFile(file); proofRecords.push({ file: recordPath, bytes: bytes.length, sha256: digest(bytes) });
  }
  const register = await fs.readFile(path.join(workspace, 'docs/art-licenses/asset-register.csv'), 'utf8');
  const termsFile = 'docs/art-licenses/cat-storybook-v1.md', termsRecord = await fs.readFile(path.join(workspace, termsFile), 'utf8');
  const links = [...new Set(termsRecord.match(/https:\/\/openai\.com\/policies\/[^\s)]+/g) ?? [])];
  report.provenance = { source: provenance.aiTool, savedStatus: provenance.licenseStatus, registrationStatus: proofRecords.length >= 3 && register.split(/\r?\n/).some(line => line.startsWith(id + ',')) && links.length ? 'verified' : 'incomplete', termsRecord: termsFile, termsLinks: links, records: proofRecords, note: 'Verified local source/prompt records and the recorded commercial use basis; output exclusivity and copyright uniqueness are not guaranteed. No extra publication approval is inferred.' };
  check(`${id}.provenance-records`, report.provenance.registrationStatus === 'verified', 'The cat has its source register entry, saved prompt records and an official terms link for its recorded use basis', report.provenance);
}

for (const id of cats) {
  try { await auditCat(id); console.log(`${id}: audited`); }
  catch (error) { check(`${id}.audit-completed`, false, 'Audit could not finish for this cat', { error: error.message }); }
}
const firstLoadBytes = cats.reduce((sum, id) => sum + (catReports[id]?.bytes?.gameFirstLoad1x ?? 0), 0);
const decodedRgbaMiB = Object.fromEntries(['game1x', 'game2x', 'gameBothTiers', 'heroAllActions', 'heroFirstActions'].map(mode => [mode, cats.reduce((sum, id) => sum + (catReports[id]?.decodedRgbaMiB?.[mode] ?? 0), 0)]));
check('six-cats.game-first-load-budget', cats.every(id => Number.isFinite(catReports[id]?.bytes?.gameFirstLoad1x)) && firstLoadBytes <= 12 * MiB, 'All six 1x game atlases, portraits, fallbacks and manifests fit in the actual 12 MiB first-load budget', { bytes: firstLoadBytes, MiB: firstLoadBytes / MiB, limitMiB: 12 });
const runtimeFiles = ['core/catAssets.ts', 'core/CharacterSprite.tsx', 'core/CatMarker.tsx', 'core/townScene.ts', 'game/CorePlayCanvas.tsx', 'game/GameWorldCanvas.tsx', 'pages/HeroSelect.tsx', 'pages/HeroPortrait.tsx', 'game/PodiumModal.tsx'];
const modelReferences = [];
for (const file of runtimeFiles) {
  const text = await fs.readFile(path.join(workspace, 'apps/web/src', file), 'utf8');
  if (/\.glb\b|createCatModelLayer|from\s+['"].*(?:catModelLayer|HeroModelPreview|threeWorld)['"]/.test(text)) modelReferences.push(file);
}
check('runtime.no-cat-glb-references', modelReferences.length === 0, 'The live character entry points do not load or import the retired cat-model layers', { checkedFiles: runtimeFiles, offendingFiles: modelReferences });
for (const [id, reason] of Object.entries({
  'visual.animation-quality': 'Requires visual review of gait, anatomy, silhouette stability, root anchoring, interpolation quality and action readability; pixel differences cannot prove commercial polish.',
  'visual.six-cat-consistency': 'Requires selection/gameplay/result screenshots at 64 px and normal sizes, including asymmetric calico markings.',
  'visual.resolution-at-game-scale': 'The budget-approved 128/256 gameplay tier must be visually checked at its 74-unit display width; metadata does not prove acceptable sharpness.',
  'browser.full-match': 'Requires an actual browser recording through selection, spawn, route planning, interactions, finish and results.',
  'performance.desktop-60fps': 'No browser/GPU measurement is synthesized by this script. Use /dev/cat-art-review and save its real telemetry.',
  'performance.mobile-30fps': 'Requires a representative mobile device; desktop emulation is insufficient.',
  'browser.reduced-motion-and-failure': 'Runtime unit tests exist, but the final visual fallback/reduced-motion browser inspection is a separate check.',
  'performance.remount-memory': 'Requires repeated real scene mount/unmount measurements; file sizes and source inspection are insufficient.',
})) untested(id, reason);
const summary = { pass: checks.filter(c => c.status === 'pass').length, fail: checks.filter(c => c.status === 'fail').length, notTested: checks.filter(c => c.status === 'not-tested').length };
const result = { schemaVersion: 1, generatedAt: new Date().toISOString(), version, audit: 'Independent static delivery audit; no generated art, no compiler mutation, no fabricated FPS.', automatedStatus: summary.fail ? 'fail' : 'pass', finalCommercialAcceptance: 'not-tested', summary, decodedRgbaMiB, decodedMemoryNote: 'Six-cat theoretical uncompressed RGBA pixel storage, not observed RAM or GPU allocation. Real device peak memory and FPS are untested.', thresholds: { gameFirstLoadMiB: 12, heroFirstLoadMiB: 4, maxAtlasDimension: 4096, transparentPaddingPixels: 4, heroIdleDifferentPixelFrames: 4, minimumFrames, actionDurationsMs: timing }, cats: catReports, checks };
await fs.mkdir(path.dirname(output), { recursive: true });
await fs.writeFile(output, JSON.stringify(result, null, 2) + '\n');
console.log(`${summary.pass} pass, ${summary.fail} fail, ${summary.notTested} not-tested; ${relative(output)}`);
if (summary.fail && !args.includes('--report-only')) process.exitCode = 1;
