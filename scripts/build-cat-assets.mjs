#!/usr/bin/env node
/**
 * Compile reviewed cat artwork; never invent missing drawings or directions.
 *
 * node scripts/build-cat-assets.mjs --cat orange
 * node scripts/build-cat-assets.mjs --allow-missing
 *
 * Dependency install: npm install --prefix .tmp/art-tools sharp @napi-rs/canvas
 * Source layouts, overrides, approval and provenance live in production-config.json.
 * extraSheets accepts {file,columns,rows,clips:[{action,direction,row,columns?,durationMs,loop}]}.
 * Source sheets must already have actual transparency. Opaque/checkerboard sources fail.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { actionMotion, deformCatCanvas } from './cat-motion.mjs';

const workspace = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const localRequire = createRequire(path.join(workspace, '.tmp/art-tools/package.json'));
let sharp, createCanvas, loadImage;
try {
  sharp = localRequire('sharp');
  ({ createCanvas, loadImage } = localRequire('@napi-rs/canvas'));
} catch {
  throw new Error('Install compilation dependencies: npm install --prefix .tmp/art-tools sharp @napi-rs/canvas');
}
const args = process.argv.slice(2);
const option = (name, fallback) => {
  const i = args.indexOf(name);
  return i < 0 ? fallback : args[i + 1];
};
const configPath = path.resolve(workspace, option('--config', 'artifacts/source-art/cats/production-config.json'));
const configText = await fs.readFile(configPath, 'utf8');
const config = JSON.parse(configText);
const selected = option('--cat', option('--cats', config.cats.join(','))).split(',').filter(Boolean);
const allowMissing = args.includes('--allow-missing');
const only1x = args.includes('--skip-2x');
const sha256 = data => createHash('sha256').update(data).digest('hex');
const median = numbers => {
  const sorted = [...numbers].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};
const exists = file => fs.access(file).then(() => true, () => false);
const loops = new Set(['Idle', 'Run', 'Play', 'Victory', 'LookAround', 'Tired']);
const p0Actions = ['Idle', 'Run', 'Collect', 'Play', 'Rob', 'Hit', 'Boost', 'Finish', 'Victory', 'Defeat'];
const deliveryActions = [...p0Actions, 'Entrance', 'Selected', 'LookAround', 'Bump', 'Tired', 'Emote'];
const meshSourceMethod = 'AI-generated key pose with local 2D cutout mesh animation';
const eventPhases = { Collect: .55, Play: .5, Rob: .43, Finish: .4 };

function connectedSubjects(data, width, height, threshold) {
  const count = width * height, labels = new Int32Array(count), queue = new Int32Array(count), components = [];
  for (let start = 0; start < count; start++) {
    if (labels[start] || data[start * 4 + 3] < threshold) continue;
    const label = components.length + 1;
    let head = 0, tail = 1, minX = width, minY = height, maxX = -1, maxY = -1;
    queue[0] = start; labels[start] = label;
    while (head < tail) {
      const p = queue[head++], x = p % width, y = Math.floor(p / width);
      minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if ((!dx && !dy) || nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        const next = ny * width + nx;
        if (!labels[next] && data[next * 4 + 3] >= threshold) { labels[next] = label; queue[tail++] = next; }
      }
    }
    components.push({ label, pixels: tail, minX, minY, maxX, maxY });
  }
  return { labels, components };
}

/** Remove isolated alpha noise while retaining disconnected whiskers and paws. */
function cleanAlpha(data, width, height, cleanup) {
  const count = width * height, visited = new Uint8Array(count);
  const labels = new Int32Array(count), queue = new Int32Array(count);
  const components = [];
  for (let start = 0; start < count; start++) {
    if (visited[start] || data[start * 4 + 3] < cleanup.alphaThreshold) continue;
    const label = components.length + 1;
    let head = 0, tail = 1, minX = width, minY = height, maxX = -1, maxY = -1;
    queue[0] = start; visited[start] = 1;
    while (head < tail) {
      const pixel = queue[head++], x = pixel % width, y = Math.floor(pixel / width);
      labels[pixel] = label;
      minX = Math.min(minX, x); minY = Math.min(minY, y);
      maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if ((!dx && !dy) || nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        const next = ny * width + nx;
        if (!visited[next] && data[next * 4 + 3] >= cleanup.alphaThreshold) {
          visited[next] = 1; queue[tail++] = next;
        }
      }
    }
    components.push({ label, pixels: tail, minX, minY, maxX, maxY });
  }
  const largest = Math.max(0, ...components.map(c => c.pixels));
  if (largest < cleanup.minimumOpaquePixels) throw new Error('Empty/too-small artwork cell');
  const minPixels = Math.max(cleanup.componentAbsoluteMin, largest * cleanup.componentRelativeMin);
  const kept = components.filter(c => c.pixels >= minPixels);
  const keepLabels = new Set(kept.map(c => c.label));
  let transparent = 0, removedPixels = 0;
  // Preserve soft anti-alias pixels adjacent to kept components (2px neighborhood).
  for (let p = 0; p < count; p++) {
    const alpha = data[p * 4 + 3];
    if (!alpha) { transparent++; continue; }
    if (keepLabels.has(labels[p])) continue;
    let adjacent = false;
    if (alpha < cleanup.alphaThreshold) {
      const x = p % width, y = Math.floor(p / width);
      for (let dy = -2; dy <= 2 && !adjacent; dy++) for (let dx = -2; dx <= 2; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && nx < width && ny >= 0 && ny < height && keepLabels.has(labels[ny * width + nx])) { adjacent = true; break; }
      }
    }
    if (!adjacent) { data[p * 4 + 3] = 0; removedPixels++; transparent++; }
  }
  if (transparent / count < cleanup.minimumTransparentFraction) throw new Error('Artwork cell has no usable transparent background');
  const bbox = {
    left: Math.max(0, Math.min(...kept.map(c => c.minX)) - 2),
    top: Math.max(0, Math.min(...kept.map(c => c.minY)) - 2),
    right: Math.min(width, Math.max(...kept.map(c => c.maxX)) + 3),
    bottom: Math.min(height, Math.max(...kept.map(c => c.maxY)) + 3),
  };
  return { data, bbox, removedPixels, components: components.length, retainedComponents: kept.length };
}

