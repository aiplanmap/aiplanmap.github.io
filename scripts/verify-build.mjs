#!/usr/bin/env node
/**
 * Independent build verifier for 订阅价图 / AI Plan Price Atlas.
 *
 * Recomputes every price from reference/*.json and checks the generated dist/
 * against each item of SEO-GEO-STANDARD.md (SEO 1–7, GEO 1–7), the FUNNEL rule
 * and the country-page rules (CTRY 1–5, ADDENDUM-COUNTRY.md). Every standard
 * item is an automated check: any violation fails the build (exit 1) and is
 * reported under its item id. Run after generate-site.mjs.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { codingErrors, expectedPlanPaths, CODING_DATE, RELAY_DATE } from './coding-checks.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const SITE_ORIGIN = 'https://aiplanatlas.github.io';
const MIN_PLANS = 8;

/* ------------------------------------------------------------------ */
/* standard checklist                                                  */
/* ------------------------------------------------------------------ */

const STANDARD = [
  ['SEO-1', 'Static pre-rendered HTML, no runtime fetching'],
  ['SEO-2', 'Unique title/description, canonical, one H1, heading hierarchy, slugs'],
  ['SEO-3', 'JSON-LD on every page, typed per page (ItemList/FAQPage/Breadcrumb/Dataset)'],
  ['SEO-4', 'sitemap.xml every page + lastmod = data date; robots.txt allow + sitemap'],
  ['SEO-5', 'Internal linking: every page within 2 clicks, descriptive anchors'],
  ['SEO-6', 'Freshness: visible data date + JSON-LD dateModified'],
  ['SEO-7', 'Performance: no heavy JS, mobile-readable tables'],
  ['GEO-1', 'llms.txt at site root'],
  ['GEO-2', 'Answer-first summary block with concrete numbers on every page'],
  ['GEO-3', 'Quotable facts: numbers with units/dates, sources named'],
  ['GEO-4', 'Tables with explicit headers and a caption naming the table'],
  ['GEO-5', 'FAQ in question form, concise answers, FAQPage markup'],
  ['GEO-6', 'robots.txt explicitly allows AI crawlers'],
  ['GEO-7', 'Consistency: same fact reads identically everywhere'],
  ['FUNNEL', 'Outbound funnel: every page links hvoyai content; product pages link their model leaderboard'],
  ['CTRY-1', 'Country page set = query evidence; product×country only where the combo rule passes; moved URLs are noindex stubs'],
  ['CTRY-2', 'Country prices: every plan row (local, CNY, US, index, rank) and the 低价区 table match a recomputation'],
  ['CTRY-3', 'Country titles in query form (country + GPT/ChatGPT + 价格), not the hub "全球/对比" form'],
  ['CTRY-4', 'Country links: ≤1 click from home/product/cheapest; link back to plan pages and hvoyai /official-plans/'],
  ['CTRY-5', 'Country FAQ states "官方订阅价，不是 API 中转价" and links site 3 (relaylens)'],
  ['PLAN-1', 'Coding pages: one seller page and one calculator per consumer seller, plus the index'],
  ['PLAN-2', 'Coding cards: price, status, quota, per-million line and verification date match a recomputation'],
  ['PLAN-3', 'Coding honesty: estimated quotas carry 估算, first-month prices carry 首月, null prices say 未公开'],
  ['PLAN-4', 'Coding links: hvoyai /coding-plans/<seller>/, planversus, and the index reachable from home'],
  ['PLAN-5', 'Coding calculators state fixed assumptions and never price a first month as recurring'],
];

const failures = [];
const notes = [];
const stdFail = new Map(STANDARD.map(([id]) => [id, []]));
const fail = (id, msg) => {
  const line = `[${id}] ${msg}`;
  failures.push(line);
  stdFail.get(id).push(msg);
};
const ok = (msg) => notes.push(msg);

const read = (p) => fs.readFileSync(p, 'utf8');
const exists = (p) => fs.existsSync(p);
const unescape = (s) =>
  String(s)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
