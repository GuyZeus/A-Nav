#!/usr/bin/env node
/**
 * 生成仅含线上发布内容的 dist/ 目录。
 *
 * 发布集合：index.html、icon/、robots.txt、sitemap.xml、LICENSE。
 * 开发产物（_backup/、_shots/、README.md、scripts/、.git/ 等）一律不进入 dist/。
 *
 * 用法：node scripts/build-publish.mjs
 * 然后将托管平台的发布目录/输出目录指向 dist/（一次性控制台设置）。
 */
import { cp, mkdir, readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const PUBLISH_ENTRIES = ['index.html', 'icon', 'robots.txt', 'sitemap.xml', 'LICENSE'];

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });

for (const entry of PUBLISH_ENTRIES) {
    await cp(path.join(root, entry), path.join(dist, entry), { recursive: true });
}

const entries = (await readdir(dist)).sort();
console.log(`dist/ 生成完成：${entries.join(', ')}`);
