#!/usr/bin/env node
/**
 * CI 静态检查（零第三方依赖，本地与 GitHub Actions 通用）。
 *
 * 用法：node scripts/ci-check.mjs [scripts|data|publish|all]   （默认 all）
 *   1) scripts — 提取 index.html 两段内联 <script>，分别 node --check；
 *   2) data    — 严格解析页尾 GROUPS：5 组 23 条、id 唯一、图标存在且非空、SEC_IDS 由 GROUPS 派生、
 *                chips 锚点与分组一一对应；
 *   3) publish — 运行 scripts/build-publish.mjs，核对 dist/ 发布集合与源文件字节一致，随后清理 dist/。
 *
 * 注意：data 检查按当前站点规模断言「5 组 23 条」；增删站点时请同步更新下方期望值与 README 首行。
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXPECTED_GROUPS = 5;
const EXPECTED_ITEMS = 23;
const PUBLISH_ENTRIES = ['LICENSE', 'icon', 'index.html', 'robots.txt', 'sitemap.xml'];

let failed = 0;
function ok(cond, msg) {
    if (!cond) failed++;
    console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`);
}

/** 严格解析 index.html 中的 GROUPS 数组字面量（不 eval，结构不符即报错） */
export function parseGroups(html) {
    const lines = html.split(/\r?\n/);
    const start = lines.findIndex(l => /^\s*const GROUPS = \[\s*$/.test(l));
    const errors = [];
    const groups = [];
    if (start < 0) return { groups, errors: ['未找到 `const GROUPS = [`'] };
    let end = -1;
    for (let i = start + 1; i < lines.length; i++) {
        if (/^\s*\];\s*$/.test(lines[i])) { end = i; break; }
    }
    if (end < 0) return { groups, errors: ['未找到 GROUPS 结束行 `];`'] };

    let cur = null;
    let itemsOpen = false;
    for (let i = start + 1; i < end; i++) {
        const s = lines[i].trim();
        if (s === '' || s.startsWith('//')) continue;
        const lineNo = i + 1;
        let m;
        if (s === '{') {
            if (cur) { errors.push(`L${lineNo}: 分组未闭合又出现 '{'`); break; }
            cur = { id: null, title: null, two: false, items: [] };
        } else if ((m = s.match(/^id: '([^']+)', title: '([^']+)'(, two: true)?,$/))) {
            if (!cur) { errors.push(`L${lineNo}: 分组字段出现在 '{' 之前`); break; }
            cur.id = m[1];
            cur.title = m[2];
            cur.two = Boolean(m[3]);
        } else if (s === 'items: [') {
            if (!cur || !cur.id) { errors.push(`L${lineNo}: items 出现在分组头之前`); break; }
            itemsOpen = true;
        } else if ((m = s.match(/^\{ name: '([^']+)', href: '([^']+)', icon: '([^']+)' \},?$/))) {
            if (!cur || !itemsOpen) { errors.push(`L${lineNo}: 站点条目出现在 items 之外`); break; }
            cur.items.push({ name: m[1], href: m[2], icon: m[3] });
        } else if (s === ']') {
            itemsOpen = false;
        } else if (s === '},' || s === '}') {
            if (!cur || itemsOpen || !cur.id || cur.items.length === 0) { errors.push(`L${lineNo}: 分组结构不完整`); break; }
            groups.push(cur);
            cur = null;
        } else {
            errors.push(`L${lineNo}: 无法识别的行: ${s.slice(0, 80)}`);
            break;
        }
    }
    if (cur) errors.push('存在未闭合的分组');
    return { groups, errors };
}

function checkScripts(html) {
    const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
    ok(scripts.length === 2, `内联 <script> 数量 = ${scripts.length}（期望 2）`);
    const tmp = mkdtempSync(path.join(os.tmpdir(), 'anav-ci-'));
    try {
        scripts.forEach((src, i) => {
            const file = path.join(tmp, `inline-script-${i + 1}.js`);
            writeFileSync(file, src);
            const r = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
            const errLine = r.stderr ? r.stderr.trim().split(/\r?\n/)[0] : '';
            ok(r.status === 0, `node --check inline-script-${i + 1}.js（${src.length} 字符）status=${r.status}${errLine ? ' ' + errLine : ''}`);
        });
    } finally {
        rmSync(tmp, { recursive: true, force: true });
    }
}

function checkData(html) {
    const mainScript = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).find(s => s.includes('const GROUPS')) || '';
    const { groups, errors } = parseGroups(html);
    ok(errors.length === 0, `GROUPS 严格解析（错误 ${errors.length} 条）${errors.length ? '：' + errors[0] : ''}`);
    ok(groups.length === EXPECTED_GROUPS, `分组数 = ${groups.length}（期望 ${EXPECTED_GROUPS}）`);

    const items = groups.flatMap(g => g.items);
    ok(items.length === EXPECTED_ITEMS, `站点数 = ${items.length}（期望 ${EXPECTED_ITEMS}）`);

    const ids = groups.map(g => g.id);
    ok(ids.every(Boolean) && new Set(ids).size === ids.length, `分组 id 唯一（${ids.join(', ')}）`);

    const badHref = items.filter(it => !/^https:\/\//.test(it.href));
    ok(badHref.length === 0, `href 均为 https:// 外链（异常 ${badHref.length}）${badHref.length ? '：' + badHref.map(i => i.name).join(', ') : ''}`);

    const badIconPath = items.filter(it => !it.icon.startsWith('icon/') || it.icon.includes('..') || it.icon.includes('\\'));
    ok(badIconPath.length === 0, `icon 路径均位于 icon/ 下（异常 ${badIconPath.length}）`);

    const missingIcons = items.filter(it => {
        const p = path.join(root, it.icon);
        return !existsSync(p) || !statSync(p).isFile() || statSync(p).size === 0;
    });
    ok(missingIcons.length === 0, `图标文件存在且非空（${items.length - missingIcons.length}/${items.length}）${missingIcons.length ? '，缺失/为空：' + missingIcons.map(i => i.icon).join(', ') : ''}`);

    ok(/const SEC_IDS = GROUPS\.map\(group => group\.id\);/.test(mainScript), 'SEC_IDS 由 GROUPS 派生（const SEC_IDS = GROUPS.map(group => group.id)）');
    ok(/const SEC_IDS = GROUPS\.map\(group => group\.id\);[\s\S]*?location\.hash = '#sec-' \+ SEC_IDS\[/.test(mainScript), '键盘 1–5 跳组使用派生后的 SEC_IDS');

    const chipsBlock = html.match(/<nav class="chips"[^>]*>([\s\S]*?)<\/nav>/);
    const chipHrefs = chipsBlock ? [...chipsBlock[1].matchAll(/href="#(sec-[^"]+)"/g)].map(m => m[1]) : [];
    const expectedTargets = ids.map(id => 'sec-' + id);
    ok(chipHrefs.length > 0 && chipHrefs.every(t => ids.includes(t.replace(/^sec-/, ''))), `chips href="#sec-*" 均能对应 GROUPS id（${chipHrefs.join(', ')}）`);
    ok(JSON.stringify(chipHrefs) === JSON.stringify(expectedTargets), `chips 顺序与 GROUPS 一致（期望 ${expectedTargets.join(', ')}）`);
}

function checkPublish() {
    const dist = path.join(root, 'dist');
    const r = spawnSync(process.execPath, ['scripts/build-publish.mjs'], { cwd: root, encoding: 'utf8' });
    ok(r.status === 0, `node scripts/build-publish.mjs 退出码 = ${r.status}${r.status !== 0 ? ' stderr=' + (r.stderr || '').trim().split(/\r?\n/)[0] : ''}`);
    try {
        const entries = existsSync(dist) ? readdirSync(dist).sort() : [];
        ok(JSON.stringify(entries) === JSON.stringify(PUBLISH_ENTRIES), `dist/ 顶层条目 = [${entries.join(', ')}]（期望 [${PUBLISH_ENTRIES.join(', ')}]）`);

        const same = f => existsSync(path.join(dist, f)) && readFileSync(path.join(root, f)).equals(readFileSync(path.join(dist, f)));
        const fileChecks = ['index.html', 'robots.txt', 'sitemap.xml', 'LICENSE'].filter(same);
        ok(fileChecks.length === 4, `dist/ 中 ${fileChecks.join('、')} 与源文件字节一致（${fileChecks.length}/4）`);

        const srcIcons = readdirSync(path.join(root, 'icon')).sort();
        const distIcons = existsSync(path.join(dist, 'icon')) ? readdirSync(path.join(dist, 'icon')).sort() : [];
        ok(srcIcons.length > 0 && JSON.stringify(srcIcons) === JSON.stringify(distIcons), `dist/icon/ 与 icon/ 文件清单一致（${distIcons.length}/${srcIcons.length}）`);
    } finally {
        rmSync(dist, { recursive: true, force: true });
    }
    ok(!existsSync(dist), 'dist/ 已清理');
}

const modes = ['scripts', 'data', 'publish'];
const mode = process.argv[2] || 'all';
if (mode !== 'all' && !modes.includes(mode)) {
    console.error(`未知参数: ${mode}（可用: all|${modes.join('|')}）`);
    process.exit(2);
}

const html = readFileSync(path.join(root, 'index.html'), 'utf8');
const run = m => {
    if (m === 'scripts') checkScripts(html);
    if (m === 'data') checkData(html);
    if (m === 'publish') checkPublish();
};

const isMain = process.argv[1] && path.resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();
if (isMain) {
    console.log(`== ci-check (${mode}) ==`);
    (mode === 'all' ? modes : [mode]).forEach(run);
    console.log(failed === 0 ? `CI_CHECK_OK (${mode})` : `CI_CHECK_FAIL (${mode}) failures=${failed}`);
    process.exitCode = failed === 0 ? 0 : 1;
}