async function readSheet(file, definition, cleanup, sourceRecords, warnings) {
  if (!await exists(file)) return null;
  const source = await fs.readFile(file);
  const metadata = await sharp(source).metadata();
  if (!metadata.hasAlpha) throw new Error(`${file}: source must have a real alpha channel`);
  const cols = definition.columns, rows = definition.rows;
  // Generated sheets may be logically gridded but do not have equal cell boundaries.
  // Identify complete alpha subjects first; nominal cells only determine ordering/scale.
  const raw = await sharp(source).ensureAlpha().raw().toBuffer();
  const subjectThreshold = cleanup.subjectAlphaThreshold ?? 64;
  const { labels, components } = connectedSubjects(raw, metadata.width, metadata.height, subjectThreshold);
  const sorted = [...components].sort((a, b) => b.pixels - a.pixels);
  const subjects = sorted.slice(0, rows * cols);
  if (subjects.length !== rows * cols || subjects.at(-1).pixels < Math.max(cleanup.minimumOpaquePixels, median(subjects.map(s => s.pixels)) * .12)) {
    throw new Error(`${path.basename(file)}: expected ${rows * cols} separate cat subjects; segmentation found ${subjects.filter(s => s.pixels >= cleanup.minimumOpaquePixels).length}. Review touching figures or empty cells.`);
  }
  subjects.sort((a, b) => (a.minY + a.maxY) - (b.minY + b.maxY));
  const ordered = [];
  for (let row = 0; row < rows; row++) ordered.push(...subjects.slice(row * cols, (row + 1) * cols).sort((a, b) => (a.minX + a.maxX) - (b.minX + b.maxX)));
  const subjectLabels = new Set(subjects.map(s => s.label));
  const belonging = new Map(subjects.map(s => [s.label, [s]]));
  // Keep nearby detached props/whiskers while never borrowing another cat's pixels.
  for (const component of components) {
    if (subjectLabels.has(component.label) || component.pixels < cleanup.componentAbsoluteMin) continue;
    let owner, distance = Infinity;
    for (const subject of subjects) {
      const dx = Math.max(0, subject.minX - component.maxX, component.minX - subject.maxX);
      const dy = Math.max(0, subject.minY - component.maxY, component.minY - subject.maxY);
      const gap = Math.hypot(dx, dy);
      if (gap < distance) { owner = subject; distance = gap; }
    }
    if (owner && distance <= Math.min(metadata.width / cols, metadata.height / rows) * .08 && component.pixels >= owner.pixels * cleanup.componentRelativeMin) belonging.get(owner.label).push(component);
  }
  const cells = [];
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
    const subject = ordered[row * cols + col], parts = belonging.get(subject.label);
    const own = new Set(parts.map(p => p.label)), pad = cleanup.subjectEdgePadding ?? 4;
    const left = Math.max(0, Math.min(...parts.map(p => p.minX)) - pad), top = Math.max(0, Math.min(...parts.map(p => p.minY)) - pad);
    const right = Math.min(metadata.width, Math.max(...parts.map(p => p.maxX)) + pad + 1), bottom = Math.min(metadata.height, Math.max(...parts.map(p => p.maxY)) + pad + 1);
    const width = right - left, height = bottom - top, pixels = Buffer.alloc(width * height * 4);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const sx = left + x, sy = top + y, src = sy * metadata.width + sx, alpha = raw[src * 4 + 3];
      let retain = own.has(labels[src]);
      if (!retain && alpha > 0 && alpha < subjectThreshold) {
        for (let dy = -2; dy <= 2 && !retain; dy++) for (let dx = -2; dx <= 2; dx++) {
          const nx = sx + dx, ny = sy + dy;
          if (nx >= 0 && nx < metadata.width && ny >= 0 && ny < metadata.height && own.has(labels[ny * metadata.width + nx])) { retain = true; break; }
        }
      }
      if (retain) {
        raw.copy(pixels, (y * width + x) * 4, src * 4, src * 4 + 4);
        // Generated interiors often fluctuate between alpha 252 and 253, which is
        // invisible haze but expensive alpha noise. Preserve the actual soft edge.
        if (alpha >= (cleanup.opaqueAlphaThreshold ?? 240)) pixels[(y * width + x) * 4 + 3] = 255;
      }
    }
    let cleaned;
    try { cleaned = cleanAlpha(pixels, width, height, cleanup); }
    catch (error) { throw new Error(`${path.basename(file)} cell row=${row + 1} col=${col + 1}: ${error.message}`); }
    const localBox = cleaned.bbox;
    if (left === 0 || top === 0 || right === metadata.width || bottom === metadata.height) warnings.push(`${path.basename(file)} cell ${row + 1}/${col + 1}: artwork touches source sheet boundary; review possible clipping`);
    const png = await sharp(cleaned.data, { raw: { width, height, channels: 4 } })
      .extract({ left: localBox.left, top: localBox.top, width: localBox.right - localBox.left, height: localBox.bottom - localBox.top }).png().toBuffer();
    const cellWidth = metadata.width / cols, cellHeight = metadata.height / rows;
    const bbox = { left: left + localBox.left - col * cellWidth, top: top + localBox.top - row * cellHeight, right: left + localBox.right - col * cellWidth, bottom: top + localBox.bottom - row * cellHeight };
    const subjectWidth = bbox.right - bbox.left, subjectHeight = bbox.bottom - bbox.top;
    let torsoMass = 0, torsoMomentX = 0;
    // The lower torso ignores upright tails, faces and the farthest reaching paws.
    for (let y = Math.ceil(localBox.top + subjectHeight * .52); y < Math.floor(localBox.top + subjectHeight * .82); y++) {
      for (let x = Math.ceil(localBox.left + subjectWidth * .12); x < Math.floor(localBox.right - subjectWidth * .12); x++) {
        const alpha = cleaned.data[(y * width + x) * 4 + 3];
        if (alpha < 128) continue;
        torsoMass += alpha; torsoMomentX += (x - localBox.left) * alpha;
      }
    }
    cells.push({
      image: await loadImage(png), png, bbox, cellWidth, cellHeight,
      width: bbox.right - bbox.left, height: bbox.bottom - bbox.top,
      relativeWidth: (bbox.right - bbox.left) / cellWidth,
      relativeHeight: (bbox.bottom - bbox.top) / cellHeight,
      torsoCenterX: torsoMass ? torsoMomentX / torsoMass : subjectWidth / 2,
      source: path.basename(file), row, column: col,
      removedPixels: cleaned.removedPixels,
    });
  }
  sourceRecords.push({ file: path.relative(workspace, file).replaceAll('\\', '/'), sha256: sha256(source), width: metadata.width, height: metadata.height, columns: cols, rows, hasAlpha: true, extraction: 'complete connected alpha subjects ordered by row and column', extractedCells: cells.length, removedNoisePixels: cells.reduce((n, c) => n + c.removedPixels, 0) });
  return cells;
}