const stripTags = (s) => String(s).replace(/<[^>]+>/g, ' ');
const norm = (s) => unescape(stripTags(s)).replace(/\s+/g, ' ').replace(/\s+([。，、；：？！])/g, '$1').trim();
const money = (n) => `¥${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/* ------------------------------------------------------------------ */
/* load + recompute source data                                        */
/* ------------------------------------------------------------------ */

const products = ['chatgpt', 'claude', 'gemini'];
const source = {};
for (const p of products) {
  const file = path.join(ROOT, 'reference', `official-plans-${p}.json`);
  if (!exists(file)) {
    fail('SEO-1', `missing source snapshot ${file}`);
    continue;
  }
  source[p] = JSON.parse(read(file));
  if (source[p].ok !== true) fail('SEO-1', `source ${p} is not ok:true`);
}
if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}

const countries = new Map();
for (const p of products) {
  for (const r of source[p].regions) countries.set(r.countryCode, r.countryName.zh || r.countryName.en);
}

const plans = [];
for (const p of products) {
  for (const pl of source[p].plans) {
    const slug = pl.planKey === 'web-v1-ai-ultra-100' ? 'ai-ultra-100' : pl.planKey.replace(/-monthly$/, '');
    const rows = new Map();
    for (const item of source[p].items) {
      if (item.planKey !== pl.planKey || item.status !== 'available') continue;
      const cny = Number.isFinite(item.finalMonthlyCny) ? item.finalMonthlyCny : item.priceAmountCny;
      if (!Number.isFinite(cny)) continue;
      const cur = rows.get(item.countryCode);
      if (!cur || cny < cur.cny) rows.set(item.countryCode, { code: item.countryCode, cny, item });
    }
    const sorted = [...rows.values()].sort((a, b) => a.cny - b.cny || a.code.localeCompare(b.code));
    const us = rows.get('US');
    plans.push({
      product: p,
      planKey: pl.planKey,
      name: pl.planName.zh,
      nameEn: pl.planName.en,
      slug,
      path: `/${p}/${slug}/`,
      rows: sorted,
      usCny: us?.cny ?? null,
      low: sorted[0],
      high: sorted.at(-1),
    });
  }
}

const updated = products.map((p) => source[p].updatedAt).sort().at(-1).slice(0, 10);
const fxDates = products
  .map((p) => source[p].items.find((i) => i.fxDate)?.fxDate)
  .filter(Boolean)
  .sort();
const codingDate = CODING_DATE(path.join(ROOT, 'reference'));
const relayDate = RELAY_DATE(path.join(ROOT, 'reference'));
const pageDate = (kind) => (kind === 'coding' ? codingDate : updated);
const fxDate = fxDates.at(-1) ?? updated;

const indexStats = new Map();
for (const plan of plans) {
  if (!plan.usCny) continue;
  for (const row of plan.rows) {
    if (!indexStats.has(row.code)) indexStats.set(row.code, []);
    indexStats.get(row.code).push(row.cny / plan.usCny);
  }
}
const indexed = [...indexStats.entries()]
  .filter(([, ratios]) => ratios.length >= MIN_PLANS)
  .map(([code, ratios]) => ({ code, index: (ratios.reduce((a, b) => a + b, 0) / ratios.length) * 100, count: ratios.length }))
  .sort((a, b) => a.index - b.index || a.code.localeCompare(b.code));

/* every money value the generator is allowed to print */
const moneyWhitelist = new Set();
const addMoney = (n) => {
  if (Number.isFinite(n)) moneyWhitelist.add(money(n));
};
for (const plan of plans) {
  const values = [plan.usCny, plan.low.cny, plan.high.cny, ...plan.rows.map((r) => r.cny)].filter(Number.isFinite);
  for (const v of values) addMoney(v);
  for (const a of values) {
    for (const b of values) {
      addMoney(Math.abs(a - b));
      addMoney(Math.abs(a - b) * 12);
    }
  }
}

/* raw channel quotes for one country × product (product × country pages) */
function channelQuotes(code, product) {
  return source[product].items
    .filter((i) => i.countryCode === code && i.status === 'available')
    .map((i) => ({ planKey: i.planKey, channel: i.channelSlug, cny: Number.isFinite(i.finalMonthlyCny) ? i.finalMonthlyCny : i.priceAmountCny }))
    .filter((q) => Number.isFinite(q.cny));
}
function channelMoney(combo) {
  return new Set(combo ? channelQuotes(combo.code, combo.product).map((q) => money(q.cny)) : []);
}

/* ------------------------------------------------------------------ */
/* discover pages                                                      */
/* ------------------------------------------------------------------ */

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.name === 'index.html') out.push(full);
  }
  return out;
}

if (!exists(DIST)) {
  console.error('dist/ does not exist');
  process.exit(1);
}
const toPagePath = (f) => {
  const rel = path.relative(DIST, f).split(path.sep).join('/');
  return rel === 'index.html' ? '/' : `/${rel.replace(/\/index\.html$/, '/')}`;
};
const allIndexFiles = walk(DIST);
const isStub = (f) => /<meta http-equiv="refresh"/.test(read(f));
const stubFiles = allIndexFiles.filter(isStub);
const files = allIndexFiles.filter((f) => !isStub(f));
const stubHtml = new Map(stubFiles.map((f) => [toPagePath(f), read(f)]));
const pagePaths = files.map((f) => {
  const rel = path.relative(DIST, f).split(path.sep).join('/');
  return rel === 'index.html' ? '/' : `/${rel.replace(/\/index\.html$/, '/')}`;
});
const pageSet = new Set(pagePaths);

const expected = ['/', '/cheapest/', '/method/'];
for (const p of products) expected.push(`/${p}/`);
for (const p of plans) expected.push(p.path);

/* country pages: the evidence file decides; the combo rule is recomputed here */
const EVIDENCE = JSON.parse(read(path.join(ROOT, 'scripts', 'country-evidence.json')));
const COUNTRY_CODES = Object.keys(EVIDENCE.countries);
const countryPagePath = (code) => `/country/${EVIDENCE.countries[code].slug}/`;
const COMBOS = Object.entries(EVIDENCE.combos)
  .filter(([k, e]) => COUNTRY_CODES.includes(k.split(':')[0]) && e.impressions >= EVIDENCE.comboRule.minImpressions && e.planLevelImpressions >= EVIDENCE.comboRule.minPlanLevelImpressions)
  .map(([k]) => ({ key: k, code: k.split(':')[0], product: k.split(':')[1], path: `${countryPagePath(k.split(':')[0])}${k.split(':')[1]}/` }));
const EXPECTED_REDIRECTS = [
  ['/region/ph/', '/country/ph/'],
  ['/region/tr/', '/country/tr/'],
  ['/region/jp/', '/country/jp/'],
];
const countryPaths = COUNTRY_CODES.map(countryPagePath);
const comboPaths = COMBOS.map((c) => c.path);
const comboByPath = new Map(COMBOS.map((c) => [c.path, c]));
for (const code of COUNTRY_CODES) expected.push(countryPagePath(code));
for (const c of COMBOS) expected.push(c.path);
for (const p of expectedPlanPaths(path.join(ROOT, 'reference'))) expected.push(p);

for (const p of expected) if (!pageSet.has(p)) fail('SEO-4', `missing page ${p}`);
for (const p of pagePaths) if (!expected.includes(p)) fail('SEO-4', `unexpected page ${p}`);
ok(`pages: ${pagePaths.length} (expected ${expected.length})`);

/* ------------------------------------------------------------------ */
/* per-page checks                                                     */
/* ------------------------------------------------------------------ */

const titles = new Map();
const descriptions = new Map();
const htmlByPath = new Map();
const headingsByPath = new Map();

const pageKind = (p) => {
  if (p === '/') return 'home';
  if (p === '/cheapest/') return 'cheapest';
  if (p === '/method/') return 'method';
  if (comboPaths.includes(p)) return 'country-product';
  if (countryPaths.includes(p)) return 'country';
  if (p.startsWith('/plan/')) return 'coding';
  if (plans.some((x) => x.path === p)) return 'plan';
  return 'product';
};

const requiredTypes = {
  home: ['WebSite', 'WebPage', 'ItemList', 'FAQPage'],
  product: ['CollectionPage', 'BreadcrumbList', 'ItemList', 'FAQPage'],
  plan: ['WebPage', 'BreadcrumbList', 'ItemList', 'Dataset', 'FAQPage'],
  country: ['WebPage', 'BreadcrumbList', 'ItemList', 'Dataset', 'FAQPage'],
  'country-product': ['WebPage', 'BreadcrumbList', 'ItemList', 'Dataset', 'FAQPage'],
  cheapest: ['CollectionPage', 'BreadcrumbList', 'ItemList', 'FAQPage'],
  method: ['WebPage', 'BreadcrumbList', 'Dataset'],
  coding: ['WebPage', 'BreadcrumbList'],
};

for (const file of files) {
  const rel = path.relative(DIST, file).split(path.sep).join('/');
  const pagePath = rel === 'index.html' ? '/' : `/${rel.replace(/\/index\.html$/, '/')}`;
  const html = read(file);
  htmlByPath.set(pagePath, html);
  const kind = pageKind(pagePath);

  /* SEO-2 titles, descriptions, canonical, H1 */
  const title = unescape((html.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '');
  if (!title) fail('SEO-2', `${pagePath}: missing <title>`);
  if (titles.has(title)) fail('SEO-2', `${pagePath}: duplicate title with ${titles.get(title)}`);
  titles.set(title, pagePath);
  if (title.length > 90) fail('SEO-2', `${pagePath}: title ${title.length} chars > 90`);

  const description = unescape((html.match(/<meta name="description" content="([^"]*)">/) || [])[1] || '');
  if (!description) fail('SEO-2', `${pagePath}: missing meta description`);
  if (description.length < 60 || description.length > 260) fail('SEO-2', `${pagePath}: description length ${description.length}`);
  if (descriptions.has(description)) fail('SEO-2', `${pagePath}: duplicate description with ${descriptions.get(description)}`);
  descriptions.set(description, pagePath);

  const canonical = (html.match(/<link rel="canonical" href="([^"]+)">/) || [])[1];
  if (canonical !== SITE_ORIGIN + pagePath) fail('SEO-2', `${pagePath}: canonical ${canonical} != ${SITE_ORIGIN + pagePath}`);

  if (!/<html lang="zh-CN">/.test(html)) fail('SEO-2', `${pagePath}: html lang is not zh-CN`);

  const headingSeq = [...html.matchAll(/<h([1-6])[\s>]/g)].map((m) => Number(m[1]));
  headingsByPath.set(pagePath, headingSeq);
  const h1s = headingSeq.filter((n) => n === 1).length;
  if (h1s !== 1) fail('SEO-2', `${pagePath}: ${h1s} <h1> tags`);
  if (headingSeq[0] !== 1) fail('SEO-2', `${pagePath}: first heading is h${headingSeq[0]}, not h1`);
  let prev = 1;
  for (const level of headingSeq.slice(1)) {
    if (level > prev + 1) fail('SEO-2', `${pagePath}: heading hierarchy jumps h${prev} -> h${level}`);
    prev = level;
  }

  const slug = pagePath === '/' ? '/' : pagePath.slice(1, -1);
  for (const segment of slug === '/' ? [] : slug.split('/')) {
    if (!/^[a-z0-9-]{1,40}$/.test(segment)) fail('SEO-2', `${pagePath}: non-descriptive slug segment "${segment}"`);
  }

  /* SEO-1 static output, no runtime work */
  if (!/<main id="main">/.test(html)) fail('SEO-1', `${pagePath}: missing prerendered main content`);
  if (/<script(?![^>]*(?:type="application\/ld\+json"|data-analytics="baidu-tongji"))/.test(html)) fail('SEO-1', `${pagePath}: non-JSON-LD script tag (runtime code)`);
  if (/\bfetch\s*\(/.test(html)) fail('SEO-1', `${pagePath}: fetch( found`);
  if (/<link[^>]+rel="stylesheet"[^>]+href="https?:/.test(html)) fail('SEO-1', `${pagePath}: external stylesheet`);
  if (/<img[^>]+src="https?:/.test(html)) fail('SEO-1', `${pagePath}: external image`);
  if (/<noscript[\s\S]*?(price|价格)/i.test(html)) fail('SEO-1', `${pagePath}: content appears to depend on JS`);

  /* SEO-3 structured data, typed per page */
  const nodes = [];
  const ldBlocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  if (!ldBlocks.length) fail('SEO-3', `${pagePath}: no JSON-LD`);
  for (const [, json] of ldBlocks) {
    try {
      const parsed = JSON.parse(json);
      if (Array.isArray(parsed)) nodes.push(...parsed);
      else nodes.push(parsed);
    } catch (error) {
      fail('SEO-3', `${pagePath}: invalid JSON-LD (${error.message})`);
    }
  }
  const types = new Set(nodes.map((n) => n['@type']));
  for (const t of requiredTypes[kind]) {
    if (!types.has(t)) fail('SEO-3', `${pagePath}: missing ${t} (${kind} page)`);
  }
  if (types.has('FAQPage') && !/<details><summary>/.test(html)) fail('SEO-3', `${pagePath}: FAQPage without visible FAQ`);
  if (!types.has('FAQPage') && /<details><summary>/.test(html)) fail('SEO-3', `${pagePath}: visible FAQ without FAQPage`);
  for (const node of nodes) {
    if (['WebPage', 'CollectionPage', 'Dataset', 'WebSite'].includes(node['@type']) && node.dateModified !== pageDate(kind)) {
      fail('SEO-3', `${pagePath}: ${node['@type']} dateModified is ${node.dateModified}, expected ${pageDate(kind)}`);
    }
    if (node['@type'] === 'ItemList' && node.numberOfItems !== node.itemListElement?.length) {
      fail('SEO-3', `${pagePath}: ItemList numberOfItems ${node.numberOfItems} != ${node.itemListElement?.length} entries`);
    }
  }

  /* GEO-5 FAQ markup parity */
  const summaries = [...html.matchAll(/<details><summary>([\s\S]*?)<\/summary><div class="a"><p>([\s\S]*?)<\/p><\/div><\/details>/g)];
  const faqNode = nodes.find((n) => n['@type'] === 'FAQPage');
  if (faqNode) {
    if (!Array.isArray(faqNode.mainEntity) || faqNode.mainEntity.length !== summaries.length) {
      fail('GEO-5', `${pagePath}: FAQPage has ${faqNode.mainEntity?.length} questions, visible FAQ has ${summaries.length}`);
    }
    for (const [i, [, q, a]] of summaries.entries()) {
      const entity = faqNode.mainEntity?.[i];
      if (!entity) continue;
      if (!/[？?]$/.test(norm(q))) fail('GEO-5', `${pagePath}: FAQ ${i + 1} question is not in question form: ${norm(q)}`);
      if (norm(entity.name) !== norm(q)) fail('GEO-5', `${pagePath}: FAQ ${i + 1} JSON-LD question differs from page`);
      if (norm(entity.acceptedAnswer?.text) !== norm(a)) fail('GEO-5', `${pagePath}: FAQ ${i + 1} JSON-LD answer differs from page`);
    }
  }

  /* GEO-2 answer-first block */
  const answer = html.match(/<div class="answer-first">([\s\S]*?)<\/div>/);
  const answerText = answer ? norm(answer[1]) : '';
  if (!answer) fail('GEO-2', `${pagePath}: no .answer-first summary block`);
  else {
    if (!/[¥￥$€₱][0-9]/.test(answerText) && !/[0-9]+ 个/.test(answerText)) fail('GEO-2', `${pagePath}: summary has no concrete number`);
    if (!new RegExp(pageDate(kind).replace(/-/g, '\\-')).test(answerText)) fail('GEO-2', `${pagePath}: summary does not state the data date`);
    if (!/[0-9]/.test(answerText)) fail('GEO-2', `${pagePath}: summary has no digit`);
  }

  /* GEO-3 quotable facts, sources named */
  const text = norm(html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, ''));
  if (!/hvoyai/.test(text)) fail('GEO-3', `${pagePath}: data source hvoyai not named`);
  if (!new RegExp(pageDate(kind).replace(/-/g, '\\-')).test(text)) fail('GEO-3', `${pagePath}: data date not stated`);
  if (!/[¥￥][0-9]|[0-9]+ 个/.test(text)) fail('GEO-3', `${pagePath}: no quotable number with unit`);

  /* GEO-4 tables: explicit headers + caption */
  for (const tableHtml of html.matchAll(/<table class="data">([\s\S]*?)<\/table>/g)) {
    const block = tableHtml[0];
    const caption = (block.match(/<caption[^>]*>([\s\S]*?)<\/caption>/) || [])[1];
    if (!caption || norm(caption).length < 6) fail('GEO-4', `${pagePath}: data table without a descriptive caption`);
    const head = block.match(/<thead>([\s\S]*?)<\/thead>/);
    if (!head) fail('GEO-4', `${pagePath}: data table without <thead>`);
    const ths = [...(head?.[1] || '').matchAll(/<th scope="col">([\s\S]*?)<\/th>/g)];
    if (!ths.length) fail('GEO-4', `${pagePath}: data table headers are not <th scope="col">`);
    for (const bodyRow of block.matchAll(/<tr>((?:<td[\s\S]*?<\/td>)+)<\/tr>/g)) {
      const cells = [...bodyRow[1].matchAll(/<td data-label="([^"]*)"/g)];
      if (cells.length !== ths.length) fail('GEO-4', `${pagePath}: table row has ${cells.length} labelled cells for ${ths.length} headers`);
    }
  }

  /* SEO-6 freshness: visible date + dateModified */
  if (!text.includes(pageDate(kind))) fail('SEO-6', `${pagePath}: visible data date ${pageDate(kind)} missing`);
  if (!nodes.some((n) => n.dateModified === pageDate(kind))) fail('SEO-6', `${pagePath}: no JSON-LD dateModified ${pageDate(kind)}`);
  if (!/价格验证|数据核验|更新|汇率日期/.test(text)) fail('SEO-6', `${pagePath}: no visible "updated" label`);

  /* GEO-7 consistency of money and date strings */
  const pageMoney = kind === 'country-product' ? channelMoney(COMBOS.find((c) => c.path === pagePath)) : new Set();
  if (kind !== 'coding') {
    for (const [, amount] of html.matchAll(/¥([0-9][0-9,]*\.[0-9]{2})/g)) {
      const value = `¥${amount}`;
      if (!moneyWhitelist.has(value) && !pageMoney.has(value)) fail('GEO-7', `${pagePath}: price ${value} does not match any recomputed value`);
    }
  }
  for (const [, iso] of html.matchAll(/dateModified":"(20[0-9]{2}-[0-9]{2}-[0-9]{2})"/g)) {
    const allowed = kind === 'coding' ? [codingDate] : [updated];
    if (!allowed.includes(iso)) fail('GEO-7', `${pagePath}: dateModified ${iso} is not the page data date`);
  }
  for (const [iso] of html.matchAll(/measurement window|测量窗口[^<]{0,40}(20[0-9]{2}-[0-9]{2}-[0-9]{2})/g)) {
    /* relay measurement window dates are data, checked against the relay snapshot below */
  }
  const allowedCountries = new Set([
    new Set(plans.flatMap((p) => p.rows.map((r) => r.code))).size,
    indexed.length,
    ...plans.map((p) => p.rows.length),
    ...plans.map((p) => (p.usCny ? p.rows.filter((r) => r.cny < p.usCny - 0.005).length : 0)),
    ...COUNTRY_CODES.map((c) => plans.filter((p) => p.rows.some((r) => r.code === c)).length),
  ]);
  for (const [, n] of text.matchAll(/([0-9]+) 个地区(?!-)/g)) {
    if (!allowedCountries.has(Number(n))) fail('GEO-7', `${pagePath}: "${n} 个地区" is not a recomputed country count`);
  }
  const allowedPlanCounts = new Set([0, plans.length, MIN_PLANS, ...products.map((p) => plans.filter((x) => x.product === p).length)]);
  for (let i = 1; i <= plans.length; i += 1) allowedPlanCounts.add(i);
  for (const [, n] of text.matchAll(/([0-9]+) 个套餐/g)) {
    if (!allowedPlanCounts.has(Number(n))) fail('GEO-7', `${pagePath}: "${n} 个套餐" is not a recomputed plan count`);
  }

  /* placeholders and unsafe leftovers */
  if (/\{([a-zA-Z0-9_]+)\}/.test(html)) {
    const left = html.match(/\{[a-zA-Z0-9_]+\}/g).slice(0, 3);
    fail('SEO-1', `${pagePath}: unresolved placeholders ${left.join(',')}`);
  }
  for (const bad of ['undefined', 'NaN', '低 低', '高 高']) {
    if (html.includes(bad)) fail('SEO-1', `${pagePath}: contains "${bad}"`);
  }
  if (/http:\/\//.test(html)) fail('SEO-1', `${pagePath}: insecure http:// link`);
}

