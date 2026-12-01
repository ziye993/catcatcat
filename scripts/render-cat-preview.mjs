#!/usr/bin/env node
/** Offline atlas QA only: mechanically crops manifest frames; never redraws art. */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(root, '.tmp/art-tools/package.json'));
const sharp = require('sharp');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const args = process.argv.slice(2);
const option = (name, fallback) => args.includes(name) ? args[args.indexOf(name) + 1] : fallback;
const cats = option('--cats', 'orange,black,siamese,white,gray,calico').split(',').filter(Boolean);
const version = option('--version', 'storybook-v1');
const outputDir = path.resolve(root, option('--out', 'artifacts/cat-review'));
const fps = Math.max(5, Math.min(30, Number(option('--fps', '20'))));
const DIRECTIONS = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'];
const names = { orange: 'Orange tabby', black: 'Black cat', siamese: 'Siamese', white: 'White cat', gray: 'Russian blue', calico: 'Calico' };
const publicRoot = path.resolve(root, 'apps/web/public');
const digest = (data) => createHash('sha256').update(data).digest('hex');
const reports = [];
await fs.mkdir(outputDir, { recursive: true });

async function readCat(id) {
  if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`Invalid cat id: ${id}`);
  const base = path.join(publicRoot, 'assets/cats', id, version);
  const bytes = await fs.readFile(path.join(base, 'manifest.json'));
  const manifest = JSON.parse(bytes.toString('utf8'));
  if (manifest.schemaVersion !== 1 || !manifest.game || !manifest.hero) throw new Error(`${id}: unsupported manifest`);
  return { id, base, manifest, manifestSha256: digest(bytes), textures: new Map(), frames: new Map() };
}

function resolveClip(character, action, direction) {
  const clip = character.clips[action];
  if (!clip) throw new Error(`${character.assetId}: missing requested action ${action}; preview does not silently substitute Idle`);
  let resolved = direction;
  if (!clip.directions[resolved]) {
    const origin = DIRECTIONS.indexOf(direction);
    const available = DIRECTIONS.filter(item => clip.directions[item]);
    const distance = (item) => Math.min((DIRECTIONS.indexOf(item) - origin + 8) % 8, (origin - DIRECTIONS.indexOf(item) + 8) % 8);
    available.sort((a, b) => distance(a) - distance(b));
    resolved = available[0];
  }
  let entry = clip.directions[resolved], mirror = false;
  const seen = new Set([resolved]);
  while (entry?.mirrorOf) {
    if (seen.has(entry.mirrorOf)) throw new Error('Circular direction mirror');
    seen.add(entry.mirrorOf);
    mirror = !mirror;
    entry = clip.directions[entry.mirrorOf];
  }
  if (!entry?.frames?.length) throw new Error(`${action}/${direction}: empty frame sequence`);
  return { frames: entry.frames, mirror, resolved, loop: clip.loop, duration: entry.frames.reduce((sum, frame) => sum + frame.durationMs, 0) };
}

function sample(character, action, direction, elapsed) {
  const clip = resolveClip(character, action, direction);
  let time = clip.loop ? Math.max(0, elapsed) % clip.duration : Math.min(Math.max(0, elapsed), clip.duration - .001);
  let index = 0;
  while (index < clip.frames.length - 1 && time >= clip.frames[index].durationMs) time -= clip.frames[index++].durationMs;
  return { ...clip, frame: clip.frames[index], index };
}

async function frameImage(cat, character, frame) {
  const texture = character.textures[frame.texture];
  if (!texture) throw new Error(`Missing texture ${frame.texture}`);
  if (/^https?:/i.test(texture.src)) throw new Error('Offline QA requires locally archived textures');
  const filename = texture.src.startsWith('/') ? path.join(publicRoot, texture.src.slice(1)) : path.resolve(cat.base, texture.src);
  if (!filename.startsWith(`${publicRoot}${path.sep}`)) throw new Error('Texture escaped the public asset directory');
  let buffer = cat.textures.get(filename);
  if (!buffer) {
    buffer = await fs.readFile(filename);
    const record = cat.manifest.files?.find(file => file.file === path.basename(filename));
    if (record?.sha256 && digest(buffer) !== record.sha256) throw new Error(`${filename}: atlas changed since its manifest; wait for compilation to finish`);
    cat.textures.set(filename, buffer);
  }
  const rect = frame.rect, key = `${filename}:${rect.x},${rect.y},${rect.w},${rect.h}`;
  if (!cat.frames.has(key)) {
    const png = await sharp(buffer).extract({ left: rect.x, top: rect.y, width: rect.w, height: rect.h }).png().toBuffer();
    cat.frames.set(key, await loadImage(png));
  }
  return cat.frames.get(key);
}