function frameSpec(pose, options = {}) {
  return {
    pose, durationMs: 100, scaleX: 1, scaleY: 1, rotation: 0, shiftX: 0, shiftY: 0,
    ...(Number.isFinite(pose.torsoCenterX) ? { anchorX: (pose.bbox.left + pose.torsoCenterX) / pose.cellWidth } : {}),
    ...options,
  };
}
function keyPoseFrames(pose, action, durationMs, count, direction = 'SE') {
  count = config.game.frameCounts?.[action] ?? Math.max(count, actionMotion(action, 0, direction, 256).frameCount);
  return Array.from({ length: count }, (_, i) => {
    return frameSpec(pose, {
      durationMs: durationMs / count, localMesh: true, action, direction,
      phase: loops.has(action) ? i / count : i / Math.max(1, count - 1),
    });
  });
}

function addActionEvent(frames, action, event, eventPhase) {
  if (!event) return;
  const target = eventPhase ?? eventPhases[action] ?? .5;
  let nearest = 0;
  for (let i = 1; i < frames.length; i++) if (Math.abs(frames[i].phase - target) < Math.abs(frames[nearest].phase - target)) nearest = i;
  frames[nearest].event = event;
}

function putClip(clips, action, direction, frames, sourceMethod, loop = loops.has(action)) {
  clips[action] ??= { loop, directions: {}, sourceMethods: {} };
  clips[action].loop = loop;
  clips[action].directions[direction] = frames;
  clips[action].sourceMethods[direction] = sourceMethod;
}

function addSheetClips(clips, cells, definition) {
  if (definition.directionColumns && definition.actionRows) {
    definition.actionRows.forEach((row, rowIndex) => definition.directionColumns.forEach((direction, column) => {
      const pose = cells[rowIndex * definition.columns + column];
      if (!pose) throw new Error(`${definition.file}: missing ${row.action}/${direction} key pose`);
      const frames = keyPoseFrames(pose, row.action, row.durationMs, config.game.keyPoseFrames, direction);
      addActionEvent(frames, row.action, row.event, row.eventPhase);
      putClip(clips, row.action, direction, frames, `${meshSourceMethod}${pose.mirroredFrom ? `; mirrored ${pose.mirroredFrom} for a symmetric coat` : ''}`, row.loop ?? loops.has(row.action));
    }));
  }
  for (const clip of definition.clips ?? []) {
    const columns = clip.columns ?? Array.from({ length: definition.columns }, (_, i) => i);
    const indices = clip.cells ?? columns.map(col => clip.row * definition.columns + col);
    const poses = indices.map(index => cells[index]);
    if (poses.some(pose => !pose)) throw new Error(`${definition.file}: clip ${clip.action}/${clip.direction} indexes a missing cell`);
    // Horizontal sheet layout is removed using the lower-torso alpha centroid.
    // Authored run height changes remain relative to the common row ground line.
    const anchorY = definition.preserveVerticalMotion ? Math.max(...poses.map(p => p.bbox.bottom / p.cellHeight)) : undefined;
    const frames = poses.map((pose, i) => frameSpec(pose, {
      durationMs: clip.frameDurationsMs?.[i] ?? clip.durationMs / poses.length,
      ...(anchorY == null ? {} : { anchorY }),
      event: clip.event && i === (clip.eventFrame ?? Math.floor(poses.length / 2)) ? clip.event : undefined,
    }));
    putClip(clips, clip.action, clip.direction, frames, 'AI-generated individual source animation frames', clip.loop ?? loops.has(clip.action));
  }
}

