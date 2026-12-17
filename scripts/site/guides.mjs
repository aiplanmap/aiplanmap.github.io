import assert from 'node:assert/strict';
import { extraTopics } from './guide-topics.mjs';
import { page, brands, e, link, links, out, section, table, money, options, pick, recharge } from './layout.mjs';
import { advice, benefits, faq, reviewed, sources, focusMarkets } from './benefits.mjs';

const usd = (n) => '$' + n.toFixed(2);
const web = (p) => p.quotes.find((q) => q.code === 'US' && q.channel === '官网');
function localUSD(q) {
  const amount = Number(q.local.slice(4).replaceAll(',', ''));
  assert(q.local.startsWith('USD ') && Number.isFinite(amount) && amount > 0, `Invalid USD price: ${q.local}`);
  return amount;
}
const sticker = (p) => localUSD(web(p));

// Markets can refresh on different days. USD/CNY is shared by FX day and channel,
// not by plan. Prefer a large sticker to minimize rounding in the CNY amount.
const rateKey = (q) => `${q.fx}:${q.channel}`;
function usdReferences(offers) {
  const refs = new Map();
  for (const plan of offers) {
    for (const q of plan.quotes) {
      if (!q.local.startsWith('USD ')) continue;
      assert(Number.isFinite(q.price) && q.price > 0);
      const key = rateKey(q);
      if (q.price > (refs.get(key)?.price ?? 0)) refs.set(key, q);
    }
  }
  return refs;
}
function dollarQuotes(plan, refs) {
  return plan.quotes
    .map((q) => {
      if (q.local.startsWith('USD ')) return { ...q, usd: localUSD(q) };
      const ref = plan.quotes.find((x) => x.code === 'US' && x.channel === q.channel && x.fx === q.fx)
        ?? refs.get(rateKey(q));
      if (!ref) return { ...q, usd: null };
      const value = (q.price * localUSD(ref)) / ref.price;
      assert(Number.isFinite(value) && value > 0);
      return { ...q, usd: value };
    })
    .sort((a, b) => (a.usd ?? Infinity) - (b.usd ?? Infinity));
}
const dollarPrice = (q) => q.usd === null ? 'USD unavailable' : usd(q.usd);
function fxNote(plans) {
  return plans.some((p) => p.quotes.some((q) => q.usd === null))
    ? '<p class="note">Quotes without a same-day USD rate for their channel show local prices only and are excluded from USD comparisons.</p>'
    : '';
}
const inMarket = (name) =>
  ['United States', 'Philippines', 'United Kingdom', 'Netherlands', 'United Arab Emirates'].includes(name)
    ? 'the ' + name
    : name;
