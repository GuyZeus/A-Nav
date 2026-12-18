#!/usr/bin/env node
/**
 * 链接检查（零第三方依赖）：
 * - 站内（严格，失败则退出码 1）：index.html 里的 #锚点目标存在（静态 id + GROUPS 渲染生成的 sec-<id> / h-<id>）、
 *   本地相对资源文件存在、GROUPS 图标文件存在且非空；
 * - 外链（非阻断，仅输出报告）：带 10s 超时探测 GROUPS 站点与搜索入口等外部 URL，
 *   结果只写入日志、不计入退出码（四六级/装个机等有 WAF、Google 在部分网络不可达，均属噪声）。
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseGroups } from './ci-check.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(path.join(root, 'index.html'), 'utf8');
let failures = 0;
const ok = (cond, msg) => {
    if (!cond) failures++;
    console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`);
};

console.log('== 站内链接（严格） ==');
const { groups } = parseGroups(html);
const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
for (const g of groups) {
    ids.add('sec-' + g.id);
    ids.add('h-' + g.id);
}

const anchors = [...html.matchAll(/href="#([^"]*)"/g)].map(m => m[1]);
const brokenAnchors = anchors.filter(a => a === '' || !ids.has(a));
ok(anchors.length > 0 && brokenAnchors.length === 0, `页内锚点 ${anchors.length} 个全部可解析（#${[...new Set(anchors)].join(', #')}）${brokenAnchors.length ? '，失效：' + brokenAnchors.join(', ') : ''}`);

const relAssets = [...html.matchAll(/\b(?:src|href)="([^"]+)"/g)].map(m => m[1])
    .filter(u => !/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(u));
const missingAssets = relAssets.filter(u => !existsSync(path.join(root, u.split(/[?#]/)[0])));
ok(missingAssets.length === 0, `本地相对资源 ${relAssets.length} 个全部存在（${relAssets.join(', ') || '无'}）${missingAssets.length ? '，缺失：' + missingAssets.join(', ') : ''}`);

const items = groups.flatMap(g => g.items);
const badIcons = items.filter(it => {
    const p = path.join(root, it.icon);
    return !existsSync(p) || !statSync(p).isFile() || statSync(p).size === 0;
});
ok(items.length > 0 && badIcons.length === 0, `站点图标存在且非空（${items.length - badIcons.length}/${items.length}）`);

// ---- 外链：只报告，不影响退出码 ----
console.log('\n== 外链可达性（非阻断，仅报告） ==');
const urls = [];
const addUrl = u => { if (u && !urls.includes(u)) urls.push(u); };
for (const it of items) addUrl(it.href);
for (const m of html.matchAll(/\baction="(https?:\/\/[^"]+)"/g)) addUrl(m[1]);
for (const m of html.matchAll(/action: '(https?:\/\/[^']+)'/g)) addUrl(m[1]);
for (const m of html.matchAll(/<meta property="og:url" content="([^"]+)"/g)) addUrl(m[1]);
for (const m of html.matchAll(/<link rel="canonical" href="([^"]+)"/g)) addUrl(m[1]);
try {
    const sitemap = readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
    for (const m of sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)) addUrl(m[1]);
} catch (e) {
    console.log(`WARN  读取 sitemap.xml 失败：${e.message}`);
}

let reachable = 0, warn = 0, errored = 0;
try {
    const probe = async url => {
        try {
            const res = await fetch(url, {
                method: 'GET',
                redirect: 'follow',
                signal: AbortSignal.timeout(10000),
                headers: {
                    'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36 A-Nav-LinkCheck/1.0',
                    'accept': 'text/html,application/xhtml+xml,*/*;q=0.8',
                    'accept-language': 'zh-CN,zh;q=0.9'
                }
            });
            try { await res.body?.cancel(); } catch { /* ignore */ }
            return { url, status: res.status };
        } catch (e) {
            return { url, status: 0, error: e?.name === 'TimeoutError' ? 'timeout' : (e?.cause?.code || e?.message || String(e)) };
        }
    };
    const results = new Array(urls.length);
    let next = 0;
    await Promise.all(Array.from({ length: 6 }, async () => {
        while (next < urls.length) {
            const i = next++;
            results[i] = await probe(urls[i]);
        }
    }));
    for (const r of results) {
        if (r.status >= 200 && r.status < 400) {
            reachable++;
            console.log(`[${r.status}] ${r.url}`);
        } else if (r.status) {
            warn++;
            console.log(`[${r.status}] ${r.url}`);
        } else {
            errored++;
            console.log(`[ERR ${r.error}] ${r.url}`);
        }
    }
} catch (e) {
    console.log(`WARN  外链探测阶段异常（不影响结果）：${e?.message || e}`);
}
console.log(`外链报告（非阻断）：可达 ${reachable} / 非 2xx-3xx ${warn} / 请求失败 ${errored}，共 ${urls.length} 个`);

console.log(failures === 0 ? 'LINK_CHECK_OK' : `LINK_CHECK_FAIL failures=${failures}`);
process.exitCode = failures === 0 ? 0 : 1;
