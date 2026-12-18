import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { pages, origin, localizePages } from './layout.mjs';
import { refresh } from './data.mjs';
import { globalPages, featured } from './global.mjs';
import { codingPages, sellerPath } from './coding.mjs';
import { guides } from './guides.mjs';
import { tools } from './tools.mjs';
import { verify } from './check.mjs';
import { atlasPages } from './atlas.mjs';
import { latestDay, latestTrends } from './archive.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const catalog = 'assets/catalog.js';
const prefix = 'window.planMap=';
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const [mode, folder, relay] = process.argv.slice(2);
assert(
  ['--refresh', '--offline', '--check'].includes(mode),
  '使用 --refresh [数据目录] [模型报价目录]、--offline 或 --check',
);
const fresh = mode === '--refresh';
let data;
if (fresh) {
  data = await refresh(folder, relay);
} else {
  // Never execute a data file when rebuilding from the public catalog.
  const text = read(catalog);
  assert(text.startsWith(prefix) && text.endsWith(';\n'));
  const { plans, excluded, codingDate, relayDate } = JSON.parse(text.slice(prefix.length, -2));
  data = {
    offers: plans.filter((p) => !p.seller),
    coding: plans.filter((p) => p.seller),
    excluded,
    codingDate,
    relayDate,
  };
}
const { offers, coding, codingDate, relayDate, excluded } = data;
for (const p of offers) {
  // Keep the feed id for saved selections. The old Max 20x URL explains the official rename.
  if (p.id === 'claude-max-20x-monthly') p.name = 'Claude Ultra';
  p.path = p.id === 'claude-max-20x-monthly' ? '/claude/ultra/' : `/${p.brand}/${p.slug}/`;
  p.title = p.name;
}
for (const p of coding) {
  p.path = sellerPath(p.brand) + p.id.slice(p.brand.length + 1) + '/';
  p.title = p.seller + ' ' + p.name;
}
const quotes = offers.flatMap((p) => p.quotes);
const dates = (key) => {
  const days = [...new Set(quotes.map((q) => q[key]))].sort();
  return days.length === 1 ? days[0] : `${days[0]} 至 ${days.at(-1)}`;
};
const regions = new Map(quotes.map((q) => [q.code, q.region]).sort((a, b) => a[1].localeCompare(b[1], 'zh')));
const sellers = new Map(coding.map((p) => [p.brand, p.seller]));
Object.assign(data, { regions, sellers, globalDate: dates('date').slice(-10), fxDate: dates('fx') });
const plans = [...offers, ...coding];
const client = {
  plans,
  regions: Object.fromEntries(quotes.map((q) => [q.code, [q.region, q.en]])),
  featured,
  excluded,
  codingDate,
  relayDate,
};
const atlasFile = 'scripts/site/usd-snapshot.json';
// The checkout needs only display fields for an offline rebuild, not the D1 change log.
const manualExport = fresh && process.env.USE_ARCHIVED_USD === 'true';
const atlas =
  (fresh && !manualExport) || process.argv.includes('--usd')
    ? { snapshot: latestDay(), trends: latestTrends() }
    : JSON.parse(read(atlasFile));
if (manualExport) {
  const { snapshot, trends } = atlas;
  const age = Date.now() - Date.parse(snapshot.captured);
  assert(age >= 0 && age <= 3600000, '手动发布要求一小时内采集的 D1 导出');
  assert(trends.currency === 'USD' && trends.day === snapshot.day && snapshot.quotes.length > 0);
  console.warn(`::warning::使用手动同步的 D1 导出 ${snapshot.captured}；本次未从 Actions 写入 D1`);
}
atlas.snapshot.quotes = atlas.snapshot.quotes
  .filter((q) => q.usd != null)
  .map(({ plan, code, channel, currency, amount, usd, fxDate }) => ({
    plan,
    code,
    channel,
    currency,
    amount,
    usd,
    fxDate,
  }));
atlasPages(atlas.snapshot, atlas.trends, offers);
globalPages(data);
codingPages(data);
tools(data);
guides(data);
localizePages();
const output = new Map([[catalog, prefix + JSON.stringify(client).replaceAll('<', '\\u003c') + ';\n']]);
output.set(atlasFile, JSON.stringify(atlas) + '\n');
const filename = (url) => url.slice(1) + 'index.html';
for (const [url, page] of pages) output.set(filename(url), page.html);
const ordered = [...pages.entries()].sort(([a], [b]) => a.localeCompare(b));
output.set(
  'sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${ordered.map(([url, p]) => `  <url><loc>${origin + url}</loc><lastmod>${p.date}</lastmod></url>`).join('\n')}\n</urlset>\n`,
);
output.set(
  'llms.txt',
  `# AIPlanMap · AI 套餐价格对比\n\n> ${atlas.snapshot.plans.length} 个全球订阅，${atlas.snapshot.regions.length} 个地区。\n\n最低价与价格走势按美元比较。年付折算月均价，周付单列。指数以美区价格为基准。\n\n## 价格与工具\n\n${ordered.map(([url, p]) => `- [${p.title}](${origin + url})`).join('\n')}\n`,
);
verify(data, pages, output, root);
// Never silently orphan an existing indexed page if a vendor or product disappears.
const previous = [...read('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
for (const url of previous) assert(pages.has(url), `需要先为已下架 URL 安排迁移：${url}`);
const changed = [];
for (const [file, content] of output) {
  const target = path.join(root, file);
  assert(target.startsWith(root));
  if (fs.existsSync(target) && read(file) === content) continue;
  if (file.endsWith('index.html') && fs.existsSync(target))
    assert(previous.includes('/' + file.slice(0, -10)), `不覆盖未管理的页面：${file}`);
  changed.push(file);
}
if (mode === '--check') assert(!changed.length, `生成结果与工作区不一致：${changed.join(', ')}`);
for (const file of changed) {
  const target = path.join(root, file),
    temp = target + '.tmp-' + process.pid;
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(temp, output.get(file), { flag: 'wx' });
  fs.renameSync(temp, target);
}
console.log(
  `已验证 ${pages.size} 个静态页面，${atlas.snapshot.plans.length} 个全球套餐、${atlas.snapshot.regions.length} 个地区、${atlas.snapshot.quotes.filter((q) => q.usd).length} 条有效美元报价、${sellers.size} 家厂商、${coding.length} 个编程档位。更新 ${changed.length} 个文件。`,
);