ok(`titles unique: ${titles.size}; descriptions unique: ${descriptions.size}`);

/* ------------------------------------------------------------------ */
/* SEO-5 internal linking: depth <= 2, descriptive anchors             */
/* ------------------------------------------------------------------ */

const graph = new Map();
const bareAnchors = /^(点击这里|点击|这里|更多|阅读更多|详见|here|click here|click|more|read more|link)$/i;
for (const [pagePath, html] of htmlByPath) {
  const targets = new Set();
  for (const [, href, label] of html.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)) {
    const labelText = norm(label);
    if (!labelText) fail('SEO-5', `${pagePath}: anchor with no text -> ${href}`);
    else if (bareAnchors.test(labelText)) fail('SEO-5', `${pagePath}: non-descriptive anchor "${labelText}"`);
    if (!href.startsWith('/') || href.startsWith('//')) continue;
    let target = href.split(/[#?]/)[0];
    if (!target.startsWith('/')) continue;
    if (target !== '/' && !target.endsWith('/')) {
      target = target.endsWith('.html') ? target : `${target}/`;
    }
    targets.add(target);
  }
  graph.set(pagePath, targets);
}

const depth = new Map([['/', 0]]);
const queue = ['/'];
while (queue.length) {
  const current = queue.shift();
  for (const next of graph.get(current) ?? []) {
    if (!pageSet.has(next) || depth.has(next)) continue;
    depth.set(next, depth.get(current) + 1);
    queue.push(next);
  }
}
for (const p of pageSet) {
  if (!depth.has(p)) fail('SEO-5', `${p}: unreachable from home`);
  else if (depth.get(p) > 2) fail('SEO-5', `${p}: ${depth.get(p)} clicks from home (max 2)`);
}
ok(`link depth: max ${Math.max(...depth.values())} clicks from home`);

/* internal hrefs resolve on disk (SEO-5) */
for (const [pagePath, html] of htmlByPath) {
  for (const [, href] of html.matchAll(/href="(\/[^"#?]*)(?:[#?][^"]*)?"/g)) {
    if (href.startsWith('/styles.css') || href.startsWith('/favicon')) continue;
    let target;
    if (href === '/') target = path.join(DIST, 'index.html');
    else if (href.endsWith('/')) target = path.join(DIST, href.slice(1), 'index.html');
    else target = path.join(DIST, href.slice(1));
    if (!exists(target)) fail('SEO-5', `${pagePath}: broken internal link ${href}`);
  }
}

/* hvoyai link language discipline (site-network rule, not in the standard) */
for (const [pagePath, html] of htmlByPath) {
  for (const [, href] of html.matchAll(/href="(https:\/\/www\.hvoyai\.com[^"]*)"/g)) {
    if (
      !/^https:\/\/www\.hvoyai\.com\/(?:official-plans\/(?:chatgpt|claude|gemini)\/|leaderboard(?:\/(?:gpt62astra|opus55|gemini4neon|gemini4carbon))?\/|coding-plans(?:\/[a-z0-9_]+)?\/)?$/.test(
        href
      )
    ) {
      fail('GEO-3', `${pagePath}: hvoyai link not in Chinese-prefix form: ${href}`);
    }
  }
}

/* ------------------------------------------------------------------ */
/* FUNNEL: outbound links to hvoyai                                    */
/* ------------------------------------------------------------------ */

const FUNNEL_URL = 'https://www.hvoyai.com';
const LEADERBOARD_ROOT = `${FUNNEL_URL}/leaderboard/`;
const BOARD_FOR = {
  chatgpt: [`${FUNNEL_URL}/leaderboard/gpt62astra/`],
  claude: [`${FUNNEL_URL}/leaderboard/opus55/`],
  gemini: [`${FUNNEL_URL}/leaderboard/gemini4neon/`, `${FUNNEL_URL}/leaderboard/gemini4carbon/`],
};

const hvoyaiAnchors = (html) =>
  [...html.matchAll(/<a\b[^>]*href="(https:\/\/www\.hvoyai\.com[^"]*)"/g)].map((m) => m[1]);

const funnelErrors = (pagePath, html) => {
  const errs = [];
  const hrefs = hvoyaiAnchors(html);
  const content = hrefs.filter((href) => {
    const p = href.slice(FUNNEL_URL.length);
    return p !== '' && p !== '/';
  });
  if (!content.length) errs.push(`${pagePath}: no hvoyai content link (homepage-only)`);

  const kind = pageKind(pagePath);
  let productKey = null;
  if (kind === 'product') productKey = pagePath.slice(1, -1);
  else if (kind === 'plan') productKey = plans.find((p) => p.path === pagePath)?.product;

  if (productKey) {
    const wanted = BOARD_FOR[productKey];
    if (!content.some((href) => wanted.includes(href))) {
      errs.push(`${pagePath}: missing ${productKey} leaderboard CTA (${wanted.join(' or ')})`);
    }
  }
  if (kind === 'country-product') {
    const product = comboByPath.get(pagePath)?.product;
    if (product && !content.some((href) => BOARD_FOR[product].includes(href))) errs.push(`${pagePath}: missing ${product} leaderboard CTA`);
  }
  if (kind === 'country') {
    for (const product of products) {
      if (!content.includes(`${FUNNEL_URL}/official-plans/${product}/`)) errs.push(`${pagePath}: missing hvoyai official-plans link for ${product}`);
    }
  }
  if (['home', 'cheapest', 'method'].includes(kind) && !hrefs.includes(LEADERBOARD_ROOT)) {
    errs.push(`${pagePath}: missing overall leaderboard CTA ${LEADERBOARD_ROOT}`);
  }
  return errs;
};

for (const [pagePath, html] of htmlByPath) {
  for (const err of funnelErrors(pagePath, html)) fail('FUNNEL', err);
}
ok(`funnel: ${htmlByPath.size} pages carry an hvoyai content link; product pages carry their model leaderboard`);

/* FUNNEL negative test: removing a product page's leaderboard CTA must fail */
{
  const victim = '/chatgpt/';
  const original = htmlByPath.get(victim) || '';
  const mutated = original.replace(
    /<a\b[^>]*href="https:\/\/www\.hvoyai\.com\/leaderboard[^"]*"[^>]*>[\s\S]*?<\/a>/g,
    ''
  );
  const errs = funnelErrors(victim, mutated);
  if (!errs.length) fail('FUNNEL', `negative test: removing the leaderboard CTA from ${victim} was not detected`);
  else ok(`negative test: leaderboard CTA removed from ${victim} -> FUNNEL fails ("${errs[0]}")`);
}

