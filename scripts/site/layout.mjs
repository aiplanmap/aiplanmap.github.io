import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

export const origin = 'https://aiplanmap.github.io';
export const e = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
export const money = (n) =>
  Number.isFinite(n)
    ? '¥' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : '未公开';
export const link = (href, text, cls = '') =>
  `<a href="${e(href)}"${cls ? ` class="${cls}"` : ''}>${e(text)}</a>`;
export const out = (url, text) =>
  `<a href="${e(url)}" target="_blank" rel="noopener noreferrer">${e(text)} ↗</a>`;
export const links = (items) =>
  `<div class="links">${items.map(([url, title]) => link(url, title)).join('')}</div>`;
export const section = (title, html, more) =>
  `<section><div class="bar"><h2>${e(title)}</h2>${more ? link(...more) : ''}</div>${html}</section>`;
export const table = (headers, rows, cls = '') =>
  `<div class="sheet ${cls}"><table><thead><tr>${headers.map((t) => `<th scope="col">${e(t)}</th>`).join('')}</tr></thead><tbody>${rows.join('\n')}</tbody></table></div>`;
export const options = (items) =>
  items.map(([key, title]) => `<option value="${e(key)}">${e(title)}</option>`).join('');
export const select = (key, title, items) =>
  `<label>${e(title)}<select data-filter="${key}">${options([['', '全部'], ...items])}</select></label>`;
export const sort = `<label>排序<select data-sort><option value="">默认顺序</option><option value="asc">价格从低到高</option><option value="desc">价格从高到低</option></select></label>`;
export const filterTable = (html, filters = '') =>
  `<div data-filterable><div class="filters js">${filters}${sort}<button data-reset>重置</button><span role="status"></span></div>${html}<p class="empty" hidden>暂无匹配结果，请调整筛选条件。</p></div>`;
export const brands = { chatgpt: 'ChatGPT', gemini: 'Gemini', claude: 'Claude' };
const marks = { chatgpt: 'openai', gemini: 'gemini-color', claude: 'claude-color' };
export const mark = (k) => `<img alt="" src="/assets/${marks[k]}.svg" width="28" height="28">`;
export const planLink = (p) => `<div class="product">${mark(p.brand)}${link(p.path, p.name, 'name')}</div>`;
export const pick = (p) =>
  `<button type="button" class="add js" data-pick="${p.id}" aria-label="对比 ${e(p.title)}" aria-pressed="false">＋ 对比</button>`;
export const nav = [
  ['/', '首页'],
  ['/subscriptions/', '全球订阅'],
  ['/regions/', '地区查价'],
  ['/plan/', '编程套餐'],
  ['/compare/', '套餐对比'],
  ['/cheapest/', '低价排行'],
  ['/calculator/', '计算器'],
];
const verification = fs
  .readFileSync(new URL('verification.html', import.meta.url), 'utf8')
  .trim()
  .split('\n');
const stats = verification
  .slice(1)
  .join('\n')
  .replace('(function() {', `(function() {\n  if(location.hostname!=='aiplanmap.github.io') return;`);
const toutiao = verification[0].replace(
  '(function(){',
  `(function(){if(location.hostname!=='aiplanmap.github.io')return;`,
);
export const pages = new Map();
export function page(url, tab, title, desc, body, date, parents = [], name = title) {
  assert(/^\/(?:[a-z0-9-]+\/)*$/.test(url) && !pages.has(url), `网址错误或重复：${url}`);
  const canonical = origin + url;
  const trail =
    url === '/'
      ? []
      : [
          nav[0],
          ...(url === tab ? [] : nav.filter(([href]) => href === tab && href !== '/')),
          ...parents,
          [url, name],
        ];
  const graph = [
    {
      '@type': 'WebPage',
      name: title,
      url: canonical,
      description: desc,
      dateModified: date,
      inLanguage: 'zh-CN',
      isPartOf: { '@type': 'WebSite', name: 'AIPlanMap', url: origin + '/' },
    },
  ];
  if (trail.length)
    graph.push({
      '@type': 'BreadcrumbList',
      itemListElement: trail.map(([href, label], i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: label,
        item: origin + href,
      })),
    });
  const crumbs = trail.length
    ? `<div aria-label="面包屑" class="crumbs">${trail.map(([href, t]) => (href === url ? e(t) : link(href, t))).join(' / ')}</div>`
    : '';
  const heading = url === '/' ? '' : `<div class="heading"><h1>${e(title)}</h1><p>${e(desc)}</p></div>`;
  const html = `<!doctype html>
<html lang="zh-CN"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(title)} | AIPlanMap</title>
<meta name="description" content="${e(desc)}">
<link rel="canonical" href="${canonical}">
<link rel="alternate" hreflang="zh-CN" href="${canonical}"><link rel="alternate" hreflang="x-default" href="${canonical}">
<meta property="og:title" content="${e(title)}"><meta property="og:description" content="${e(desc)}"><meta property="og:type" content="website"><meta property="og:url" content="${canonical}"><meta property="og:image" content="${origin}/og-image.svg">
<link rel="icon" href="/favicon.svg"><link rel="stylesheet" href="/assets/site.css">
<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replaceAll('<', '\\u003c')}</script>
${url === '/' ? toutiao : ''}
${stats}
<script defer src="/assets/catalog.js"></script><script defer src="/assets/site.js"></script>
</head><body>
<a class="skip" href="#main">跳到正文</a>
<header><div class="wrap top"><a class="brand" href="/"><img src="/favicon.svg" alt="" width="34" height="34">AIPlanMap</a>
<nav aria-label="主导航">${nav.map(([href, text]) => `<a href="${href}"${tab === href ? ' aria-current="' + (url === tab ? 'page' : 'true') + '"' : ''}>${text}</a>`).join('')}</nav>
${link('/method/', '数据说明', 'method')}</div></header>
<main id="main" class="wrap">${crumbs}${heading}${body}</main>
<footer class="wrap"><div><strong>AIPlanMap</strong><small>数据日期 ${date} · 人民币参考价，支付金额与购买资格以厂商为准。</small></div>${links(
    [
      ['/method/', '价格口径'],
      ['/compare/', '套餐对比'],
      ['/calculator/', '成本计算器'],
    ],
  )}</footer>
<div class="tray" hidden><div class="wrap" id="selection"></div></div><div id="message" role="status" hidden></div>
</body></html>\n`;
  // Relative URLs also allow a checkout to be read locally. On file: the client appends index.html.
  const relative = html.replace(/(href|src)="\/(?!\/)([^"]*)"/g, (_, attr, dest) => {
    const [target, tail] = dest.split(/(?=[?#])/s, 2);
    const file = target || '';
    let rel = path.posix.relative(url, '/' + file) || '.';
    if (!file || file.endsWith('/')) rel += '/';
    return `${attr}="${rel}${tail || ''}"`;
  });
  pages.set(url, { html: relative, title, date, desc });
}
