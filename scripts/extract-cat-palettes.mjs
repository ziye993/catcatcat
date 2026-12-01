import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
const root = path.resolve(import.meta.dirname, '..');
const sharp = createRequire(path.join(root, '.tmp/art-tools/package.json'))('sharp');
for (const id of ['orange', 'black', 'siamese', 'white', 'gray', 'calico']) {
  const dir = path.join(root, 'artifacts/source-art/cats', id);
  const source = await fs.readFile(path.join(dir, 'master.png'));
  const { data, info } = await sharp(source).resize(256, 256).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const bins = new Map();
  for (let i = 0; i < info.width * info.height; i++) {
    if (data[i * 4 + 3] < 245) continue;
    const rgb = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]];
    const key = rgb.map(v => v >> 5).join(',');
    const entry = bins.get(key) ?? { count: 0, sum: [0, 0, 0] };
    entry.count++; rgb.forEach((v, c) => entry.sum[c] += v); bins.set(key, entry);
  }
  const colors = [...bins.values()].sort((a, b) => b.count - a.count).slice(0, 10).map(entry => ({
    hex: '#' + entry.sum.map(v => Math.round(v / entry.count).toString(16).padStart(2, '0')).join(''),
    sampleCount: entry.count,
  }));
  await fs.writeFile(path.join(dir, 'palette.json'), JSON.stringify({ heroId: id, colorSpace: 'sRGB', source: 'master.png', sourceSha256: createHash('sha256').update(source).digest('hex'), method: 'Dominant opaque source colors, quantized RGB bins; reference palette only, no runtime recoloring', colors }, null, 2) + '\n');
}
console.log('Wrote six source-derived sRGB reference palettes.');