async function drawCat(ctx, cat, character, action, direction, elapsed, x, ground, displayWidth) {
  const sampled = sample(character, action, direction, elapsed);
  const image = await frameImage(cat, character, sampled.frame);
  const scale = displayWidth / character.logicalSize.width;
  const frame = sampled.frame, lift = Math.max(0, frame.lift ?? 0);
  ctx.save();
  ctx.translate(x, ground);
  const shadowRatio = displayWidth / character.displayWidth;
  ctx.fillStyle = '#61554824';
  ctx.beginPath();
  ctx.ellipse(0, character.shadow.y * shadowRatio, character.shadow.rx * shadowRatio, character.shadow.ry * shadowRatio, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.scale(sampled.mirror ? -scale : scale, scale);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, frame.trimOffset.x - character.pivot.x, frame.trimOffset.y - character.pivot.y - lift, frame.rect.w, frame.rect.h);
  ctx.restore();
  return sampled;
}

function backdrop(ctx, width, height, title, detail) {
  ctx.fillStyle = '#f4eee4'; ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#54463a'; ctx.font = 'bold 24px sans-serif'; ctx.fillText(title, 26, 36);
  ctx.fillStyle = '#857766'; ctx.font = '13px sans-serif'; ctx.fillText(detail, 26, 61);
}

function groundLine(ctx, x1, x2, y) {
  ctx.save(); ctx.strokeStyle = '#b4a79477'; ctx.setLineDash([3, 5]);
  ctx.beginPath(); ctx.moveTo(x1, y + .5); ctx.lineTo(x2, y + .5); ctx.stroke(); ctx.restore();
}

async function rosterPreview() {
  const columns = 3, cellWidth = 400, cellHeight = 580, header = 86;
  const canvas = createCanvas(columns * cellWidth, Math.ceil(cats.length / columns) * cellHeight + header);
  const ctx = canvas.getContext('2d');
  backdrop(ctx, canvas.width, canvas.height, 'CAT ROSTER / OFFLINE ATLAS QA', 'Manifest crops only. Hero 320 px + game 128 / 64 px. This is not a browser or in-game performance test.');
  for (let i = 0; i < cats.length; i++) {
    const cat = await readCat(cats[i]);
    const x = i % columns * cellWidth, y = header + Math.floor(i / columns) * cellHeight;
    ctx.fillStyle = (i + Math.floor(i / columns)) % 2 ? '#f9f5ed' : '#eee7db'; ctx.fillRect(x + 8, y + 4, cellWidth - 16, cellHeight - 12);
    ctx.fillStyle = '#514537'; ctx.font = 'bold 20px sans-serif'; ctx.fillText(names[cat.id] ?? cat.id, x + 24, y + 34);
    ctx.fillStyle = '#8a7c6b'; ctx.font = '12px sans-serif'; ctx.fillText(`${cat.id} / ${cat.manifest.version} / ${cat.manifest.reviewStatus ?? 'unrecorded'}`, x + 24, y + 54);
    groundLine(ctx, x + 40, x + 360, y + 354);
    await drawCat(ctx, cat, cat.manifest.hero, 'Idle', 'S', 0, x + 200, y + 354, 320);
    ctx.fillStyle = '#7d715f'; ctx.font = '13px sans-serif'; ctx.fillText('HERO / 320 px logical canvas', x + 106, y + 383);
    groundLine(ctx, x + 46, x + 212, y + 518); groundLine(ctx, x + 262, x + 354, y + 518);
    const medium = await drawCat(ctx, cat, cat.manifest.game, 'Idle', 'SE', 0, x + 126, y + 518, 128);
    await drawCat(ctx, cat, cat.manifest.game, 'Idle', 'SE', 0, x + 310, y + 518, 64);
    ctx.fillStyle = '#7d715f'; ctx.font = '12px sans-serif'; ctx.fillText(`GAME / 128 px / ${medium.resolved}`, x + 62, y + 547); ctx.fillText('GAME / 64 px', x + 271, y + 547);
    reports.push({ heroId: cat.id, manifestSha256: cat.manifestSha256, version: cat.manifest.version });
    cat.frames.clear(); cat.textures.clear();
  }
  const output = path.join(outputDir, 'roster-offline-qa.png');
  await fs.writeFile(output, canvas.toBuffer('image/png'));
  console.log(output);
  return output;
}

