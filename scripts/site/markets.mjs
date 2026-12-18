import assert from 'node:assert/strict';
import { e, link, links, options, page, section } from './layout.mjs';
import { countryPath } from './global.mjs';

const areas = {
  亚洲: 'AE BH HK ID IL IN JP KR KW KZ MY OM PH PK QA SA SG TH TR TW VN',
  欧洲: 'AT BE BG CH CY CZ DE DK EE ES FI FR GB GR HR HU IE IS IT LT LU LV MT NL NO PL PT RO RS SE SI SK UA',
  北美洲: 'CA GP MF MQ MX US',
  南美洲: 'AR BO BR CL CO GF PE',
  非洲: 'EG KE NG RE TZ YT ZA',
  大洋洲: 'AU NZ',
};
const byName = (a, b) => a.zh.localeCompare(b.zh, 'zh');
const zone = new Map(
  Object.entries(areas).flatMap(([name, codes]) => codes.split(' ').map((code) => [code, name])),
);
export const flag = (code) =>
  `<span aria-hidden="true">${String.fromCodePoint(...[...code].map((c) => c.charCodeAt(0) + 127397))}</span>`;
export const planKey = (p) => p.id.split('/').slice(0, 2).join('-');
export const planUrl = (p) => `/usd/${p.id.split('/').slice(0, 2).join('/')}/`;
export function fullName(p) {
  if (
    p.name.startsWith(p.product) ||
    p.name.startsWith('Google AI ') ||
    p.name.startsWith('Microsoft 365 ') ||
    p.name.startsWith('Grok ')
  )
    return p.name;
  if (p.brand === 'github-copilot' && p.name.startsWith('Copilot ')) return `GitHub ${p.name}`;
  return `${p.product} ${p.name}`;
}
const shortcuts = ['US', 'JP', 'HK', 'PH', 'TR', 'EG', 'IN', 'SG'];

function directory(markets, plans, day) {
  const groups = Map.groupBy(markets, (r) => zone.get(r.code) || '其他地区');
  const card = (r) => {
    const count = plans.filter((p) => p.best.has(r.code)).length;
    return `<a id="${r.code}" class="place" href="${countryPath(r.code)}" data-place="${e([r.code, r.zh, r.en].join(' '))}">
      ${flag(r.code)}<span>${e(r.zh)} <span class="code">${r.code}</span><small>${count} 个套餐${r.index == null ? '' : ` · 指数 ${r.index.toFixed(3)}`}</small></span><span aria-hidden="true">→</span></a>`;
  };
  const sections = [...Object.keys(areas), '其他地区']
    .filter((name) => groups.has(name))
    .map((name) => {
      const members = groups.get(name);
      return `<section data-zone="${name}"><h2>${name} <span class="zone-count">${members.length}</span></h2><div class="places">${members.map(card).join('')}</div></section>`;
    });
  const quick = shortcuts.map((code) => markets.find((r) => r.code === code)).filter(Boolean);
  page(
    '/regions/',
    '/regions/',
    '按地区查订阅价格',
    `覆盖 ${markets.length} 个国家和地区。选择地区，查看当地可订阅的套餐、购买渠道和美元价格。`,
    `<div class="lookup-bar js"><input type="search" data-region-search aria-label="查找国家或地区" placeholder="搜索地区，如日本、Japan、JP"><div class="zone-nav">${[
      '全部',
      ...Object.keys(areas),
      '其他地区',
    ]
      .filter((name) => name === '全部' || groups.has(name))
      .map((name, i) => `<button data-zone-filter="${i ? name : ''}" aria-pressed="${!i}">${name}</button>`)
      .join('')}</div><span role="status" id="place-count"></span></div>
    <div class="shortcuts"><strong>常查地区</strong>${quick.map((r) => link(countryPath(r.code), r.zh)).join('')}</div>
    <div class="directory">${sections.join('')}</div><p class="empty" id="place-empty" hidden>没有匹配的地区。请清空搜索或切换到全部地区。</p>
    <p class="note">价格指数以美国为 1.000。未标注指数的地区仍可查价。${link('/price-index/', '查看国家价格指数 →')}</p>`,
    day,
  );
}