/* no lead-term collisions with site 1 (site-network rule) */
for (const [pagePath, html] of htmlByPath) {
  if (/ai gateway|ai api relay/i.test(html)) fail('SEO-2', `${pagePath}: contains site-1 lead term`);
  const headings = [...html.matchAll(/<h[12][^>]*>([\s\S]*?)<\/h[12]>/g)].map((m) => norm(m[1]));
  if (headings.some((h) => h.includes('中转站'))) fail('SEO-2', `${pagePath}: relay keyword in a heading`);
}
const relayCount = [...htmlByPath.entries()].reduce(
  (n, [p, html]) => n + (p.startsWith('/plan/') ? 0 : (html.match(/中转站/g) || []).length),
  0
);
if (relayCount > 6) fail('SEO-2', `relay term appears ${relayCount} times, expected only disambiguation`);
ok(`relay-term mentions (disambiguation only): ${relayCount}`);

/* ------------------------------------------------------------------ */
/* price correctness per page type                                     */
/* ------------------------------------------------------------------ */

function tableRows(html) {
  const tables = [...html.matchAll(/<table class="data">[\s\S]*?<\/table>/g)].map((m) => m[0]);
  return tables.map((t) => (t.match(/<tr>/g) || []).length - 1);
}

for (const plan of plans) {
  const html = htmlByPath.get(plan.path);
  if (!html) continue;
  const low = money(plan.low.cny);
  const high = money(plan.high.cny);
  const text = norm(html);
  if (!text.includes(low)) fail('GEO-7', `${plan.path}: missing lowest price ${low}`);
  if (!text.includes(high)) fail('GEO-7', `${plan.path}: missing highest price ${high}`);
  if (!text.includes(countries.get(plan.low.code))) fail('GEO-7', `${plan.path}: missing lowest country name`);
  const counts = tableRows(html);
  if (!counts.includes(plan.rows.length)) fail('GEO-7', `${plan.path}: no data table with ${plan.rows.length} rows (found ${counts.join(',')})`);
  if (!html.includes(`全球 ${plan.rows.length} 个地区对比`)) fail('GEO-7', `${plan.path}: H1 country count mismatch`);
}
ok(`plan pages checked against recomputed min/max for ${plans.length} plans`);

