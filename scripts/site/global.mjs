import { benefits, sourceFor, focusMarkets } from './benefits.mjs';
import {
  page,
  brands,
  e,
  money,
  link,
  links,
  out,
  recharge,
  section,
  table,
  planLink,
  pick,
  select,
  filterTable,
} from './layout.mjs';

export const best = (p, code) => p.quotes.find((q) => !code || q.code === code);
const count = (p) => new Set(p.quotes.map((q) => q.code)).size;
const diff = (q, base) => {
  const pct = Math.round((q.price / base.price - 1) * 1000) / 10;
  return pct === 0 ? '持平' : `${pct < 0 ? '低' : '高'} ${Math.abs(pct)}%`;
};
const price = (q) => (q ? `<b>${money(q.price)}</b><small>${e(q.channel)}</small>` : '无报价');
const hubs = Object.entries(brands).map(([k, b]) => [`/${k}/`, b]);
export const countryPath = (code) => `/country/${code.toLowerCase()}/`;
export const featured = ['PH', 'JP', 'TR', 'US', 'BO', 'SG', 'IN', 'EG', 'MX', 'PK', 'NZ', 'PE'];
export const regionPath = (code) => (featured.includes(code) ? countryPath(code) : `/regions/#${code}`);
const regionLink = (q) => link(regionPath(q.code), q.region);
const countryNav = (regions) => links(featured.map((c) => [countryPath(c), regions.get(c)]));
const sorted = (ps) => [...ps].sort((a, b) => best(a, 'US').price - best(b, 'US').price);
const source = (k) => out(`https://www.hvoyai.com/official-plans/${k}/`, `禾维 AI · ${brands[k]} 价格明细`);
export function subscriptionTable(plans, code = '', compact = false) {
  const rows = plans.map((p) => {
    const us = best(p, 'US'),
      q = best(p, code);
    if (!q) return '';
    return `<tr data-price="${q.price}" data-brand="${p.brand}"><td>${planLink(p)}<small>${count(p)} 个地区</small></td>
    <td class="num"><b>${money(q.price)}</b><small>${e(q.region)} · ${e(q.channel)}</small></td>
    <td class="wide">${e(q.local)}<small>${e(q.tax)}</small></td><td class="wide num">${money(us.price)}<small>${diff(q, us)}</small></td><td>${pick(p)}</td></tr>`;
  });
  const result = table(
    ['产品 / 套餐', code ? '当地月费' : '最低月费', '当地标价', '美国月费 / 价差', '操作'],
    rows,
    'summary',
  );
  return compact
    ? result
    : filterTable(
        result,
        new Set(plans.map((p) => p.brand)).size > 1 ? select('brand', '产品', Object.entries(brands)) : '',
      );
}
function channelTable(items, onePlan = false) {
  const rows = items.map(
    ([p, q]) =>
      `<tr data-price="${q.price}" data-channel="${e(q.channel)}" data-area="${q.code}"><td>${onePlan ? regionLink(q) : link(p.path, p.name)}<small>${out(q.url, q.channel)}</small></td><td>${e(q.local)}<small>${e(q.tax)}</small></td><td class="num"><b>${money(q.price)}</b><small>${diff(q, best(p, 'US'))}</small></td><td class="wide">${e(q.date)}<small>汇率 ${e(q.fx)}</small></td></tr>`,
  );
  const areas = new Map(items.map(([, q]) => [q.code, q.region]));
  const selectors =
    (onePlan
      ? select(
          'area',
          '地区',
          [...areas].sort((a, b) => a[1].localeCompare(b[1], 'zh')),
        )
      : '') +
    select(
      'channel',
      '渠道',
      [...new Set(items.map(([, q]) => q.channel))].map((c) => [c, c]),
    );
  return filterTable(
    table([onePlan ? '地区 / 渠道' : '套餐 / 渠道', '本地月费', '折合 / 较美国', '核验日期'], rows, 'quotes'),
    selectors,
  );
}
function lowTable(plans, limit) {
  const rows = plans.map((p) => {
    const seen = new Set();
    const prices = p.quotes.filter((q) => !seen.has(q.code) && seen.add(q.code)).slice(0, limit);
    return `<tr><td>${planLink(p)}</td>${prices.map((q) => `<td>${regionLink(q)}<small>${money(q.price)} · ${e(q.channel)}</small></td>`).join('')}</tr>`;
  });
  return table(['套餐', ...Array.from({ length: limit }, (_, i) => `第 ${i + 1} 低`)], rows, 'matrix');
}
export function matrix(plans, codes, regions, anchors = false) {
  return table(
    ['地区', ...plans.map((p) => p.name)],
    codes.map(
      (c) =>
        `<tr${anchors ? ` id="${c}"` : ''}><th scope="row">${featured.includes(c) ? link(countryPath(c), regions.get(c)) : e(regions.get(c))}</th>${plans.map((p) => `<td>${price(best(p, c))}</td>`).join('')}</tr>`,
    ),
    'matrix',
  );
}
function planBenefit(key, p) {
  const benefit = benefits[key]?.[p.id];
  if (!benefit) return '';
  return `<p>${e(benefit[0])} ${out(sourceFor(p), '官方权益说明')}</p>`;
}
function guideLinks(key, p) {
  const items =
    key === 'chatgpt'
      ? [
          ['/chatgpt/', 'ChatGPT 套餐与权益'],
          ['/chatgpt/pro/', 'Pro 三档怎么选'],
          ['/compare/chatgpt-go-vs-plus/', 'Go 和 Plus 的区别'],
          ['/compare/chatgpt-plus-vs-pro/', 'Plus 升级到 Pro'],
        ]
      : [
          ['/claude/', 'Claude 套餐与权益'],
          ['/claude/code/', 'Claude Code 订阅与限额'],
          ['/compare/claude-pro-vs-max/', 'Pro 和 Max 的区别'],
          ['/claude/max-20x/', 'Max 20x 更名说明'],
        ];
  return links(items.filter(([href]) => href !== p.path));
}
export function globalPages({ offers, regions, globalDate, fxDate }) {
  const sub = '/subscriptions/',
    area = '/regions/',
    low = '/cheapest/';
  const dateNote = `<p class="note">以有效渠道中较低的当地标价折算，汇率日期 ${e(fxDate)}。${link('/method/', '查看税费、汇率和数据来源')}</p>`;
  page(
    sub,
    sub,
    'ChatGPT、Gemini、Claude 全球订阅价格对比',
    `${offers.length} 个订阅套餐，覆盖 ${regions.size} 个地区。选择套餐查看当地标价、官网和 App Store 报价。`,
    links([...hubs, recharge]) +
      section('全球月费一览', subscriptionTable(offers) + dateNote, [low, '低价排行 →']) +
      section('按地区查询', countryNav(regions), [area, '全部地区 →']),
    globalDate,
  );
  for (const [key, brand] of Object.entries(brands)) {
    const path = `/${key}/`,
      group = sorted(offers.filter((p) => p.brand === key));
    const nav = links([
      [path + 'compare/', '各档月费对比'],
      [path + 'cheapest/', '低价地区排行'],
      [area, '按国家查价'],
    ]);
    const first = group[0],
      q = best(first);
    if (key === 'gemini')
      page(
        path,
        sub,
        `${brand} 订阅价格与购买渠道`,
        `${brand} 共 ${group.length} 档，${first.name} 在${q.region}的月费为 ${money(q.price)}，美国为 ${money(best(first, 'US').price)}。`,
        nav +
          section('选一个套餐查价', subscriptionTable(group, '', true) + dateNote, recharge) +
          section('常查地区月费', matrix(group, featured.slice(0, 7), regions)) +
          source(key),
        globalDate,
        [],
        brand,
      );
    if (key === 'gemini')
      page(
        path + 'compare/',
        sub,
        `${brand} 套餐对比：各档月费与升级差价`,
        `${group.map((p) => p.name.replace(brand + ' ', '')).join('、')} 的美国月费及不同地区价格。升级差价按美国相邻两档月费计算。`,
        section(
          '每月多花多少钱？',
          table(
            ['套餐', '美国月费', '比前一档多付', '最低地区'],
            group.map(
              (p, i) =>
                `<tr><td>${planLink(p)}</td><td>${money(best(p, 'US').price)}</td><td>${i ? money(best(p, 'US').price - best(group[i - 1], 'US').price) : '起步档'}</td><td>${regionLink(best(p))}</td></tr>`,
            ),
            'matrix',
          ),
        ) +
          section('同一地区的各档价格', matrix(group, featured, regions) + dateNote, [
            path + 'cheapest/',
            '查低价地区 →',
          ]),
        globalDate,
        [[path, brand]],
        '套餐对比',
      );
    page(
      path + 'cheapest/',
      low,
      `${brand} 哪个地区最便宜？全球订阅低价区排行`,
      `${brand} 每档取价格最低的五个不同地区。${first.name} 目前收录的最低标价为 ${q.region} ${q.local}。`,
      section('按月费从低到高', lowTable(group, 5) + dateNote, [path, '全部套餐 →']) +
        section('逐档核对渠道', links(group.map((p) => [p.path, p.name])), recharge),
      globalDate,
    );
    for (const p of group) {
      const q = best(p),
        us = best(p, 'US'),
        same = p.quotes.filter((x) => x.code === q.code);
      page(
        p.path,
        sub,
        `${p.name} 订阅价格：全球 ${count(p)} 个地区与渠道对比`,
        `${p.name} 在${q.region}的${q.channel}标价为 ${q.local}，约 ${money(q.price)}/月；美国为 ${money(us.price)}/月。`,
        `<div class="actions">${pick(p)}${link(path + 'compare/', `对比 ${brand} 各档`)}${link(path + 'cheapest/', '低价排行')}</div>` +
          planBenefit(key, p) +
          (p.path === '/claude/ultra/'
            ? `<p>地区价格沿用更名前的档位记录。${link('/claude/max-20x/', '查看变更与官方说明')}</p>`
            : '') +
          section(
            `${q.region}的订阅渠道`,
            `<p>${same.map((x) => `${e(x.channel)} ${e(x.local)}（${money(x.price)}，${e(x.tax)}）`).join('；')}。最低标价与美国相比${diff(q, us)}。</p>`,
          ) +
          section(
            '全球各渠道月费',
            channelTable(
              p.quotes.map((x) => [p, x]),
              true,
            ) + dateNote,
            recharge,
          ) +
          section('同系列其他套餐', links(group.filter((x) => x !== p).map((x) => [x.path, x.name]))) +
          (key === 'gemini' ? '' : section('订阅前先看', guideLinks(key, p))) +
          source(key),
        globalDate,
        [[path, brand]],
        p.name,
      );
    }
  }
  page(
    low,
    low,
    '全球 AI 订阅低价区排行',
    '每个套餐单独排名，同一地区只保留较低报价。可按产品查看前五个地区，或点套餐名核对所有渠道。',
    links(hubs.map(([path, b]) => [path + 'cheapest/', b + ' 低价区'])) +
      section('各套餐月费最低的三个地区', lowTable(offers, 3) + dateNote, recharge) +
      section('常查地区', countryNav(regions)),
    globalDate,
  );
  const codes = [...regions.keys()].sort((a, b) => regions.get(a).localeCompare(regions.get(b), 'zh'));
  page(
    area,
    area,
    `全球 ${regions.size} 个地区的 AI 订阅月费`,
    `按国家和地区查询 ${offers.length} 档订阅。每格显示当地最低人民币月费和对应渠道，缺少有效报价时留空标注。`,
    countryNav(regions) +
      section(
        '地区价格总表',
        `<div class="filters js"><label>查找地区 <input type="search" data-region-search placeholder="例如：日本、JP"></label>${select(
          'regionplan',
          '只看指定套餐',
          offers.map((p, i) => [i + 1, p.name]),
        )}<span role="status"></span></div>${matrix(offers, codes, regions, true)}${dateNote}`,
      ) +
      section('按套餐查看本地货币与税费', links(offers.map((p) => [p.path, p.name]))),
    globalDate,
  );
  for (const code of featured) {
    const name = regions.get(code),
      path = countryPath(code);
    const combos = Object.keys(brands).filter(
      (k) => focusMarkets[k]?.includes(code) || (k === 'gemini' && code === 'PH'),
    );
    for (const product of ['', ...combos]) {
      const list = offers.filter((p) => (!product || product === p.brand) && best(p, code));
      const items = list.flatMap((p) => p.quotes.filter((q) => q.code === code).map((q) => [p, q]));
      const title = `${name}${product ? ' ' + brands[product] : ' AI'} 订阅价格`;
      const cheaper = list.filter((p) => best(p, code).price < best(p, 'US').price - 0.005).length;
      const typical = list.find((p) => p.slug === (product === 'chatgpt' ? 'plus' : 'pro'));
      const channels = typical?.quotes.filter((q) => q.code === code) || [];
      const sample =
        product && channels.length
          ? `${name} ${typical.name}：${channels.map((q) => q.channel + ' ' + q.local).join('，')}。`
          : '';
      const desc =
        sample +
        `${name}共收录 ${list.length} 个套餐、${items.length} 条渠道报价。${code === 'US' ? '美国月费作为其他地区的比价基准。' : `其中 ${cheaper} 档的最低标价折合人民币后低于美国。`}`;
      const children = product
        ? [
            [`/${product}/`, brands[product] + ' 套餐与价格'],
            [`/${product}/cheapest/`, brands[product] + ' 低价区'],
          ]
        : combos.map((k) => [path + k + '/', name + ' ' + brands[k]]);
      page(
        path + (product ? product + '/' : ''),
        area,
        title,
        desc,
        links(children) +
          section('当地最低月费', subscriptionTable(list, code, true)) +
          section('官网和 App Store 的标价', channelTable(items) + dateNote) +
          section(
            '其他地区',
            links(featured.filter((c) => c !== code).map((c) => [countryPath(c), regions.get(c)])),
          ),
        globalDate,
        product ? [[path, name]] : [],
        product ? brands[product] : name,
      );
    }
  }
}