async function renderAnimation(action) {
  const cat = await readCat('orange'), game = cat.manifest.game;
  const hero = cat.manifest.hero.clips[action] ? cat.manifest.hero : game;
  const direction = hero === game ? 'SE' : 'S';
  const duration = Math.max(resolveClip(game, action, 'SE').duration, resolveClip(hero, action, direction).duration);
  const loop = resolveClip(game, action, 'SE').loop;
  const frames = Math.ceil((duration + (loop ? 0 : 500)) / 1000 * fps);
  const width = 760, height = 480;
  const output = path.join(outputDir, `orange-${action.toLowerCase()}-offline.webp`);
  const child = spawn('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'rawvideo', '-pixel_format', 'rgba', '-video_size', `${width}x${height}`, '-framerate', String(fps), '-i', 'pipe:0', '-an', '-c:v', 'libwebp_anim', '-quality', '86', '-loop', '0', output], { windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] });
  child.stdin.on('error', () => undefined);
  let errors = ''; child.stderr.on('data', data => { errors += data.toString(); });
  const exited = new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', code => code === 0 ? resolve() : reject(new Error(`ffmpeg ${action}: ${errors}`)));
  });
  // A failed encoder can exit while frames are still being prepared.
  void exited.catch(() => undefined);
  try {
    for (let i = 0; i < frames; i++) {
      const canvas = createCanvas(width, height), ctx = canvas.getContext('2d'), time = i * 1000 / fps;
      backdrop(ctx, width, height, `ORANGE / ${action.toUpperCase()} / OFFLINE ATLAS QA`, 'Exact manifest timing, trim offsets and foot pivot. Neutral background; no additional character drawings.');
      groundLine(ctx, 35, 355, 406); groundLine(ctx, 407, 575, 338); groundLine(ctx, 639, 732, 338);
      const large = await drawCat(ctx, cat, hero, action, direction, time, 195, 406, 320);
      const small = await drawCat(ctx, cat, game, action, 'SE', time, 489, 338, 128);
      await drawCat(ctx, cat, game, action, 'SE', time, 685, 338, 64);
      ctx.fillStyle = '#746755'; ctx.font = '13px sans-serif';
      ctx.fillText(`${hero === game ? 'GAME ATLAS ENLARGED' : 'HERO ATLAS'} / 320 px`, 78, 437);
      ctx.fillText('GAME / 128 px', 443, 370); ctx.fillText('GAME / 64 px', 642, 370);
      ctx.font = '12px sans-serif'; ctx.fillText(`${Math.round(time)} ms | large #${large.index + 1} | game #${small.index + 1} | ${small.resolved}${loop ? ' | looping clip' : ' | one-shot replay for review'}`, 393, 410);
      const pixels = ctx.getImageData(0, 0, width, height).data;
      if (!child.stdin.write(Buffer.from(pixels.buffer, pixels.byteOffset, pixels.byteLength))) await once(child.stdin, 'drain');
    }
    child.stdin.end();
    await exited;
  } catch (error) {
    child.kill();
    await exited.catch(() => undefined);
    throw error;
  }
  const info = await sharp(output, { animated: true }).metadata();
  if ((info.pages ?? 1) < 2) throw new Error(`${output}: animation encoder produced only one frame`);
  console.log(output);
  return { file: path.basename(output), action, fps, durationMs: frames * 1000 / fps, pages: info.pages, largeSource: hero === game ? 'game' : 'hero', manifestSha256: cat.manifestSha256 };
}

async function actionFrameSheet() {
  const cat = await readCat('orange');
  const actions = ['Idle', 'Run', 'Collect', 'Rob', 'Victory'];
  const columns = 6, cell = 156, rowHeight = 176, header = 88;
  const canvas = createCanvas(columns * cell, actions.length * rowHeight + header), ctx = canvas.getContext('2d');
  backdrop(ctx, canvas.width, canvas.height, 'ORANGE MOTION / OFFLINE FRAME CONTACTS', 'Six samples per game clip at 128 px. Exact source pixels, source timing and fixed manifest foot pivot.');
  for (let row = 0; row < actions.length; row++) {
    const action = actions[row], clip = resolveClip(cat.manifest.game, action, 'SE');
    for (let col = 0; col < columns; col++) {
      const x = col * cell, y = header + row * rowHeight;
      const elapsed = clip.duration * col / (clip.loop ? columns : columns - 1);
      ctx.fillStyle = (row + col) % 2 ? '#f9f5ed' : '#eee7db'; ctx.fillRect(x + 3, y + 3, cell - 6, rowHeight - 6);
      ctx.fillStyle = '#675948'; ctx.font = '12px sans-serif'; ctx.fillText(`${action} / ${Math.round(elapsed)} ms`, x + 12, y + 22);
      groundLine(ctx, x + 14, x + cell - 14, y + 149);
      await drawCat(ctx, cat, cat.manifest.game, action, 'SE', elapsed, x + cell / 2, y + 149, 128);
    }
  }
  const filename = path.join(outputDir, 'orange-motion-frames-offline.png');
  await fs.writeFile(filename, canvas.toBuffer('image/png'));
  console.log(filename);
  return filename;
}

const contact = await rosterPreview();
const frameSheet = await actionFrameSheet();
const animations = [];
if (!args.includes('--skip-animations')) {
  const probe = spawnSync('ffmpeg', ['-version'], { windowsHide: true, encoding: 'utf8' });
  if (probe.status !== 0) throw new Error('ffmpeg is required for animated WebP previews; rerun with --skip-animations for PNG only');
  for (const action of ['Idle', 'Run', 'Collect', 'Rob', 'Victory']) animations.push(await renderAnimation(action));
}
await fs.writeFile(path.join(outputDir, 'offline-qa-index.json'), `${JSON.stringify({ generatedAt: new Date().toISOString(), reviewType: 'offline-manifest-atlas-playback', isBrowserTest: false, isPerformanceTest: false, contactSheet: path.basename(contact), frameSheet: path.basename(frameSheet), sizes: { hero: 320, game: [128, 64] }, cats: reports, animations }, null, 2)}\n`);