export function marketPages(plans, markets, day) {
  const regions = [...markets].sort(byName);
  directory(regions, plans, day);
  // Keep the existing ?plans= links from the RMB reference pages. Prices are always USD here.
  const entries = plans.map((p) => ({
    id: planKey(p),
    brand: p.brand,
    name: p.name,
    product: p.product,
    period: p.period,
    title: fullName(p),
    path: planUrl(p),
    quotes: [...p.best.values()]
      .sort((a, b) => a.usd - b.usd || a.code.localeCompare(b.code))
      .map((q) => [q.code, q.usd, q.channel, q.currency, q.amount]),
  }));
  assert.equal(new Set(entries.map((p) => p.id)).size, entries.length, '套餐分享 ID 冲突');
  const names = regions.map((r) => [r.code, r.zh]);
  const products = options([...new Map(entries.map((p) => [p.brand, p.product]))]);
  const picker = (i) =>
    `<div class="picker"><label>${i ? `产品 ${i}` : '产品'}<select name="product">${i === 3 ? '<option value="">添加第三个产品</option>' : ''}${products}</select></label><label>${i ? `套餐 ${i}` : '订阅套餐'}<select name="item"></select></label></div>`;
  const fallback = `<noscript><p>启用 JavaScript 可切换套餐，或直接查看各地区报价：</p>${links(plans.filter((p) => ['chatgpt-plus-monthly', 'claude-pro-monthly', 'gemini-ai-pro'].includes(planKey(p))).map((p) => [planUrl(p), fullName(p)]))}</noscript>`;
  const note = `<p class="note">美元按各地区最低有效渠道计算。年付折算月均价，周付按周显示，原币金额为当地标价。${link('/method/', '价格口径 →')}</p>`;
  page(
    '/compare/',
    '/compare/',
    'AI 订阅套餐对比',
    '选择两到三个套餐，比较各自的全球最低价，或切换到同一地区查价。',
    `<form id="compare" class="js"><div class="lookup-bar"><label>比较地区<select name="country">${options([['', '各自全球最低价'], ...names])}</select></label>
    <div class="tool-actions"><button type="reset">重置</button><button type="button" class="primary" data-copy>复制对比链接</button></div></div>
    <div class="pickers">${[1, 2, 3].map(picker).join('')}</div></form>
    ${fallback}<div id="comparison" aria-live="polite"></div>${note}` +
      section(
        '套餐选择指南',
        links([
          ['/compare/chatgpt-go-vs-plus/', 'ChatGPT Go 与 Plus'],
          ['/compare/chatgpt-plus-vs-pro/', 'ChatGPT Plus 与 Pro'],
          ['/compare/claude-pro-vs-max/', 'Claude Pro 与 Max'],
          ['/compare/chatgpt-plus-vs-claude-pro/', 'ChatGPT Plus 与 Claude Pro'],
          ['/compare/chatgpt-plus-vs-gemini-pro/', 'ChatGPT Plus 与 Google AI Pro'],
          ['/compare/chatgpt-free-vs-plus/', 'ChatGPT 免费版与 Plus'],
          ['/compare/claude-free-vs-pro/', 'Claude 免费版与 Pro'],
        ]),
      ),
    day,
  );
  page(
    '/cheapest/',
    '/cheapest/',
    '订阅低价地区排行',
    '选一个套餐，看哪些地区更便宜。每个地区只保留最低价渠道，按美元价格从低到高排列。',
    `<form id="ranking" class="js lookup-bar">${picker(0)}<div class="tool-actions"><button type="reset">重置</button><button type="button" class="primary" data-copy>复制排行链接</button></div></form>
    ${fallback}<div id="ranking-result" aria-live="polite"></div><button type="button" id="more-ranks" hidden></button>${note}`,
    day,
  );
  // This smaller, sorted projection loads only on the two interactive tools.
  return (
    'window.marketPrices=' +
    JSON.stringify({ plans: entries, regions: Object.fromEntries(names) }).replaceAll('<', '\\u003c') +
    ';\n'
  );
}
