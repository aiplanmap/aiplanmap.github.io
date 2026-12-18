import { e, link, links, page, section, table, filterTable, select } from './layout.mjs';
import { compareMarkets } from './official.mjs';
import { focusMarkets } from './benefits.mjs';
import assert from 'node:assert/strict';
import { countryPath } from './global.mjs';
import { trend } from './trend.mjs';
import { marketPages, fullName, flag, planKey, planUrl } from './markets.mjs';
const unit = (p) => (p.period === 'weekly' ? '周' : '月');
export function atlasPages(data, trends, legacy) {
  assert(trends.currency === 'USD' && trends.day === data.day);
  const { plans, basket, markets } = compareMarkets(data);
  const names = new Map(markets.map((r) => [r.code, r.zh]));
  const brands = Map.groupBy(plans, (p) => p.brand);
  const ranked = markets.filter((r) => r.index !== null);
  const heading = `${brands.size} 个产品，${plans.length} 个订阅档位，覆盖 ${markets.length} 个国家和地区。按美元比较，年付折算月均价，周付单列。`;
  const indexText = `美国为 1.000，系数越低，整体价格越便宜。${ranked.length} 个地区具备完整样本。`;
  const controls = `<div class="tools js"><div class="filters">${['全部产品', ...Object.keys(categories)].map((c, i) => `<button data-category-filter aria-pressed="${i === 0}">${c}</button>`).join('')}</div><input id="query" type="search" placeholder="搜索产品或套餐" aria-label="搜索产品或套餐"></div>`;
  const indexTable = `<div id="countries"><div class="hero"><div><h2>${link('/price-index/', '国家价格指数')}</h2><p>${indexText}</p></div><input class="js" type="search" id="country" placeholder="搜索国家、地区或代码" aria-label="搜索国家、地区或代码"></div>
    <table><thead><tr><th>排名</th><th>国家和地区</th><th>价格系数</th><th>较美区</th><th>低于美区</th><th>样本覆盖</th></tr></thead><tbody>${markets.map((r, i) => market(r, i, basket)).join('')}</tbody></table><p id="no-country" hidden>未找到匹配地区。</p></div>`;
  const basis = `<p>价格来自禾维 AI。美元价按同一渠道、同一汇率日的美元汇率换算，部分含税标价已扣税。原币金额是当地标价，结账金额可能不同。周付按原始周价折算；缺少美区有效报价时不计算折扣。</p>`;
  page(
    '/',
    '/',
    '全球 AI 订阅价格对比与国家价格指数',
    heading,
    `<div class="hero"><div><h1>全球 AI 订阅价格对比</h1><p>${heading}</p></div><span class="date">数据日期　${data.day}</span></div>${controls}<section class="grid">${[...brands].map((b) => product(b, names)).join('')}</section><p id="no-plan" hidden>未找到匹配产品，请更换关键词或选择全部产品。</p>${indexTable}${basis}`,
    data.day,
  );
  page(
    '/price-index/',
    '/price-index/',
    'AI 订阅国家价格指数与排名',
    indexText + ' 查看各地价格走势、低于美区的套餐数量和样本覆盖。',
    indexTable +
      section(
        '指数如何计算？',
        `<p>选择覆盖至少 70 个地区且有美区报价的月付订阅。同档取当地最低有效美元价除以美国最低有效美元价，先在产品内、再对产品等权取几何平均。缺少任一档不排名。这是订阅价格比较，不是购买力或生活成本指数。</p>${basis}`,
      ) +
      section(
        `本期样本 · ${new Set(basket.map((p) => p.brand)).size} 个产品，${basket.length} 个套餐`,
        links(basket.map((p) => [planUrl(p), fullName(p)])),
      ),
    data.day,
  );
  const quoted = Map.groupBy(
    data.quotes.filter((q) => q.usd != null),
    (q) => q.plan,
  );
  for (const p of plans) {
    const name = fullName(p),
      label = `${name} · ${cycle[p.period]}`;
    const rows = (quoted.get(p.id) || [])
      .sort((a, b) => a.usd - b.usd)
      .map(
        (q) =>
          `<tr data-price="${q.usd}" data-area="${q.code}" data-channel="${e(q.channel)}"><th scope="row">${link(countryPath(q.code), names.get(q.code))}</th><td>${channel(q.channel)}</td><td>${e(q.currency)} ${q.amount}</td><td><b>${money(q.usd)}</b> / ${unit(p)}</td><td>${p.us ? pct(q.usd / p.us.usd - 1) : '—'}</td><td>${e(q.fxDate)}</td></tr>`,
      );
    const old = legacy.find((x) => x.id === planKey(p));
    const others = brands
      .get(p.brand)
      .filter((x) => x !== p)
      .map((x) => [planUrl(x), `${x.name} · ${cycle[x.period]}`]);
    const filters =
      select(
        'area',
        '地区',
        [...p.best.keys()].map((code) => [code, names.get(code)]),
      ) +
      select(
        'channel',
        '渠道',
        [...new Set((quoted.get(p.id) || []).map((q) => q.channel))].map((c) => [c, channel(c)]),
      );
    page(
      planUrl(p),
      '/',
      `${label} 美元价格走势与各地报价`,
      `${label} 覆盖 ${p.best.size} 个地区。${p.low ? `最低价为${names.get(p.low.code)} ${money(p.low.usd)}/${unit(p)}。` : '暂无可比较报价。'}${p.period === 'annual' ? '当地标价为年费，美元按月均价比较。' : ''}`,
      links([
        ['/cheapest/?plan=' + planKey(p), '查看低价地区排行 →'],
        ['/compare/?plans=' + planKey(p), '与其他套餐对比 →'],
      ]) +
        trend(trends.plans[p.id]) +
        section(
          '各地渠道报价',
          filterTable(table(['地区', '渠道', '当地标价', '美元比价', '较美区', '汇率日期'], rows), filters) +
            basis,
        ) +
        links([
          ...(old ? [[old.path, '人民币标价与套餐详情']] : []),
          ...others,
          ['/price-index/', '国家价格指数'],
        ]),
      data.day,
    );
  }
  for (const r of markets) {
    const groups = [...brands.values()].map((group) => {
      const rows = group.flatMap((p) => {
        const q = p.best.get(r.code);
        if (!q) return [];
        return [
          `<tr data-period="${p.period}"><th scope="row">${link(planUrl(p), p.name)}<small>${cycle[p.period]}</small></th><td><b>${money(q.usd)}</b> / ${unit(p)}<small>${e(q.currency)} ${q.amount}${p.period === 'annual' ? ' / 年' : ''}</small></td><td>${channel(q.channel)}</td><td>${p.us ? pct(q.usd / p.us.usd - 1) : '—'}</td></tr>`,
        ];
      });
      const { brand, product } = group[0];
      return {
        rows,
        html: rows.length
          ? `<div class="local-product" data-product="${e(product)}"><div class="product-heading">${icons[brand] ? `<img width="26" height="26" src="${icons[brand]}" alt="">` : ''}<h2>${e(product)}</h2></div><table aria-label="${e(product)} 本地报价"><thead><tr><th>套餐</th><th>美元比价</th><th>渠道</th><th>较美区</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`
          : '',
      };
    });
    const total = groups.reduce((n, g) => n + g.rows.length, 0);
    const related = Object.keys(focusMarkets).filter((k) => focusMarkets[k].includes(r.code));
    if (r.code === 'PH') related.push('gemini');
    page(
      countryPath(r.code),
      '/regions/',
      `${r.zh} AI 订阅价格与指数走势`,
      `${r.zh}有 ${total} 档有效美元报价。${r.index === null ? `指数样本 ${r.count}/${basket.length}，暂不排名。` : `价格系数 ${r.index.toFixed(3)}，其中 ${r.cheaper} 档低于美区。`}`,
      `<div class="lookup-bar js"><input type="search" id="local-query" placeholder="搜索产品或套餐" aria-label="搜索产品或套餐"><select id="local-period" aria-label="计费周期"><option value="">全部周期</option><option value="monthly">月付</option><option value="annual">年付 · 月均</option><option value="weekly">周付</option></select><span role="status" id="local-count"></span>${link('#history', '查看指数走势 ↓')}</div>
       <div class="grid local-list">${groups.map((g) => g.html).join('')}</div>${basis}<div id="history">${trend(trends.countries[r.code], true)}</div>` +
        links([
          ['/regions/', '切换地区'],
          ['/compare/?region=' + r.code, '对比本地套餐'],
          ['/price-index/', '国家价格指数'],
          ...related.map((k) => [countryPath(r.code) + k + '/', brands.get(k)[0].product + ' 人民币标价']),
        ]),
      data.day,
    );
  }
  return marketPages(plans, markets, data.day);
}
const categories = {
  'AI 助手': [
    'chatgpt',
    'claude',
    'gemini',
    'grok-x',
    'perplexity',
    'kimi',
    'poe',
    'le-chat',
    'copilot',
    'character-ai',
  ],
  编程开发: ['cursor', 'github-copilot', 'lovable', 'replit', 'base44'],
  图片视频: ['kling-ai', 'runwayml', 'dreamina', 'heygen', 'leonardo-ai', 'captions'],
  音乐: ['suno'],
  其他: ['manus'],
};
const icons = {
  chatgpt: '/assets/openai.svg',
  claude: '/assets/claude-color.svg',
  gemini: '/assets/gemini-color.svg',
  'grok-x': '/assets/grok.svg',
};
const money = (n) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const channel = (c) => ({ web_direct: '官网直购', app_store: 'App Store' })[c] ?? e(c);
const pct = (n) => (n < 0 ? '−' : n > 0 ? '+' : '') + Math.abs(n * 100).toFixed(1) + '%';
const cycle = { monthly: '月付', annual: '年付', weekly: '周付' };
function planRow(p, names) {
  const q = p.low;
  const freq = cycle[p.period];
  const title = `<th scope="row">${link(planUrl(p), p.name)}${p.period === 'monthly' ? '' : `<small>${freq}</small>`}</th>`;
  if (!q) return `<tr>${title}<td colspan="4">暂无有效价格</td></tr>`;
  const local = `${q.currency} ${q.amount.toLocaleString('en-US', { maximumFractionDigits: 4 })}`;
  return `<tr>${title}<td><b class="price">${money(q.usd)}</b><small>${local}${p.period === 'annual' ? ' / 年' : p.period === 'weekly' ? ' / 周' : ''}</small></td>
    <td>${flag(q.code)} ${link(countryPath(q.code), names.get(q.code))}<small class="narrow">${channel(q.channel)}</small></td>
    <td>${channel(q.channel)}</td><td>${p.us ? `<b>${pct(q.usd / p.us.usd - 1)}</b><small>${money(p.us.usd)}</small>` : '—'}</td></tr>`;
}
function product([brand, group], names) {
  const name = group[0].product;
  const cat = Object.keys(categories).find((c) => categories[c].includes(brand)) || '其他';
  const regular = group.filter((p) => p.period !== 'weekly'),
    weekly = group.filter((p) => p.period === 'weekly');
  const saving = Math.max(0, ...regular.filter((p) => p.us).map((p) => 1 - p.low.usd / p.us.usd));
  return `<article data-category="${cat}"><div class="product-heading">${icons[brand] ? `<img width="28" height="28" alt="" src="${icons[brand]}">` : ''}<div><h2>${e(name)}</h2><small>${group.length} 个订阅档位 · ${new Set(group.flatMap((p) => [...p.best.keys()])).size} 个地区</small></div>${saving >= 0.005 ? `<strong>最高省 ${Math.round(saving * 100)}%</strong>` : ''}</div>
    <table aria-label="${e(name)} 订阅最低价"><thead><tr><th>套餐</th><th>最低价 · 月均</th><th>最低地区</th><th>渠道</th><th>较美区</th></tr></thead><tbody>${regular.map((p) => planRow(p, names)).join('')}${weekly.length ? `<tr class="week"><th colspan="5">周付订阅 · 按周计价，不参与月均排名</th></tr>${weekly.map((p) => planRow(p, names)).join('')}` : ''}</tbody></table></article>`;
}

function market(r, i, basket) {
  const valid = r.index !== null;
  return `<tr data-search="${e(r.zh + ' ' + r.code + ' ' + r.en)}"><td>${valid ? String(i + 1).padStart(2, '0') : '—'}</td><th scope="row">${flag(r.code)} ${link(countryPath(r.code), r.zh)} <span class="code">${r.code}</span></th><td><b>${valid ? r.index.toFixed(3) : '样本不足'}</b></td><td>${valid ? pct(r.index - 1) : '—'}</td><td>${valid ? r.cheaper + ' / ' + basket.length : '—'}</td><td>${r.count} / ${basket.length}</td></tr>`;
}
