import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { origin, nav, e, money } from './layout.mjs';

export function verify(data, pages, output, root) {
  const old = fs
    .readFileSync(new URL('existing-urls.txt', import.meta.url), 'utf8')
    .trim()
    .split('\n');
  for (const url of [...old, ...nav.map((x) => x[0])]) assert(pages.has(url), url);
  const titles = new Set(),
    descriptions = new Set(),
    edges = new Map();
  for (const [url, { html, title, desc, date }] of pages) {
    assert(!titles.has(title) && !descriptions.has(desc), `重复标题或简介 ${url}`);
    titles.add(title);
    descriptions.add(desc);
    assert(/^\d{4}-\d\d-\d\d$/.test(date), url);
    assert.equal(html.match(/<h1>/g)?.length, 1, url);
    assert(html.includes(`<link rel="canonical" href="${origin + url}">`), url);
    assert(html.includes('baidu-tongji') && html.includes('id="main"'), url);
    if (url === '/') {
      const head = html.split('</head>')[0];
      for (const tag of ['msvalidate.01', 'bytedance-verification-code']) {
        assert(head.includes(`<meta name="${tag}" content="`), `首页缺少验证标签：${tag}`);
      }
    }
    assert(
      !/undefined|NaN|\[object Object\]|coding-plans\.json|本地预览|此为本地快照|noindex/.test(html),
      url,
    );
    assert.equal(
      JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1])['@graph'][0].url,
      origin + url,
    );
    const english = url.startsWith('/en/');
    const counterpart = english ? url.slice(3) : '/en' + url;
    assert(html.includes(`<html lang="${english ? 'en' : 'zh-CN'}">`), url);
    if (english || pages.has(counterpart)) {
      assert(pages.has(counterpart), url);
      const zh = english ? counterpart : url;
      for (const [lang, path] of [
        ['zh-CN', zh],
        ['en', '/en' + zh],
        ['x-default', '/en' + zh],
      ]) {
        assert(
          html.includes(`hreflang="${lang}" href="${origin + path}"`),
          `missing ${lang} alternate: ${url}`,
        );
      }
      const switcher = html.match(/class="language" lang="[^"]+" href="([^"]+)"/);
      assert(switcher && new URL(switcher[1], origin + url).pathname === counterpart, url);
    }
    if (english)
      assert(!/[一-龥]/.test(html.split('<main')[1].split('</main>')[0]), `untranslated copy: ${url}`);
    const targets = new Set();
    for (const [, attr, href] of html.matchAll(/\b(href|src)="([^"]+)"/g)) {
      const u = new URL(href.replaceAll('&amp;', '&'), origin + url);
      assert.equal(u.protocol, 'https:', url);
      if (u.origin !== origin) continue;
      if (u.pathname.endsWith('/')) {
        const page = pages.get(u.pathname);
        assert(page, `${url} → ${href}`);
        if (u.hash) assert(page.html.includes(`id="${u.hash.slice(1)}"`), `${url}: ${href}`);
        if (attr === 'href' && !href.startsWith('https:')) targets.add(u.pathname);
      } else
        assert(
          output.has(u.pathname.slice(1)) || fs.existsSync(path.join(root, u.pathname)),
          `${url}: ${href}`,
        );
    }
    edges.set(url, targets);
  }
  const depth = new Map([['/', 0]]);
  for (const [url, n] of depth)
    for (const target of edges.get(url)) if (!depth.has(target)) depth.set(target, n + 1);
  for (const [url] of pages) assert(depth.get(url) <= 3, `首页不可达或深度超过 3：${url}`);
  for (const p of data.coding) {
    const html = pages.get(p.path).html;
    for (const text of [money(p.fee), p.date, ...p.quotas, p.status, ...p.models])
      assert(html.includes(e(text)), `${p.id}: ${text}`);
    if (p.intro != null) assert(html.includes(`首月价</dt><dd>${money(p.intro)}`), p.id);
    if (p.estimated && p.fee > 0) assert(html.includes(`¥${(p.fee / p.limit).toFixed(4)}（估算）`), p.id);
  }
  for (const p of data.offers) {
    const html = pages.get(p.path).html;
    assert.equal((html.match(/<tr data-price=/g) || []).length, p.quotes.length);
    const seen = new Set();
    for (const q of p.quotes) {
      const key = q.code + q.channel;
      assert(
        !seen.has(key) && q.price > 0 && html.includes(e(q.local)) && html.includes(money(q.price)),
        p.id + key,
      );
      seen.add(key);
    }
  }
  assert.equal((output.get('sitemap.xml').match(/<loc>/g) || []).length, pages.size);
}
