/**
 * 将 data/maps/gen_*.json 批量导入数据库。
 *
 * 用法（在 apps/server 目录）：
 *   npx tsx scripts/import-generated-maps.ts
 *   npx tsx scripts/import-generated-maps.ts --dir ../../data/maps --replace
 *
 * --replace：先按名称删除已存在的同名生成图再导入（仅匹配名称包含「·小/·中/·大」的图时请谨慎）
 */
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { UpsertMapRequest } from '@catcatcat/shared';
import { initDb } from '../src/db.js';
import { createMap, listMaps } from '../src/maps/repo.js';
import { getPool } from '../src/db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

type GeneratedMapFile = UpsertMapRequest & {
  meta?: Record<string, unknown>;
};

function parseArgs(argv: string[]) {
  let dir = path.resolve(__dirname, '../../../data/maps');
  let replace = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--dir' && argv[i + 1]) {
      dir = path.resolve(argv[++i]);
    } else if (argv[i] === '--replace') {
      replace = true;
    }
  }
  return { dir, replace };
}

async function deleteByName(name: string): Promise<void> {
  await getPool().query('DELETE FROM maps WHERE name = ?', [name]);
}

async function main() {
  const { dir, replace } = parseArgs(process.argv.slice(2));
  await initDb();

  const files = (await readdir(dir))
    .filter((f) => f.startsWith('gen_') && f.endsWith('.json'))
    .sort();

  if (files.length === 0) {
    console.error(`未找到 gen_*.json：${dir}`);
    process.exit(1);
  }

  const existing = await listMaps();
  const byName = new Map(existing.map((m) => [m.name, m.id]));

  let created = 0;
  let skipped = 0;
  let replaced = 0;

  for (const file of files) {
    const raw = JSON.parse(await readFile(path.join(dir, file), 'utf8')) as GeneratedMapFile;
    const { meta: _meta, ...body } = raw;
    const req: UpsertMapRequest = {
      name: body.name,
      width: body.width,
      height: body.height,
      maxPlayers: body.maxPlayers,
      config: body.config,
      elements: body.elements,
    };

    if (byName.has(req.name)) {
      if (!replace) {
        console.log(`跳过已存在: ${req.name} (${file})`);
        skipped++;
        continue;
      }
      await deleteByName(req.name);
      replaced++;
    }

    const map = await createMap(req);
    console.log(`已导入: ${map.id}  ${map.name}  ${map.width}×${map.height}  ${map.maxPlayers}人`);
    created++;
  }

  console.log(`\n完成: 新建 ${created}, 替换 ${replaced}, 跳过 ${skipped}`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
