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
export const recharge = ['https://www.hvoyai.com/recharge/', '去禾维 AI 比较第三方代充价格'];
const relatedLink = ([url, title]) => (url.startsWith('https://') ? out(url, title) : link(url, title));
export const links = (items) => `<div class="links">${items.map(relatedLink).join('')}</div>`;
export const section = (title, html, more) =>
  `<section><div class="bar"><h2>${e(title)}</h2>${more ? relatedLink(more) : ''}</div>${html}</section>`;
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
  ['/', '订阅最低价'],
  ['/price-index/', '国家价格指数'],
  ['/regions/', '地区查价'],
  ['/compare/', '套餐对比'],
  ['/cheapest/', '低价排行'],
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
const enNav = [
  ['/en/', 'Home'],
  ['/en/chatgpt/', 'ChatGPT Plans'],
  ['/en/claude/', 'Claude Plans'],
  ['/en/regions/', 'Prices by country'],
  ['/en/compare/chatgpt-plus-vs-claude-pro/', 'Plus vs Pro'],
];

// Add reciprocal links only after both static pages have been registered.
export function localizePages() {
  for (const [url, entry] of pages) {
    const english = url.startsWith('/en/');
    const zh = english ? url.slice(3) : url;
    const en = '/en' + zh;
    const paired = pages.has(en);
    if (english) assert(pages.has(zh), `Missing Chinese counterpart for ${url}`);
    const languages = [['zh-CN', zh], ...(paired ? [['en', en]] : []), ['x-default', paired ? en : zh]];
    const alt = languages
      .map(([lang, route]) => `<link rel="alternate" hreflang="${lang}" href="${origin + route}">`)
      .join('');
    const dest = english ? zh : en;
    const relative = (path.posix.relative(url, dest) || '.') + '/';
    const switcher = paired
      ? `<a class="language" lang="${english ? 'zh-CN' : 'en'}" href="${relative}">${english ? '中文' : 'English'}</a>`
      : '';
    entry.html = entry.html.replace('<!--alternates-->', alt).replace('<!--language-->', switcher);
  }
}
export function page(url, tab, title, desc, body, date, parents = [], name = title) {
  assert(/^\/(?:[a-z0-9-]+\/)*$/.test(url) && !pages.has(url), `网址错误或重复：${url}`);
  const canonical = origin + url;
  const en = url.startsWith('/en/');
  const lang = en ? 'en' : 'zh-CN';
  const tool = ['/regions/', '/cheapest/', '/compare/'].includes(url);
  const atlas =
    tool ||
    url === '/' ||
    tab === '/price-index/' ||
    url.startsWith('/usd/') ||
    /^\/country\/[a-z]{2}\/$/.test(url);
  const menu = en ? enNav : nav;
  if (!en && tab === '/subscriptions/' && url !== tab) parents = [[tab, '人民币标价'], ...parents];
  if (!en && (tab === '/chatgpt/' || tab === '/claude/')) {
    parents = [[tab, brands[tab.split('/')[1]]], ...parents];
    tab = '/subscriptions/';
  }
  const home = menu[0][0];
  const trail =
    url === home
      ? []
      : [
          menu[0],
          ...(url === tab ? [] : menu.filter(([href]) => href === tab && href !== home)),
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
      inLanguage: lang,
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
    ? `<div aria-label="${en ? 'Breadcrumb' : '面包屑'}" class="crumbs">${trail.map(([href, t]) => (href === url ? e(t) : link(href, t))).join(' / ')}</div>`
    : '';
  const heading = url === '/' ? '' : `<div class="heading"><h1>${e(title)}</h1><p>${e(desc)}</p></div>`;
  const html = `<!doctype html>
<html lang="${lang}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(title)} | AIPlanMap</title>
<meta name="description" content="${e(desc)}">
<link rel="canonical" href="${canonical}">
<!--alternates-->
<meta property="og:title" content="${e(title)}"><meta property="og:description" content="${e(desc)}"><meta property="og:type" content="website"><meta property="og:url" content="${canonical}"><meta property="og:image" content="${origin}/og-image.svg">
<link rel="icon" href="/favicon.svg"><link rel="stylesheet" href="/assets/site.css">${atlas ? '<link rel="stylesheet" href="/assets/atlas.css"><script defer src="/assets/atlas.js"></script>' : ''}
<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replaceAll('<', '\\u003c')}</script>
${url === '/' ? toutiao : ''}
${stats}
${body.includes('data-pick=') ? '<script defer src="/assets/catalog.js"></script>' : ''}<script defer src="/assets/site.js"></script>${tool && url !== '/regions/' ? '<script defer src="/assets/market-prices.js"></script><script defer src="/assets/markets.js"></script>' : ''}
</head><body>
<a class="skip" href="#main">${en ? 'Skip to content' : '跳到正文'}</a>
<header><div class="wrap top"><a class="brand" href="${home}"><img src="/favicon.svg" alt="" width="34" height="34">AIPlanMap</a>
<nav aria-label="${en ? 'Main navigation' : '主导航'}">${menu.map(([href, text]) => `<a href="${href}"${tab === href ? ' aria-current="' + (url === tab ? 'page' : 'true') + '"' : ''}>${text}</a>`).join('')}</nav>
${en ? '' : link('/method/', '数据说明', 'method')}<!--language--></div></header>
<main id="main" class="wrap${tool ? ' lookup' : ''}">${crumbs}${heading}${body}</main>
<footer class="wrap"><div><strong>AIPlanMap</strong><small>${en ? `Data: ${date} · USD estimates. Check local taxes and eligibility at checkout.` : `数据日期 ${date} · ${atlas ? '美元' : '人民币'}参考价，支付金额与购买资格以厂商为准。`}</small></div>${links(
    en
      ? enNav.slice(1, 4)
      : [
          ['/method/', '价格口径'],
          ['/compare/', '套餐对比'],
          ['/subscriptions/', '人民币标价'],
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