function referenceScale(poses, settings) {
  const standing = poses.slice(0, 8);
  return Math.min(settings.targetHeight / median(standing.map(p => p.relativeHeight)), settings.targetWidth / Math.max(...standing.map(p => p.relativeWidth)));
}

function fitScale(frames, size, pivot, preferred) {
  let left = 0, right = 0, above = 0, below = 0;
  for (const frame of frames) {
    const pose = frame.pose;
    const ax = frame.anchorX == null ? pose.relativeWidth / 2 : frame.anchorX - pose.bbox.left / pose.cellWidth;
    const ay = frame.anchorY == null ? pose.relativeHeight : frame.anchorY - pose.bbox.top / pose.cellHeight;
    left = Math.max(left, ax * frame.scaleX);
    right = Math.max(right, (pose.relativeWidth - ax) * frame.scaleX);
    above = Math.max(above, ay * frame.scaleY);
    below = Math.max(below, (pose.relativeHeight - ay) * frame.scaleY);
  }
  const margin = size / 32;
  return Math.min(preferred, ...[
    [pivot.x - margin, left], [size - pivot.x - margin, right],
    [pivot.y - margin, above], [size - pivot.y - margin, below],
  ].filter(([, extent]) => extent > 0).map(([room, extent]) => room / extent));
}

function renderFrame(frame, size, pivot, sourceScale, returnCanvas = false) {
  const canvas = createCanvas(size, size), ctx = canvas.getContext('2d');
  const pose = frame.pose;
  const width = pose.relativeWidth * sourceScale, height = pose.relativeHeight * sourceScale;
  const anchorX = frame.anchorX == null ? width / 2 : (frame.anchorX - pose.bbox.left / pose.cellWidth) * sourceScale;
  const anchorY = frame.anchorY == null ? height : (frame.anchorY - pose.bbox.top / pose.cellHeight) * sourceScale;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(pivot.x + frame.shiftX, pivot.y + frame.shiftY);
  ctx.rotate(frame.rotation * Math.PI / 180);
  ctx.scale(frame.scaleX, frame.scaleY);
  ctx.drawImage(pose.image, -anchorX, -anchorY, width, height);
  if (frame.localMesh) {
    const motion = actionMotion(frame.action, frame.phase, frame.direction, size, {
      pivot, bounds: { left: pivot.x - anchorX, top: pivot.y - anchorY, width, height },
    });
    const result = deformCatCanvas(canvas, createCanvas, motion);
    return returnCanvas ? result : result.toBuffer('image/png');
  }
  return returnCanvas ? canvas : canvas.toBuffer('image/png');
}

async function writeImage(file, source, quality, outputs) {
  const buffer = await sharp(source).webp({ quality, alphaQuality: 100, effort: 5 }).toBuffer();
  await fs.writeFile(file, buffer);
  const { width, height } = await sharp(buffer).metadata();
  outputs.push({ file: path.basename(file), width, height, bytes: buffer.length, sha256: sha256(buffer), colorSpace: 'sRGB', alpha: true });
  return buffer;
}