const channel = (q) => (q.channel === '官网' ? 'Web' : 'App Store');
const tax = { 未含税: 'Tax excluded', 含税: 'Tax included', 税费未说明: 'Tax not specified' };
const english = (path) => '/en' + path;
const guided = ['chatgpt', 'claude'];
const planCodes = (plans) => [...new Set(plans.flatMap((p) => p.quotes.map((q) => q.code)))];
const topics = {
  chatgpt: [
    ['/chatgpt/pro/', 'Pro 三档怎么选', 'Pro tiers'],
    ['/compare/chatgpt-free-vs-plus/', 'Free 和 Plus', 'Free vs Plus'],
    ['/compare/chatgpt-go-vs-plus/', 'Go 和 Plus', 'Go vs Plus'],
    ['/compare/chatgpt-plus-vs-pro/', 'Plus 和 Pro', 'Plus vs Pro'],
  ],
  claude: [
    ['/claude/code/', 'Claude Code 额度', 'Claude Code limits'],
    ['/compare/claude-free-vs-pro/', 'Free 和 Pro', 'Free vs Pro'],
    ['/compare/claude-pro-vs-max/', 'Pro、Max 和 Ultra', 'Pro vs Max vs Ultra'],
    ['/claude/max-20x/', 'Max 20x 更名', 'Max 20x changes'],
  ],
};
const pairs = [
  [
    'chatgpt-free-vs-plus',
    'chatgpt',
    'Free vs Plus',
    ['free', 'plus'],
    '只偶尔查资料、上传少量文件，可以先用 Free。需要高峰期优先访问或经常做多步推理，再考虑 Plus。',
    'Start with Free for occasional searches and file uploads. Plus is worth considering if busy periods or reasoning limits disrupt recurring work.',
  ],
  [
    'chatgpt-go-vs-plus',
    'chatgpt',
    'Go vs Plus',
    ['go', 'plus'],
    '只为增加上传和图片次数，先看 Go；如果经常需要高级推理或深度研究，再比较 Plus 的差价。',
    'Go is the lower-cost option for more uploads and image creation. Compare the extra cost of Plus if advanced reasoning or deep research is central to your work.',
  ],
  [
    'claude-free-vs-pro',
    'claude',
    'Free vs Pro',
    ['free', 'pro'],
    '只用网页聊天，可以先试 Free。要在终端使用订阅内的 Claude Code，Pro 是最低付费档。',
    'Free covers occasional chat. Pro is the lowest personal subscription that includes Claude Code in the terminal.',
  ],
  [
    'chatgpt-plus-vs-pro',
    'chatgpt',
    'Plus vs Pro',
    ['plus', 'pro-100', 'pro-200', 'pro-500'],
    '',
    'Consider Pro if you regularly reach Plus limits. The three Pro tiers differ in included usage and Ultrafast access, not just price.',
  ],
  [
    'claude-pro-vs-max',
    'claude',
    'Pro vs Max vs Ultra',
    ['pro', 'max-5x', 'max-20x'],
    '',
    'All three plans include Claude Code. Max increases both usage windows. Ultra removes the five-hour limit only for verified accounts.',
  ],
];
function facts(rows) {
  return `<dl>${rows.map(([question, answer]) => `<div><dt>${e(question)}</dt><dd>${e(answer)}</dd></div>`).join('')}</dl>`;
}
function citations(key, en) {
  const title = en ? 'Official plan details' : '官方资料与核验日期';
  const notes = en
    ? `Features checked ${reviewed}. Regional prices are independent observations, not a guarantee of purchase eligibility.`
    : `权益核验于 ${reviewed}。地区价格单独采集，低价地区不代表你的账户可以在当地购买。`;
  return section(
    title,
    `<p>${notes}</p><div class="links">${Object.entries(sources[key])
      .map(([label, url]) => out(url, label))
      .join('')}</div>`,
  );
}
function topicLinks(key, en, current) {
  const hub = `/${key}/`;
  return links(
    [
      [hub + 'compare/', '各档月费与升级差价', 'Compare all plans'],
      [hub + 'cheapest/', '低价区排行', 'Cheapest countries'],
      ...topics[key],
    ]
      .filter(
        ([path]) =>
          current !== path &&
          (current !== hub || (!path.startsWith(hub + 'compare/') && !path.startsWith(hub + 'cheapest/'))),
      )
      .map(([path, zh, text]) => [en ? english(path) : path, en ? text : zh]),
  );
}
function featureTable(key, list, en) {
  const headers = en
    ? ['Personal plan', 'US web / month', 'What changes']
    : ['个人套餐', '美国官网月费', '主要权益和限制'];
  return table(
    headers,
    list.map((p) => {
      const free = p === 'free';
      const title = free
        ? 'Free'
        : link(en ? english(p.path) : p.path, p.name.replace(brands[key] + ' ', ''));
      const feature = benefits[key][free ? 'free' : p.id];
      assert(feature, `请先核验新增档位的官方权益：${p.id}`);
      return `<tr><th scope="row">${title}${!en && !free ? `<div>${pick(p)}</div>` : ''}</th><td><b>${usd(free ? 0 : sticker(p))}</b>${en || free ? '' : `<small>约 ${money(web(p).price)}</small>`}</td><td>${e(feature[Number(en)])}</td></tr>`;
    }),
    'benefits',
  );
}
function marketPath(key, code) {
  return `/country/${code.toLowerCase()}/${key}/`;
}
function pricesByCountry(list, en, all = true) {
  const names = new Map(list.flatMap((p) => p.quotes.map((q) => [q.code, en ? q.en : q.region])));
  // Map preserves first occurrence: the first plan's quotes are already sorted
  // by converted price, followed by regions available only on other plans.
  const ordered = all
    ? [...names.keys()]
    : ['US', 'PH', 'JP', 'TR', 'IN', 'SG', 'PK', 'NZ', 'MX', 'EG'].filter((code) => names.has(code));
  const codes = ordered.slice().sort((a, b) => names.get(a).localeCompare(names.get(b), en ? 'en' : 'zh'));
  const key = list[0].brand;
  const markets =
    all && list.every((p) => p.brand === key)
      ? links(focusMarkets[key].map((code) => [(en ? '/en' : '') + marketPath(key, code), names.get(code)]))
      : '';
  const control = all
    ? `<div class="filters js"><label>${en ? 'Country or region' : '国家或地区'}<select data-market>${options([['', en ? 'All regions' : '全部地区'], ...codes.map((c) => [c, names.get(c)])])}</select></label><span role="status"></span></div>`
    : '';
  return (
    markets +
    `<div data-markets>${control}` +
    table(
      [en ? 'Region' : '地区', ...list.map((p) => p.name)],
      ordered.map(
        (code) =>
          `<tr data-code="${code}"><th scope="row">${e(names.get(code))}</th>${list
            .map((p) => {
              const q = p.quotes.find((x) => x.code === code);
              if (!q) return '<td>—</td>';
              const value = en ? q.usd : q.price;
              const attr = all && value !== null ? ` data-price="${value}"` : '';
              return `<td${attr}>${link(en ? english(p.path) : p.path, en ? dollarPrice(q) : money(value))}<small>${e(en ? channel(q) : q.channel)} · ${e(q.local)}</small></td>`;
            })
            .join('')}</tr>`,
      ),
      all ? 'matrix sortable-prices' : 'matrix',
    ) +
    '</div>' +
    (en ? fxNote(list) : '')
  );
}
function upgrade(group, en) {
  const rows = group.map((p, i) => {
    const cost = sticker(p),
      delta = cost - (i ? sticker(group[i - 1]) : 0);
    return `<tr><th scope="row">${link(en ? english(p.path) : p.path, p.name)}</th><td>${usd(cost)}</td><td>+${usd(delta)}</td><td>${usd(12 * delta)}</td></tr>`;
  });
  return (
    table(
      en
        ? ['Plan', 'US monthly', 'Extra per month', 'Extra for 12 months']
        : ['升级到', '美国官网月费', '每月多付', '连续 12 个月多付'],
      rows,
      'matrix',
    ) +
    `<p class="note">${en ? 'Compared with the preceding tier, starting from Free. Twelve months at monthly rates, not a prepaid annual offer.' : '从 Free 开始，逐行与上一档比较。按月付价格连续续费 12 个月，不含年付优惠。'}</p>`
  );
}
function example(key, group, en) {
  const plan = group.find((p) => p.slug === (key === 'chatgpt' ? 'plus' : 'max-5x'));
  const code = key === 'chatgpt' ? 'PH' : 'US';
  const quotes = plan.quotes.filter((q) => q.code === code);
  if (quotes.length < 2 || quotes.some((q) => q.usd === null)) return '';
  const cost = (q) => (en ? usd(q.usd) : money(q.price));
  const where = en ? quotes[0].en : quotes[0].region;
  const text = quotes
    .map(
      (q) =>
        `${e(en ? channel(q) : q.channel)} ${e(q.local)}${en && q.local.startsWith('USD ') ? '' : ` (${cost(q)})`}`,
    )
    .join(en ? ' vs. ' : '，');
  const delta = en ? usd(quotes.at(-1).usd - quotes[0].usd) : money(quotes.at(-1).price - quotes[0].price);
  return section(
    en
      ? `Web vs App Store: ${plan.name} in ${inMarket(where)}`
      : `官网和 App Store 价格一样吗？以${where} ${plan.name} 为例`,
    `<p>${text}${en ? `. The monthly gap is about ${delta}. Compare the same billing country before switching channels.` : `。按标价折算，每月相差约 ${delta}。先核对同一地区的两个渠道，再确认税费和续费价格。`}</p>`,
    [en ? english(plan.path) : plan.path, en ? 'All channel prices →' : '各渠道完整报价 →'],
  );
}
function hub(key, group, en, date) {
  const gpt = key === 'chatgpt',
    brand = brands[key],
    base = `/${key}/`,
    path = en ? english(base) : base;
  const names = gpt ? 'Free, Go, Plus & Pro' : 'Free, Pro, Max & Ultra';
  const title = en
    ? `${brand} Plans & Pricing: ${names}`
    : gpt
      ? 'ChatGPT 套餐价格与订阅指南：Free、Go、Plus、Pro'
      : 'Claude 套餐价格与订阅指南：Free、Pro、Max、Ultra';
  const desc = en
    ? `Compare ${brand} subscription plans, US web prices and local monthly costs in ${planCodes(group).length} regions. ${gpt ? 'See which tier adds reasoning tools and how the three Pro options differ.' : 'Check Claude Code access, weekly limits and the change from Max 20x to Ultra.'}`
    : gpt
      ? 'ChatGPT 个人会员有 Free、Go、Plus 和 Pro。Pro 分为三档。先比较美国官网月费与权益，再查你所在地区的订阅价格。'
      : 'Claude Pro、Max 和 Ultra 都包含 Claude Code。选套餐时，先分清每 5 小时用量、每周上限和 API 抵扣，再比较价差。';
  const shortcuts = links([
    [path + 'compare/', en ? 'Compare prices' : '升级差价'],
    [path + 'cheapest/', en ? 'Lowest prices' : '低价区'],
    ['#by-country', en ? 'Find my country' : '直接查所在地区'],
    ['#upgrade', en ? 'Upgrade calculator' : '升级计算器'],
  ]);
  const details = section(
    en ? 'Which plan should I choose?' : `${brand} 套餐怎么选？`,
    facts(advice(key, en)),
  );
  const faqBlock = section(
    en ? 'Subscription and billing questions' : '订阅、续费和用量常见问题',
    facts(faq(key, en)),
  );
  const foot = `<p class="note">${en ? 'Lowest listed channel in each market. USD estimates use the matching channel’s US dollar exchange rate. Taxes and purchase eligibility vary.' : `每个地区取有效渠道中的较低标价，折合人民币。${link('/method/', '价格口径与税费说明')}`}</p>`;
  page(
    path,
    en ? path : '/subscriptions/',
    title,
    desc,
    shortcuts +
      section(
        en ? 'Monthly prices and included features' : `${brand} Plans：月费与权益对比`,
        featureTable(key, ['free', ...group], en),
      ) +
      topicLinks(key, en, base) +
      details +
      '<div id="by-country"></div>' +
      section(
        en ? `${brand} prices by country` : `${brand} 全球价格对比：${planCodes(group).length} 个地区`,
        pricesByCountry(group, en) + foot,
        en ? null : recharge,
      ) +
      example(key, group, en) +
      '<div id="upgrade"></div>' +
      section(en ? 'How much would an upgrade cost?' : '升级套餐要多花多少钱？', estimator(group, en), [
        path + 'compare/',
        en ? 'See all upgrade costs →' : '查看各档差价 →',
      ]) +
      faqBlock +
      citations(key, en),
    date,
    [],
    brand,
  );
  page(
    path + 'compare/',
    path,
    en ? `${brand} plan comparison: monthly upgrade costs` : `${brand} 套餐对比：各档月费与升级差价`,
    en
      ? `See how much more each ${brand} plan costs than the previous tier, then calculate an upgrade for your own billing period.`
      : `从免费版开始，比较 ${brand} 各档的月费和升级成本。可跳过中间档位，按实际使用月数计算预算。`,
    section(en ? 'What does the next tier cost?' : '升一档要多花多少钱？', upgrade(group, en)) +
      section(en ? 'Calculate your upgrade' : '升级差价计算器', estimator(group, en)) +
      section(en ? 'Compare the same markets' : '同一地区的各档月费', pricesByCountry(group, en, false), [
        path,
        en ? 'All prices and benefits →' : '查看全部地区与权益 →',
      ]) +
      topicLinks(key, en, base + 'compare/'),
    date,
    [],
    en ? 'Plan comparison' : '套餐对比',
  );
}
function estimator(group, en) {
  const choices = options([[0, 'Free'], ...group.map((p) => [sticker(p), p.name])]);
  return `<form class="js filters" data-upgrade><label>${en ? 'Current' : '当前档位'}<select name="from">${choices}</select></label><label>${en ? 'New plan' : '目标档位'}<select name="to">${choices}</select></label><label>${en ? 'Months' : '使用月数'}<input type="number" min="1" max="120" value="12" name="months" required></label><output aria-live="polite"></output></form><p>${en ? 'Uses US web prices before tax. Excludes prorated charges, discounts and annual billing.' : '按美国官网标价计算，不含税费、按天补差、促销和年付折扣。'}</p>`;
}
function englishPrices(key, group, date) {
  const brand = brands[key],
    base = `/en/${key}/`;
  const footer = `<p class="note">Prices checked ${date}. Non-USD prices are converted through CNY using the same channel’s USD exchange rate. Local taxes and eligibility can differ.</p>` + fxNote(group);
  for (const p of group) {
    const low = p.quotes[0],
      regions = new Map(p.quotes.map((q) => [q.code, q.en]));
    const sorted = [...regions].sort((a, b) => a[1].localeCompare(b[1], 'en'));
    const control = `<div class="filters js"><label>Region<select data-market>${options([['', 'All regions'], ...sorted])}</select></label><label>Channel<select data-store>${options([['', 'All channels'], ...[...new Set(p.quotes.map(channel))].map((v) => [v, v])])}</select></label><span role="status"></span></div>`;
    const prices = table(
      ['Country / channel', 'Local price', 'USD / month', 'Checked'],
      p.quotes.map(
        (q) =>
          `<tr data-code="${q.code}" data-store="${channel(q)}"><td>${e(q.en)}<small>${out(q.url, channel(q))}</small></td><td>${e(q.local)}<small>${e(tax[q.tax])}</small></td><td><b>${dollarPrice(q)}</b></td><td>${e(q.date)}</td></tr>`,
      ),
      'matrix',
    );
    page(
      english(p.path),
      base,
      `${p.name} price by country: ${regions.size} regions`,
      `${p.name} costs ${usd(sticker(p))} a month on the US website. The lowest listed price is ${low.local} in ${inMarket(low.en)} (${usd(low.usd)} via ${channel(low)}).`,
      `<p>${e(benefits[key][p.id][1])}</p>` +
        topicLinks(key, true) +
        section(
          'Monthly prices by region and channel',
          `<div data-markets>${control}${prices}</div>${footer}`,
        ) +
        section('Other plans', links(group.filter((x) => x !== p).map((x) => [english(x.path), x.name]))) +
        citations(key, true),
      date,
      [],
      p.name,
    );
  }
  for (const code of focusMarkets[key]) {
    const local = group.flatMap((p) => p.quotes.filter((q) => q.code === code).map((q) => [p, q]));
    const name = local[0][1].en;
    const primary = group.find((p) => p.slug === (key === 'chatgpt' ? 'plus' : 'pro'));
    const picks = primary.quotes.filter((q) => q.code === code);
    const desc = `${primary.name} in ${inMarket(name)}: ${picks.map((q) => `${q.local} (${channel(q)})`).join(' vs ')}. Compare local billing currencies and the equivalent US dollar cost across ${group.length} tiers.`;
    const detail = table(
      ['Subscription', 'Channel', 'Local price', 'USD / month', 'Tax'],
      local.map(
        ([p, q]) =>
          `<tr><th scope="row">${link(english(p.path), p.name)}</th><td>${out(q.url, channel(q))}</td><td>${e(q.local)}</td><td>${dollarPrice(q)}</td><td>${e(tax[q.tax])}</td></tr>`,
      ),
      'matrix',
    );
    const savings = group
      .map((p) => {
        const quotes = p.quotes.filter((q) => q.code === code);
        if (quotes.length < 2 || quotes.some((q) => q.usd === null)) return '';
        const diff = quotes.at(-1).usd - quotes[0].usd;
        return `<tr><th scope="row">${e(p.name)}</th><td>${diff < 0.005 ? 'Same to the cent' : channel(quotes[0])}</td><td>${usd(diff)}</td></tr>`;
      })
      .join('');
    page(
      english(marketPath(key, code)),
      base,
      `${brand} prices in ${inMarket(name)}: web vs App Store`,
      desc,
      detail +
        footer +
        (savings
          ? section(
              'Monthly difference between channels',
              table(['Plan', 'Lower price', 'Difference'], [savings], 'matrix'),
            )
          : '') +
        links([
          [base, brand + ' plans'],
          [base + 'cheapest/', 'Compare other countries'],
        ]),
      date,
      [],
      name,
    );
  }
  const ranks = group.map((p) => {
    const seen = new Set();
    const top = p.quotes.filter((q) => q.usd !== null && !seen.has(q.code) && seen.add(q.code)).slice(0, 5);
    return `<tr><td>${link(english(p.path), p.name)}</td>${top.map((q) => `<td>${e(q.en)}<small>${dollarPrice(q)} · ${channel(q)}</small></td>`).join('')}</tr>`;
  });
  page(
    base + 'cheapest/',
    base,
    `Cheapest countries for ${brand} subscriptions`,
    `Compare the five lowest-priced markets for each ${brand} subscription. Each country appears once per plan at its cheaper available channel.`,
    table(['Plan', '1st', '2nd', '3rd', '4th', '5th'], ranks, 'matrix') +
      footer +
      topicLinks(key, true, `/${key}/cheapest/`),
    date,
  );
}
export function guides({ offers, globalDate }) {
  const groups = {},
    original = {};
  const refs = usdReferences(offers);
  for (const key of guided) {
    const group = offers.filter((p) => p.brand === key).sort((a, b) => sticker(a) - sticker(b));
    original[key] = group;
    groups[key] = group.map((p) => ({ ...p, quotes: dollarQuotes(p, refs) }));
    hub(key, group, false, globalDate);
    hub(key, groups[key], true, globalDate);
    englishPrices(key, groups[key], globalDate);
  }
  for (const en of [false, true]) {
    extraTopics({
      groups: en ? groups : original,
      en,
      date: globalDate,
      featureTable,
      pricesByCountry,
      topicLinks,
      citations,
      sticker,
      usd,
      pairs,
    });
  }
}