{
  const html = htmlByPath.get('/');
  const counts = tableRows(html);
  if (!counts.includes(plans.length)) fail('GEO-7', `/: home table should have ${plans.length} rows, found ${counts.join(',')}`);
  for (const plan of plans) {
    if (!html.includes(`href="${plan.path}"`)) fail('SEO-5', `/: missing plan link ${plan.path}`);
    if (!html.includes(money(plan.low.cny))) fail('GEO-7', `/: missing global low ${money(plan.low.cny)} for ${plan.name}`);
  }
  ok('home: 12 plan rows and links present');
}

for (const p of products) {
  const html = htmlByPath.get(`/${p}/`);
  const count = plans.filter((x) => x.product === p).length;
  const counts = tableRows(html);
  if (!counts.includes(count)) fail('SEO-1', `/${p}/: plan table rows expected ${count}, found ${counts.join(',')}`);
}

/* ------------------------------------------------------------------ */
/* CTRY 1–5: country pages (ADDENDUM-COUNTRY.md)                       */
/* ------------------------------------------------------------------ */
/*
 * Each check is a pure function of (page set, html map, stubs) so the
 * negative tests below can run it on mutated copies.
 */

const RELAY_MODELS = 'https://relaylens.github.io/models/';
const COUNTRY_ALIAS = { JP: ['日区', '日本'], TR: ['土耳其', '土区'], PH: ['菲律宾', '菲区'], BO: ['玻利维亚'], SG: ['新加坡'] };
const aliasesOf = (code) => [countries.get(code), ...(COUNTRY_ALIAS[code] ?? [])].filter(Boolean);
const fmtLocalV = (item) => {
  const n = Number(item.priceAmount);
  const decimals = Math.abs(n - Math.round(n)) > 0.005 ? 2 : 0;
  return `${item.currencyCode} ${n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: 2 })}`;
};
const cellsOf = (rowHtml) => Object.fromEntries([...rowHtml.matchAll(/<td data-label="([^"]*)"[^>]*>([\s\S]*?)<\/td>/g)].map((m) => [unescape(m[1]), m[2]]));
const tableBodies = (html) => [...html.matchAll(/<table class="data">[\s\S]*?<\/table>/g)].map((m) => [...m[0].matchAll(/<tr>((?:<td[\s\S]*?<\/td>)+)<\/tr>/g)].map((r) => r[1]));
const hrefsOf = (html) => new Set([...html.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map((m) => m[1]));
const titleOf = (html) => unescape((html.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '');
const h1Of = (html) => norm((html.match(/<h1>([\s\S]*?)<\/h1>/) || [])[1] || '');

function ctry1Errors(pages, stubs, sitemapXml, llmsTxt) {
  const errs = [];
  for (const p of [...countryPaths, ...comboPaths]) if (!pages.has(p)) errs.push(`missing country page ${p}`);
  for (const p of pages.keys()) {
    if (/^\/country\//.test(p) && !countryPaths.includes(p) && !comboPaths.includes(p)) errs.push(`${p}: country page without query evidence / combo rule`);
    if (/^\/region\//.test(p)) errs.push(`${p}: old region URL is still a full page`);
  }
  for (const [from, to] of EXPECTED_REDIRECTS) {
    const html = stubs.get(from);
    if (!html) { errs.push(`${from}: redirect stub missing`); continue; }
    if (!/<meta name="robots" content="noindex,follow">/.test(html)) errs.push(`${from}: stub is not noindex`);
    if (!html.includes(`<link rel="canonical" href="${SITE_ORIGIN}${to}">`)) errs.push(`${from}: stub canonical does not point to ${to}`);
    if (!html.includes(`<meta http-equiv="refresh" content="0; url=${to}">`)) errs.push(`${from}: stub does not refresh to ${to}`);
    if (!pages.has(to)) errs.push(`${from}: stub target ${to} is not a page`);
  }
  for (const p of stubs.keys()) {
    if (!EXPECTED_REDIRECTS.some(([from]) => from === p)) errs.push(`${p}: unexpected redirect stub`);
    if (sitemapXml.includes(`<loc>${SITE_ORIGIN}${p}</loc>`)) errs.push(`${p}: redirect stub listed in sitemap`);
    if (llmsTxt.includes(`(${SITE_ORIGIN}${p})`)) errs.push(`${p}: redirect stub listed in llms.txt`);
  }
  for (const [p, html] of pages) {
    for (const stub of stubs.keys()) if (hrefsOf(html).has(stub)) errs.push(`${p}: links the moved URL ${stub}`);
  }
  return errs;
}

function ctry2CountryErrors(pagePath, html, code) {
  const errs = [];
  const available = plans.filter((p) => p.rows.some((r) => r.code === code));
  const body = tableBodies(html)[0] ?? [];
  if (body.length !== available.length) errs.push(`${pagePath}: plan table has ${body.length} rows, ${code} has ${available.length} plans`);
  for (const plan of available) {
    const rowHtml = body.find((r) => r.includes(`href="${plan.path}"`));
    if (!rowHtml) { errs.push(`${pagePath}: no row for ${plan.path}`); continue; }
    const c = cellsOf(rowHtml);
    const row = plan.rows.find((r) => r.code === code);
    const rank = plan.rows.indexOf(row) + 1;
    const checks = [
      ['当地标价', fmtLocalV(row.item)],
      ['人民币/月', money(row.cny)],
      ['美国价', money(plan.usCny)],
      ['相对美国指数', ((row.cny / plan.usCny) * 100).toFixed(0)],
      ['当地排名', `${rank}/${plan.rows.length}`],
    ];
    for (const [label, want] of checks) {
      if (norm(c[label] ?? '') !== want) errs.push(`${pagePath}: ${plan.path} ${label} is "${norm(c[label] ?? '')}", recomputed "${want}"`);
    }
  }
  const idx = indexed.find((x) => x.code === code);
  if (idx && !norm(html).includes(`价格指数 ${idx.index.toFixed(0)}（美国=100）`)) errs.push(`${pagePath}: country price index ${idx.index.toFixed(0)} missing`);
  return errs;
}

function ctry2ComboErrors(combo, html) {
  const errs = [];
  const quotes = channelQuotes(combo.code, combo.product);
  const body = tableBodies(html)[0] ?? [];
  if (body.length !== quotes.length) errs.push(`${combo.path}: channel table has ${body.length} rows, source has ${quotes.length} quotes`);
  for (const plan of plans.filter((p) => p.product === combo.product)) {
    const mine = quotes.filter((q) => q.planKey === plan.planKey);
    const rowsHere = body.filter((r) => r.includes(`href="${plan.path}"`));
    const cny = rowsHere.map((r) => norm(cellsOf(r)['折合人民币/月'] ?? '')).sort();
    const want = mine.map((q) => money(q.cny)).sort();
    if (cny.join('|') !== want.join('|')) errs.push(`${combo.path}: ${plan.path} channel prices ${cny.join(',')} != ${want.join(',')}`);
    const picked = rowsHere.filter((r) => /取这个/.test(cellsOf(r)['本站取价'] ?? ''));
    const min = plan.rows.find((r) => r.code === combo.code);
    if (min && (picked.length !== 1 || norm(cellsOf(picked[0])['折合人民币/月']) !== money(min.cny))) errs.push(`${combo.path}: ${plan.path} picked quote is not the minimum ${money(min.cny)}`);
  }
  return errs;
}

function ctry2ZoneErrors(html) {
  const errs = [];
  if (!titleOf(html).includes('低价区')) errs.push('/cheapest/: title does not carry 低价区');
  const zone = tableBodies(html).find((rows) => rows.length && /低价区 1/.test(Object.keys(cellsOf(rows[0])).join('|')));
  if (!zone) return [...errs, '/cheapest/: 低价区 table missing'];
  const order = [...plans].sort((a, b) => a.low.cny - b.low.cny || a.path.localeCompare(b.path));
  if (zone.length !== order.length) errs.push(`/cheapest/: 低价区 table has ${zone.length} rows, expected ${order.length}`);
  order.forEach((plan, i) => {
    const c = cellsOf(zone[i] ?? '');
    if (!(zone[i] ?? '').includes(`href="${plan.path}"`)) errs.push(`/cheapest/: 低价区 row ${i + 1} should be ${plan.path}`);
    for (let k = 0; k < 3 && k < plan.rows.length; k += 1) {
      const want = `${countries.get(plan.rows[k].code)} ${money(plan.rows[k].cny)}`;
      if (norm(c[`低价区 ${k + 1}`] ?? '') !== want) errs.push(`/cheapest/: ${plan.path} 低价区 ${k + 1} is "${norm(c[`低价区 ${k + 1}`] ?? '')}", recomputed "${want}"`);
    }
  });
  return errs;
}

function ctry3Errors(pagePath, html, code) {
  const errs = [];
  const title = titleOf(html);
  const head = title.split(' 2026')[0];
  if (!aliasesOf(code).some((a) => head.startsWith(a))) errs.push(`${pagePath}: title does not start with the country name (${title})`);
  if (!/GPT|ChatGPT/.test(head) || !head.includes('价格')) errs.push(`${pagePath}: title is not in query form "<国家> GPT/ChatGPT 价格" (${title})`);
  if (/全球|对比/.test(title)) errs.push(`${pagePath}: title uses the hub "全球/对比" form (${title})`);
  if (!aliasesOf(code).some((a) => h1Of(html).includes(a))) errs.push(`${pagePath}: H1 does not name the country`);
  return errs;
}

function ctry4Errors(pages) {
  const errs = [];
  const need = (from, to, why) => {
    const html = pages.get(from);
    if (html && !hrefsOf(html).has(to)) errs.push(`${from}: no link to ${to} (${why})`);
  };
  for (const p of [...countryPaths, ...comboPaths]) {
    need('/', p, 'home must reach new pages in 1 click');
    need('/cheapest/', p, 'low-price page links every country page');
  }
  for (const product of products) for (const p of countryPaths) need(`/${product}/`, p, 'product page links country pages');
  for (const code of COUNTRY_CODES) {
    const p = countryPagePath(code);
    for (const plan of plans.filter((x) => x.rows.some((r) => r.code === code))) need(p, plan.path, 'country page links its plan pages');
    for (const product of products) need(p, `https://www.hvoyai.com/official-plans/${product}/`, 'country page links hvoyai official-plans');
  }
  for (const combo of COMBOS) {
    need(combo.path, countryPagePath(combo.code), 'combo page links its country page');
    need(combo.path, `/${combo.product}/`, 'combo page links its product page');
    need(combo.path, `https://www.hvoyai.com/official-plans/${combo.product}/`, 'combo page links hvoyai official-plans');
    for (const plan of plans.filter((x) => x.product === combo.product)) need(combo.path, plan.path, 'combo page links its plan pages');
  }
  return errs;
}

function ctry5Errors(pagePath, html) {
  const errs = [];
  const faqs = [...html.matchAll(/<details><summary>([\s\S]*?)<\/summary><div class="a"><p>([\s\S]*?)<\/p><\/div><\/details>/g)];
  const hit = faqs.find(([, q, a]) => /官方订阅价/.test(norm(q)) && norm(a).includes('这是官方订阅价，不是 API 中转价'));
  if (!hit) errs.push(`${pagePath}: FAQ does not state "这是官方订阅价，不是 API 中转价"`);
  else if (!hit[2].includes(`href="${RELAY_MODELS}"`)) errs.push(`${pagePath}: disclaimer FAQ does not link site 3 ${RELAY_MODELS}`);
  return errs;
}

const sitemapXml = exists(path.join(DIST, 'sitemap.xml')) ? read(path.join(DIST, 'sitemap.xml')) : '';
const llmsTxt = exists(path.join(DIST, 'llms.txt')) ? read(path.join(DIST, 'llms.txt')) : '';
const codeOfPath = (p) => COUNTRY_CODES.find((c) => countryPagePath(c) === p) ?? comboByPath.get(p)?.code;

function allCountryErrors(pages, stubs) {
  const out = { 'CTRY-1': ctry1Errors(pages, stubs, sitemapXml, llmsTxt), 'CTRY-2': [], 'CTRY-3': [], 'CTRY-4': ctry4Errors(pages), 'CTRY-5': [] };
  for (const p of countryPaths) {
    const html = pages.get(p);
    if (!html) continue;
    out['CTRY-2'].push(...ctry2CountryErrors(p, html, codeOfPath(p)));
    out['CTRY-3'].push(...ctry3Errors(p, html, codeOfPath(p)));
  }
  for (const combo of COMBOS) {
    const html = pages.get(combo.path);
    if (!html) continue;
    out['CTRY-2'].push(...ctry2ComboErrors(combo, html));
    out['CTRY-3'].push(...ctry3Errors(combo.path, html, combo.code));
  }
  if (pages.get('/cheapest/')) out['CTRY-2'].push(...ctry2ZoneErrors(pages.get('/cheapest/')));
  for (const p of [...countryPaths, ...comboPaths]) if (pages.get(p)) out['CTRY-5'].push(...ctry5Errors(p, pages.get(p)));
  return out;
}

for (const [id, errs] of Object.entries(allCountryErrors(htmlByPath, stubHtml))) for (const e of errs) fail(id, e);
ok(`country: ${countryPaths.length} country pages (${COUNTRY_CODES.join(', ')}), ${comboPaths.length} product×country (${COMBOS.map((c) => c.key).join(', ') || 'none'}), ${stubHtml.size} redirect stubs`);

/* ------------------------------------------------------------------ */
/* PLAN 1–5: coding-plan pages (ADDENDUM-CODING.md)                    */
/* ------------------------------------------------------------------ */

for (const [id, errs] of Object.entries(codingErrors(htmlByPath, path.join(ROOT, 'reference')))) {
  for (const e of errs) fail(id, e);
}
ok(`coding: ${expectedPlanPaths(path.join(ROOT, 'reference')).length} plan pages checked against a recomputation`);

/* CTRY negative tests: each mutation must be caught under its own item id */
{
  const ph = countryPagePath('PH');
  const combo = COMBOS[0];
  const cases = [
    ['CTRY-1', 'drop a country page', (pages, stubs) => { pages.delete(countryPagePath('BO')); return [pages, stubs]; }],
    ['CTRY-1', 'stub loses noindex', (pages, stubs) => { stubs.set('/region/ph/', stubs.get('/region/ph/').replace('noindex,follow', 'index,follow')); return [pages, stubs]; }],
    ['CTRY-2', 'alter a CNY cell on a country page', (pages, stubs) => {
      const plus = plans.find((p) => p.planKey === 'plus-monthly');
      const want = money(plus.rows.find((r) => r.code === 'PH').cny);
      pages.set(ph, pages.get(ph).replace(`<td data-label="人民币/月" class="num">${want}</td>`, '<td data-label="人民币/月" class="num">¥1.00</td>'));
      return [pages, stubs];
    }],
    ['CTRY-2', 'swap two rows of the 低价区 table', (pages, stubs) => {
      const html = pages.get('/cheapest/');
      const body = tableBodies(html).find((rows) => rows.length && /低价区 1/.test(Object.keys(cellsOf(rows[0])).join('|')));
      pages.set('/cheapest/', html.replace(body[0], '\u0000').replace(body[1], body[0]).replace('\u0000', body[1]));
      return [pages, stubs];
    }],
    ['CTRY-3', 'hub-style title on a country page', (pages, stubs) => {
      pages.set(ph, pages.get(ph).replace(/<title>[\s\S]*?<\/title>/, '<title>菲律宾 ChatGPT 全球价格对比 2026</title>'));
      return [pages, stubs];
    }],
    ['CTRY-4', 'remove hvoyai official-plans links from a country page', (pages, stubs) => {
      pages.set(ph, pages.get(ph).replace(/<a\b[^>]*href="https:\/\/www\.hvoyai\.com\/official-plans\/[^"]*"[^>]*>[\s\S]*?<\/a>/g, ''));
      return [pages, stubs];
    }],
    ['CTRY-4', 'remove the home link to a country page', (pages, stubs) => {
      const target = countryPagePath('SG');
      pages.set('/', pages.get('/').replace(new RegExp(`<a\\b[^>]*href="${target}"[^>]*>[\\s\\S]*?<\\/a>`, 'g'), ''));
      return [pages, stubs];
    }],
    ['CTRY-5', 'drop the relaylens link from the disclaimer FAQ', (pages, stubs) => {
      const p = combo ? combo.path : ph;
      pages.set(p, pages.get(p).replace(`href="${RELAY_MODELS}"`, 'href="/method/"'));
      return [pages, stubs];
    }],
    ['CTRY-5', 'drop the disclaimer sentence', (pages, stubs) => {
      pages.set(ph, pages.get(ph).replace(/这是官方订阅价，不是 API 中转价/g, '这是价格'));
      return [pages, stubs];
    }],
  ];
  for (const [id, label, mutate] of cases) {
    const [pages, stubs] = mutate(new Map(htmlByPath), new Map(stubHtml));
    const errs = allCountryErrors(pages, stubs)[id];
    if (!errs.length) fail(id, `negative test not detected: ${label}`);
    else ok(`negative test [${id}] ${label} -> "${errs[0]}"`);
  }
  /* FUNNEL on the new page kinds */
  const stripped = htmlByPath.get(ph).replace(/<a\b[^>]*href="https:\/\/www\.hvoyai\.com\/[^"]+"[^>]*>[\s\S]*?<\/a>/g, '');
  const fe = funnelErrors(ph, stripped);
  if (!fe.length) fail('FUNNEL', `negative test: hvoyai content links removed from ${ph} was not detected`);
  else ok(`negative test [FUNNEL] hvoyai links removed from ${ph} -> "${fe[0]}"`);
  if (combo) {
    const noBoard = htmlByPath.get(combo.path).replace(/<a\b[^>]*href="https:\/\/www\.hvoyai\.com\/leaderboard[^"]*"[^>]*>[\s\S]*?<\/a>/g, '');
    const be = funnelErrors(combo.path, noBoard);
    if (!be.length) fail('FUNNEL', `negative test: leaderboard CTA removed from ${combo.path} was not detected`);
    else ok(`negative test [FUNNEL] leaderboard CTA removed from ${combo.path} -> "${be[0]}"`);
  }
}

{
  const html = htmlByPath.get('/cheapest/');
  const counts = tableRows(html);
  if (!counts.includes(indexed.length)) fail('SEO-1', `/cheapest/: index table expected ${indexed.length} rows, found ${counts.join(',')}`);
  if (!counts.includes(plans.length)) fail('SEO-1', `/cheapest/: per-plan table expected ${plans.length} rows`);
  if (!html.includes(indexed[0].index.toFixed(0))) fail('GEO-7', '/cheapest/: top index value missing');
  ok(`cheapest: ${indexed.length} indexed countries, ${plans.length} per-plan rows`);
}

/* ------------------------------------------------------------------ */
/* SEO-4 sitemap, robots, assets                                       */
/* ------------------------------------------------------------------ */

for (const file of ['sitemap.xml', 'robots.txt', 'llms.txt', 'favicon.svg', 'og-image.svg', 'styles.css', '.nojekyll']) {
  if (!exists(path.join(DIST, file))) fail(file === 'llms.txt' ? 'GEO-1' : 'SEO-4', `missing dist/${file}`);
}
if (exists(path.join(DIST, '.nojekyll')) && fs.statSync(path.join(DIST, '.nojekyll')).size !== 0) fail('SEO-4', '.nojekyll is not empty');

const sitemap = read(path.join(DIST, 'sitemap.xml'));
const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
if (locs.length !== expected.length) fail('SEO-4', `sitemap: ${locs.length} URLs, expected ${expected.length}`);
for (const loc of locs) {
  if (!loc.startsWith(SITE_ORIGIN + '/')) fail('SEO-4', `sitemap: bad origin ${loc}`);
  const p = loc.slice(SITE_ORIGIN.length);
  if (!pageSet.has(p)) fail('SEO-4', `sitemap: URL has no page ${p}`);
}
const lastmods = [...sitemap.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((m) => m[1]);
if (lastmods.length !== locs.length) fail('SEO-4', 'sitemap: every URL needs lastmod');
if (lastmods.some((d) => d !== updated && d !== codingDate)) fail('SEO-4', `sitemap: lastmod not a data date`);

const robots = read(path.join(DIST, 'robots.txt'));
if (!/^User-agent: \*\nAllow: \//m.test(robots)) fail('SEO-4', 'robots.txt: allow-all missing');
if (!robots.includes(`${SITE_ORIGIN}/sitemap.xml`)) fail('SEO-4', 'robots.txt: sitemap not declared');
if (/^Disallow: \/\s*$/m.test(robots)) fail('GEO-6', 'robots.txt: blocks everything');
for (const bot of ['GPTBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended', 'CCBot']) {
  const group = robots.match(new RegExp(`User-agent: ${bot}\\nAllow: /(?:\\n|$)`));
  if (!group) fail('GEO-6', `robots.txt: ${bot} not explicitly allowed`);
}

/* ------------------------------------------------------------------ */
/* GEO-1 llms.txt                                                      */
/* ------------------------------------------------------------------ */

if (exists(path.join(DIST, 'llms.txt'))) {
  const llms = read(path.join(DIST, 'llms.txt'));
  if (!/^#\s+\S/.test(llms)) fail('GEO-1', 'llms.txt: missing H1 title');
  if (!/hvoyai/.test(llms)) fail('GEO-1', 'llms.txt: data source not named');
  if (!llms.includes(updated) || !llms.includes(codingDate)) fail('GEO-1', 'llms.txt: data date missing');
  if (/<html|<body|<div/i.test(llms)) fail('GEO-1', 'llms.txt: not plain markdown');
  for (const p of expected) {
    if (!llms.includes(`(${SITE_ORIGIN}${p})`)) fail('GEO-1', `llms.txt: missing link to ${p}`);
  }
  for (const plan of plans) {
    if (!llms.includes(money(plan.low.cny))) fail('GEO-7', `llms.txt: missing global low ${money(plan.low.cny)} for ${plan.name}`);
  }
  ok(`llms.txt: ${expected.length} page links, data facts included`);
}

/* ------------------------------------------------------------------ */
/* SEO-7 performance / assets                                          */
/* ------------------------------------------------------------------ */

const css = read(path.join(DIST, 'styles.css'));
if (css.length < 3000) fail('SEO-7', 'styles.css suspiciously small');
if (/@import|url\(https?:/.test(css)) fail('SEO-7', 'styles.css loads remote resources');
if (!/@media \(max-width: 680px\)/.test(css)) fail('SEO-7', 'styles.css has no mobile breakpoint');
if (!/attr\(data-label\)/.test(css)) fail('SEO-7', 'styles.css does not stack tables with data-label on mobile');

let totalBytes = 0;
let htmlBytes = 0;
for (const f of files) htmlBytes += fs.statSync(f).size;
for (const entry of fs.readdirSync(DIST, { withFileTypes: true })) {
  if (entry.isFile()) totalBytes += fs.statSync(path.join(DIST, entry.name)).size;
}
const allFiles = [];
(function walkAll(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkAll(full);
    else {
      allFiles.push(full);
      totalBytes = Math.max(totalBytes, 0);
    }
  }
})(DIST);
if (htmlBytes / files.length > 300 * 1024) fail('SEO-7', `average HTML page is ${(htmlBytes / files.length / 1024).toFixed(0)} KB`);

/* ------------------------------------------------------------------ */
/* report                                                              */
/* ------------------------------------------------------------------ */

console.log(`\n${notes.map((n) => `  OK  ${n}`).join('\n')}`);
console.log('\n  SEO / GEO standard checklist');
for (const [id, label] of STANDARD) {
  const errs = stdFail.get(id);
  const status = errs.length ? `FAIL (${errs.length})` : 'PASS';
  console.log(`  ${status.padEnd(10)} ${id.padEnd(6)} ${label}`);
}
console.log(`\n  build: ${files.length} HTML pages, ${(htmlBytes / 1024).toFixed(0)} KB HTML, ${allFiles.length} files`);
console.log(`  data: ${plans.length} plans, ${plans.reduce((n, p) => n + p.rows.length, 0)} plan-country rows, ${indexed.length} indexed countries, updated ${updated}, fx ${fxDate}`);

if (failures.length) {
  console.error(`\nFAILED (${failures.length}):`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log('\nAll checks passed.');