async function packCharacter({ id, clips, size, pivot, scale, displayWidth, stem, settings, outDir, outputs }) {
  const pad = settings.padding;
  const frames = [], unique = new Map(), mappedClips = {}, references = [];
  for (const [action, clip] of Object.entries(clips)) {
    mappedClips[action] = { loop: clip.loop, directions: {} };
    for (const [direction, entries] of Object.entries(clip.directions)) {
      mappedClips[action].directions[direction] = { frames: [] };
      for (const spec of entries) {
        const rendered = renderFrame(spec, size, pivot, scale, true);
        const rgba = rendered.getContext('2d').getImageData(0, 0, size, size).data;
        let left = size, top = size, right = 0, bottom = 0;
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (rgba[(y * size + x) * 4 + 3] > 0) {
          left = Math.min(left, x); top = Math.min(top, y); right = Math.max(right, x + 1); bottom = Math.max(bottom, y + 1);
        }
        if (left >= right || top >= bottom) throw new Error(`${id}/${action}/${direction}: empty rendered frame`);
        left = Math.max(0, left - 1); top = Math.max(0, top - 1); right = Math.min(size, right + 1); bottom = Math.min(size, bottom + 1);
        const w = right - left, h = bottom - top;
        const cropped = createCanvas(w, h);
        cropped.getContext('2d').drawImage(rendered, left, top, w, h, 0, 0, w, h);
        const png = cropped.toBuffer('image/png');
        const digest = sha256(png);
        let index = unique.get(digest);
        if (index === undefined) { index = frames.length; frames.push({ png, w, h, index, action }); unique.set(digest, index); }
        const record = {
          texture: 0, rect: { x: 0, y: 0, w, h },
          trimOffset: { x: left, y: top }, durationMs: Math.round(spec.durationMs * 1000) / 1000,
          ...(spec.event ? { event: spec.event } : {}),
        };
        mappedClips[action].directions[direction].frames.push(record);
        references.push({ index, record });
      }
    }
  }
  const pages = [];
  let page = { frames: [], width: 0, height: 0 }, x = pad, y = pad, rowHeight = 0, group = null;
  const packedFrames = [...frames].sort((a, b) => (settings.splitByAction ? a.action.localeCompare(b.action) : 0) || b.h - a.h || b.w - a.w);
  for (const frame of packedFrames) {
    if (pages.length === 0 || (settings.splitByAction && group !== frame.action)) {
      group = frame.action; page = { frames: [], width: 0, height: 0, action: group }; pages.push(page); x = pad; y = pad; rowHeight = 0;
    }
    if (frame.w + 2 * pad > settings.maxAtlasSize || frame.h + 2 * pad > settings.maxAtlasSize) throw new Error('Trimmed frame exceeds texture budget');
    if (x + frame.w + pad > settings.maxAtlasSize) { x = pad; y += rowHeight + pad * 2; rowHeight = 0; }
    if (y + frame.h + pad > settings.maxAtlasSize) {
      page = { frames: [], width: 0, height: 0, action: group }; pages.push(page); x = pad; y = pad; rowHeight = 0;
    }
    Object.assign(frame, { page: pages.length - 1, x, y });
    page.frames.push(frame); page.width = Math.max(page.width, x + frame.w + pad); page.height = Math.max(page.height, y + frame.h + pad);
    x += frame.w + pad * 2; rowHeight = Math.max(rowHeight, frame.h);
  }
  for (const { index, record } of references) {
    const placement = frames[index]; record.texture = placement.page; record.rect.x = placement.x; record.rect.y = placement.y;
  }
  const textures = [];
  for (let pageNumber = 0; pageNumber < pages.length; pageNumber++) {
    const { frames: pageFrames, width, height } = pages[pageNumber];
    const composite = pageFrames.map(frame => ({ input: frame.png, left: frame.x, top: frame.y }));
    const atlas = await sharp({ create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(composite).png().toBuffer();
    const groupPage = pages.slice(0, pageNumber + 1).filter(p => p.action === pages[pageNumber].action).length;
    const filename = settings.splitByAction ? `${stem}-${pages[pageNumber].action.toLowerCase()}${groupPage > 1 ? `-${groupPage}` : ''}.webp` : pageNumber === 0 ? `${stem}.webp` : `${stem}-${pageNumber + 1}.webp`;
    await writeImage(path.join(outDir, filename), atlas, settings.quality, outputs);
    textures.push({ src: filename, width, height });
  }
  return {
    schemaVersion: 1, assetId: id, version: config.version,
    logicalSize: { width: size, height: size }, pivot, displayWidth,
    shadow: { rx: 20, ry: 5, y: 0 }, textures, clips: mappedClips,
    fallbackSrc: 'fallback.webp', silhouetteSrc: 'silhouette.webp',
  };
}

function coverage(clips, directions) {
  return Object.fromEntries(deliveryActions.map(action => {
    const clip = clips[action], present = Object.keys(clip?.directions ?? {});
    return [action, {
      directions: present,
      missingDirections: directions.filter(d => !present.includes(d)),
      sourceMethod: clip?.sourceMethods ?? {},
      frames: Object.fromEntries(present.map(d => [d, clip.directions[d].length])),
      sourceImages: Object.fromEntries(present.map(d => [d, [...new Set(clip.directions[d].map(f => f.pose.source))]])),
    }];
  }));
}

async function contactSheet(file, id, clips, scale) {
  const samples = [];
  for (const [action, clip] of Object.entries(clips)) {
    for (const [direction, frames] of Object.entries(clip.directions)) {
      if (action === 'Run') for (const index of [0, 2, 4, 6].filter(n => n < frames.length)) samples.push({ action, direction, index, frame: frames[index] });
      else samples.push({ action, direction, index: 0, frame: frames[0] });
    }
  }
  const cols = 8, cell = 196, header = 58, rows = Math.ceil(samples.length / cols);
  const canvas = createCanvas(cols * cell, rows * (cell + 26) + header), ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f3eee5'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#423b38'; ctx.font = 'bold 23px sans-serif'; ctx.fillText(`${id} / source artwork contact sheet`, 20, 36);
  for (let i = 0; i < samples.length; i++) {
    const sample = samples[i], x = i % cols * cell, y = header + Math.floor(i / cols) * (cell + 26);
    ctx.fillStyle = (i + Math.floor(i / cols)) % 2 ? '#ddd9d0' : '#e8e5dd'; ctx.fillRect(x, y, cell, cell);
    const ratio = 256 / config.game.logicalSize;
    const image = await loadImage(renderFrame(sample.frame, 256, { x: config.game.pivot.x * ratio, y: config.game.pivot.y * ratio }, scale * ratio));
    ctx.drawImage(image, x, y, cell, cell);
    ctx.fillStyle = '#544b43'; ctx.font = '14px sans-serif'; ctx.fillText(`${sample.action} ${sample.direction} #${sample.index}`, x + 8, y + cell + 18);
  }
  await fs.writeFile(file, canvas.toBuffer('image/png'));
}

async function compileCat(id) {
  if (!config.cats.includes(id) || !/^[a-z][a-z0-9-]*$/.test(id)) throw new Error(`Unknown configured cat: ${id}`);
  const catConfig = config.perCat[id] ?? {};
  const sourceDir = path.resolve(workspace, config.sourceRoot, id);
  const outDir = path.resolve(workspace, config.outputRoot, id, config.version);
  const reviewDir = path.resolve(workspace, config.reviewRoot, id);
  const sources = { ...config.sources, ...catConfig.sources };
  const warnings = [], sourceRecords = [], outputs = [];
  const previousManifest = await fs.readFile(path.join(outDir, 'manifest.json'), 'utf8').then(text => JSON.parse(text), () => null);
  const master = await readSheet(path.join(sourceDir, sources.master.file), sources.master, config.cleanup, sourceRecords, warnings);
  if (!master) {
    if (allowMissing) { console.log(`SKIP ${id}: missing ${sources.master.file}`); return null; }
    throw new Error(`${id}: missing ${path.join(sourceDir, sources.master.file)}`);
  }
  const gameClips = {};
  sources.master.cells.forEach((cell, index) => {
    if (!master[index]) throw new Error(`Missing master cell ${index}`);
    const duration = cell.durationMs ?? config.game.idleDurationMs;
    const count = cell.action === 'Idle' ? config.game.idleFrames : config.game.keyPoseFrames;
    const frames = keyPoseFrames(master[index], cell.action, duration, count, cell.direction);
    addActionEvent(frames, cell.action, cell.event, cell.eventPhase);
    putClip(gameClips, cell.action, cell.direction, frames, meshSourceMethod);
  });
  const masterClips = Object.fromEntries(Object.entries(gameClips).map(([action, clip]) => [action, { ...clip, directions: { ...clip.directions }, sourceMethods: { ...clip.sourceMethods } }]));
  const run = await readSheet(path.join(sourceDir, sources.run.file), sources.run, config.cleanup, sourceRecords, warnings);
  if (run) {
    addSheetClips(gameClips, run, { ...sources.run, clips: config.directions.map((direction, row) => ({ action: 'Run', direction, row, durationMs: sources.run.durationMs, loop: true })) });
    // Same authored gait at a faster cadence; explicitly recorded as a timing variant.
    for (const direction of config.directions) putClip(gameClips, 'Boost', direction, gameClips.Run.directions[direction].map(frame => ({ ...frame, durationMs: frame.durationMs * .8 })), 'timing variant of Run', true);
  } else warnings.push('Run source is missing: no run gait or Boost clip was fabricated');
  for (const extra of sources.extraSheets ?? []) {
    const cells = await readSheet(path.join(sourceDir, extra.file), extra, config.cleanup, sourceRecords, warnings);
    if (cells) {
      for (const correction of catConfig.directionCorrections ?? []) {
        if (correction.file !== extra.file) continue;
        if (id === 'calico') throw new Error('Asymmetric calico markings must never be mirrored');
        const fromColumn = extra.directionColumns.indexOf(correction.mirrorOf), toColumn = extra.directionColumns.indexOf(correction.direction);
        if (fromColumn < 0 || toColumn < 0) throw new Error('Invalid directional correction');
        for (let row = 0; row < extra.rows; row++) {
          if (correction.actions && !correction.actions.includes(extra.actionRows[row].action)) continue;
          const original = cells[row * extra.columns + fromColumn], png = await sharp(original.png).flop().png().toBuffer();
          cells[row * extra.columns + toColumn] = { ...original, png, image: await loadImage(png), torsoCenterX: original.width - original.torsoCenterX, mirroredFrom: correction.mirrorOf };
        }
      }
      addSheetClips(gameClips, cells, extra);
    }
    else warnings.push(`Missing optional source ${extra.file}`);
  }
  for (const [action, sourceAction, duration] of [
    ['Entrance', 'Idle', 1400], ['Selected', 'Victory', 1000], ['LookAround', 'Idle', 2800],
    ['Bump', 'Hit', 650], ['Tired', 'Idle', 4200], ['Emote', 'Victory', 2200],
  ]) for (const direction of config.directions) {
    const pose = action === 'Emote' && direction === 'SE' ? masterClips.Emote.directions.SE[0].pose : gameClips[sourceAction]?.directions[direction]?.[0]?.pose;
    if (!pose) continue;
    putClip(gameClips, action, direction, keyPoseFrames(pose, action, duration, config.game.keyPoseFrames, direction), `${meshSourceMethod}; reuses ${action === 'Emote' && direction === 'SE' ? 'master Emote' : sourceAction} source pose`);
  }
  let scale = referenceScale(master, { ...config.game, ...catConfig.game });
  // One scale per cat, including different source resolutions. Avoid clipped extreme poses.
  const allFrames = Object.values(gameClips).flatMap(c => Object.values(c.directions).flat());
  scale = fitScale(allFrames, config.game.logicalSize, config.game.pivot, scale);
  const heroClips = {};
  const heroSource = await readSheet(path.join(sourceDir, sources.hero.file), sources.hero, config.cleanup, sourceRecords, warnings);
  if (heroSource) addSheetClips(heroClips, heroSource, sources.hero);
  // Front-facing key poses remain usable for settlement; no fake directional duplication.
  for (const action of ['Idle', 'Victory', 'Defeat', 'Emote']) {
    if (heroClips[action]) continue;
    // Selection/results use the larger master artwork, not tiny gameplay action cells.
    const clip = masterClips[action];
    if (clip?.directions.SE) putClip(heroClips, action, 'S', clip.directions.SE, `${clip.sourceMethods.SE}; SE artwork in presentation S slot`, clip.loop);
  }
  const heroIdlePose = heroClips.Idle.directions.S?.[0]?.pose ?? heroClips.Idle.directions.SE?.[0]?.pose;
  for (const [action, pose, duration] of [
    ['Entrance', heroIdlePose, 1400],
    ['Selected', gameClips.Emote?.directions.SE?.[0]?.pose ?? heroIdlePose, 1000],
    ['LookAround', heroIdlePose, 2800],
  ]) {
    if (!heroClips[action]) putClip(heroClips, action, 'S', keyPoseFrames(pose, action, duration, config.game.keyPoseFrames), `${meshSourceMethod}; SE artwork in presentation S slot`, action === 'LookAround');
  }
  if (!heroSource) warnings.push('High-resolution hero source missing; hero uses the same master key pose, scaled for display');
  if (args.includes('--inspect-only')) {
    console.log(`${id}: ${sourceRecords.reduce((n, s) => n + s.extractedCells, 0)} complete subjects in ${sourceRecords.length} source sheets; ${warnings.length} extraction warnings`);
    return { id, total: 0, game1x: 0, hero: 0, sourceRecords, warnings };
  }
  await fs.mkdir(outDir, { recursive: true });
  await fs.mkdir(reviewDir, { recursive: true });
  const game = await packCharacter({ id, clips: gameClips, size: config.game.logicalSize, pivot: config.game.pivot, scale, displayWidth: config.game.displayWidth, stem: 'game-atlas-1x', settings: config.game, outDir, outputs });
  let game2x;
  if (!only1x) game2x = await packCharacter({ id, clips: gameClips, size: config.game.logicalSize * 2, pivot: { x: config.game.pivot.x * 2, y: config.game.pivot.y * 2 }, scale: scale * 2, displayWidth: config.game.displayWidth, stem: 'game-atlas-2x', settings: config.game, outDir, outputs });
  const heroRatio = config.hero.logicalSize / config.game.logicalSize;
  const preferredHeroScale = heroSource ? Math.min(config.hero.logicalSize * .77 / median(heroSource.slice(0, sources.hero.columns).map(p => p.relativeHeight)), config.hero.logicalSize * .90 / Math.max(...heroSource.map(p => p.relativeWidth))) : scale * heroRatio;
  const heroScale = fitScale(Object.values(heroClips).flatMap(c => Object.values(c.directions).flat()), config.hero.logicalSize, config.hero.pivot, preferredHeroScale);
  const hero = await packCharacter({ id, clips: heroClips, size: config.hero.logicalSize, pivot: config.hero.pivot, scale: heroScale, displayWidth: config.hero.displayWidth, stem: 'hero-atlas', settings: config.hero, outDir, outputs });
  const fallbackSpec = heroClips.Idle?.directions.S?.[0] ?? heroClips.Idle?.directions.SE?.[0] ?? gameClips.Idle.directions.SE[0];
  const fallbackPng = renderFrame(fallbackSpec, 1024, { x: 512, y: 920 }, heroScale);
  await writeImage(path.join(outDir, 'fallback.webp'), fallbackPng, 92, outputs);
  const cardCanvas = createCanvas(1024, 1280), cardCtx = cardCanvas.getContext('2d');
  cardCtx.drawImage(await loadImage(fallbackPng), 0, 160);
  await writeImage(path.join(outDir, 'card.webp'), cardCanvas.toBuffer('image/png'), 92, outputs);
  const portraitPose = heroSource?.[0] ?? master[sources.master.cells.findIndex(c => c.action === 'Idle' && c.direction === 'S')];
  const portraitCanvas = createCanvas(512, 512), portraitCtx = portraitCanvas.getContext('2d');
  const crop = catConfig.portraitCrop ?? config.portraitCrop;
  const sx = Math.round(portraitPose.width * crop.left), sy = Math.round(portraitPose.height * crop.top);
  const cropWidth = Math.round(portraitPose.width * (crop.right - crop.left)), cropHeight = Math.round(portraitPose.height * (crop.bottom - crop.top));
  const portraitScale = Math.min(476 / cropWidth, 476 / cropHeight);
  portraitCtx.drawImage(portraitPose.image, sx, sy, cropWidth, cropHeight, (512 - cropWidth * portraitScale) / 2, (512 - cropHeight * portraitScale) / 2, cropWidth * portraitScale, cropHeight * portraitScale);
  await writeImage(path.join(outDir, 'portrait.webp'), portraitCanvas.toBuffer('image/png'), 92, outputs);
  const silhouetteRaw = await sharp(fallbackPng).resize(256, 256).ensureAlpha().raw().toBuffer();
  for (let i = 0; i < silhouetteRaw.length; i += 4) { silhouetteRaw[i] = 86; silhouetteRaw[i + 1] = 76; silhouetteRaw[i + 2] = 82; }
  const silhouettePng = await sharp(silhouetteRaw, { raw: { width: 256, height: 256, channels: 4 } }).png().toBuffer();
  await writeImage(path.join(outDir, 'silhouette.webp'), silhouettePng, 95, outputs);
  const inventory = coverage(gameClips, config.directions);
  const missing = Object.entries(inventory).filter(([, c]) => c.missingDirections.length).map(([action, c]) => `${action}: ${c.missingDirections.join(', ')}`);
  const interpolated = Object.entries(gameClips).filter(([, clip]) => Object.values(clip.sourceMethods).some(method => method.startsWith(meshSourceMethod))).map(([action]) => action);
  if (interpolated.length) warnings.push(`Production method for ${interpolated.join(', ')}: AI-generated directional key poses animated with local 2D mesh skinning; these are not independently hand-drawn animation frames`);
  const firstHeroTextures = new Set(['Idle', 'Entrance'].flatMap(action => Object.values(hero.clips[action]?.directions ?? {}).flatMap(clip => clip.frames.map(frame => hero.textures[frame.texture].src))));
  const heroBytes = outputs.filter(f => firstHeroTextures.has(f.file) || ['portrait.webp', 'fallback.webp'].includes(f.file)).reduce((sum, f) => sum + f.bytes, 0);
  if (heroBytes > 4 * 1048576) warnings.push(`Hero first load ${(heroBytes / 1048576).toFixed(2)} MiB exceeds 4 MiB budget`);
  const manifest = {
    schemaVersion: 1, heroId: id, version: config.version, reviewStatus: catConfig.reviewStatus ?? config.reviewStatus,
    game, hero, ...(game2x ? { qualityVariants: { game2x } } : {}),
    portrait: 'portrait.webp', card: 'card.webp', silhouette: 'silhouette.webp', fallback: 'fallback.webp',
    sourceMethod: 'AI-generated original key poses with local 2D mesh skinning; individual AI-generated Run and hero blink frames',
    directionCorrections: catConfig.directionCorrections ?? [],
    sourceRecords, productionConfigSha256: sha256(configText), animationCoverage: inventory, heroCoverage: Object.fromEntries(Object.entries(heroClips).map(([action, clip]) => [action, { directions: Object.keys(clip.directions), sourceMethod: clip.sourceMethods }])),
    heroPresentation: { displayDirection: 'S', artworkFacing: 'SE', note: 'Presentation slot is a fixed three-quarter portrait, not a gameplay south-facing direction' },
    knownGaps: [...warnings, ...missing.map(gap => `Missing independently authored directions: ${gap}`)],
    provenance: { ...config.provenance, ...catConfig.provenance },
    technical: { colorSpace: 'sRGB', alpha: 'straight', padding: config.game.padding, maxAtlasSize: config.game.maxAtlasSize, game1xFrameSize: config.game.logicalSize, game2xFrameSize: config.game.logicalSize * 2, heroFrameSize: config.hero.logicalSize, packing: 'alpha-trimmed, height-sorted padded shelves; hero pages grouped by action for lazy decoding', normalization: 'one relative scale per cat; lower-torso centroid aligned horizontally; fixed foot pivot; run retains authored vertical offsets against shared row ground; source-sheet horizontal layout drift removed', sourceScale: scale, uniqueGameTextures: game.textures.length },
    files: outputs,
    bytes: { total: outputs.reduce((sum, file) => sum + file.bytes, 0), game1x: outputs.filter(f => f.file.startsWith('game-atlas-1x')).reduce((sum, file) => sum + file.bytes, 0), hero: outputs.filter(f => f.file.startsWith('hero-atlas')).reduce((sum, file) => sum + file.bytes, 0), heroFirstLoad: heroBytes },
  };
  await fs.writeFile(path.join(outDir, 'manifest.json'), `${JSON.stringify(manifest)}\n`);
  const currentFiles = new Set(outputs.map(file => file.file));
  for (const old of previousManifest?.files ?? []) {
    if (currentFiles.has(old.file) || !/^(?:game-atlas-(?:1x|2x)|hero-atlas)(?:-[a-z0-9]+)*\.webp$/.test(old.file)) continue;
    const resolved = path.resolve(outDir, old.file);
    if (path.dirname(resolved) !== outDir) throw new Error('Refusing to remove an output outside its character directory');
    await fs.rm(resolved, { force: true });
  }
  await contactSheet(path.join(reviewDir, 'contact-sheet.png'), id, gameClips, scale);
  console.log(`${id}: ${game.textures.length} game 1x page(s), ${game2x?.textures.length ?? 0} 2x page(s), ${(manifest.bytes.game1x / 1048576).toFixed(2)} MiB game, ${missing.length} actions need direction work`);
  return { id, manifest: path.relative(workspace, path.join(outDir, 'manifest.json')).replaceAll('\\', '/'), ...manifest.bytes, missingDirections: missing, warnings };
}

if (config.schemaVersion !== 1) throw new Error('Unsupported production configuration');
if (args.includes('--self-test')) {
  // Numeric alpha-mask fixture only; this never creates or exports character artwork.
  const width = 64, mask = Buffer.alloc(width * width * 4);
  for (let y = 16; y < 48; y++) for (let x = 16; x < 48; x++) mask[(y * width + x) * 4 + 3] = 255;
  mask[(2 * width + 2) * 4 + 3] = 255;
  mask[(32 * width + 15) * 4 + 3] = 6;
  const cleaned = cleanAlpha(mask, width, width, config.cleanup);
  assert.equal(cleaned.data[(2 * width + 2) * 4 + 3], 0, 'isolated alpha noise must be removed');
  assert.equal(cleaned.data[(32 * width + 15) * 4 + 3], 6, 'soft antialias edge must survive');
  assert.equal(cleaned.data[(32 * width + 32) * 4 + 3], 255, 'subject interior must survive');
  assert.throws(() => cleanAlpha(Buffer.alloc(width * width * 4, 255), width, width, config.cleanup), /transparent/, 'opaque input must be rejected');
  assert.throws(() => cleanAlpha(Buffer.alloc(width * width * 4), width, width, config.cleanup), /Empty/, 'blank cell must be rejected');
  const pose = { relativeWidth: .8, relativeHeight: .8, bbox: { left: 5, top: 5 }, cellWidth: 64, cellHeight: 64 };
  const frames = keyPoseFrames(pose, 'Idle', 4200, 6);
  const fitted = fitScale(frames, 256, config.game.pivot, 1000);
  assert.ok(fitted * .8 * 1.009 < config.game.pivot.y, 'largest interpolated pose must remain within the logical canvas');
  assert.equal(frames.reduce((sum, frame) => sum + frame.durationMs, 0), 4200, 'clip timing must retain the requested duration');
  const testClips = {};
  putClip(testClips, 'Collect', 'SE', frames, 'key-pose interpolation');
  assert.deepEqual(coverage(testClips, config.directions).Collect.directions, ['SE'], 'missing action directions must not be invented');
  assert.equal(coverage(testClips, config.directions).Run.directions.length, 0, 'missing run sheet must remain missing');
  console.log('PASS: alpha-noise removal, soft-edge preservation, opaque/blank rejection, anchored bounds, loop duration, honest direction coverage');
  process.exit(0);
}
const results = [];
for (const id of selected) {
  const result = await compileCat(id);
  if (result) results.push(result);
}
console.log(JSON.stringify({ compiled: results.length, gameFirstLoadMiB: results.reduce((sum, result) => sum + result.game1x, 0) / 1048576, results }, null, 2));
