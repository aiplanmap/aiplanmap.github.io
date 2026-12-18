import assert from 'node:assert/strict';
import { page, e, link, links, out, section, table, brands, money, options, recharge } from './layout.mjs';
import { best, matrix, featured } from './global.mjs';
import { formatQuota } from './coding.mjs';
import { benefits, sourceFor } from './benefits.mjs';

const pairs = [
  ['chatgpt-plus-vs-claude-pro', 'chatgpt-plus-monthly', 'claude-pro-monthly'],
  ['chatgpt-plus-vs-gemini-pro', 'chatgpt-plus-monthly', 'gemini-ai-pro'],
  ['claude-pro-vs-max', 'claude-pro-monthly', 'claude-max-5x-monthly', 'claude-max-20x-monthly'],
  ['chatgpt-plus-vs-pro', 'chatgpt-plus-monthly', 'chatgpt-pro-100', 'chatgpt-pro-200', 'chatgpt-pro-500'],
  ['kimi-vs-minimax', 'kimi-coding-plan-andante', 'minimax-m-plan-go'],
  ['zhipu-vs-kimi', 'zhipu-coding-plan-lite', 'kimi-coding-plan-moderato'],
  ['aliyun-vs-huawei', 'aliyun-bailian-token-plan-lite', 'huawei-token-plan-lite'],
];
function comparisons({ offers, coding, regions, codingDate, globalDate }) {
  const hub = '/compare/';
  const entries = pairs.map(([key, ...ids]) => {
    const list = ids.map((id) => [...offers, ...coding].find((p) => p.id === id));
    assert(list.every(Boolean), `对比套餐需更新：${key}`);
    const domestic = !!list[0].seller;
    const names =
      {
        'chatgpt-plus-vs-pro': 'ChatGPT Plus vs Pro（100 / 200 / 500）',
        'claude-pro-vs-max': 'Claude Pro vs Max 5x vs Ultra',
      }[key] || list.map((p) => p.title).join(' vs ');
    const path = hub + key + '/';
    const prices = list.map((p) => (domestic ? p.fee : best(p, 'US').price));
    const delta = Math.max(...prices) - Math.min(...prices);
    const desc = `${names}，${domestic ? '正常' : '美国'}月费分别为 ${prices.map(money).join('、')}，相差 ${money(delta)}。`;
    const rows = domestic
      ? [
          ['产品类型', (p) => e(p.type)],
          ['月费', (p) => money(p.fee)],
          ['状态', (p) => e(p.status)],
          ['额度窗口', formatQuota],
          ['支持模型', (p) => e(p.models.join('、') || '未列明')],
          ['核验日期', (p) => e(p.date)],
          ['查证', (p) => out(p.url, '厂商资料')],
        ]
      : [
          ['美国月费', (p) => money(best(p, 'US').price)],
          ['最低标价', (p) => money(best(p).price)],
          ['低价地区', (p) => e(best(p).region)],
          ['渠道', (p) => e(best(p).channel)],
          ['覆盖地区数', (p) => new Set(p.quotes.map((q) => q.code)).size],
        ];
    const covered = !domestic && list.every((p) => benefits[p.brand]?.[p.id]);
    if (covered)
      rows.push(
        ['使用权益', (p) => e(benefits[p.brand][p.id][0])],
        ['官网资料', (p) => out(sourceFor(p), p.name)],
      );
    const comparison =
      table(
        ['对比项', ...list.map((p) => p.title)],
        rows.map(
          ([name, fn]) =>
            `<tr><th scope="row">${name}</th>${list.map((p) => `<td>${fn(p)}</td>`).join('')}</tr>`,
        ),
        'matrix',
      ) + links(list.map((p) => [p.path, p.title + ' 详情']));
    const reading = {
      'claude-pro-vs-max': `<p>只需要 Claude Code 时，Pro 已经包含这项功能。经常触及 5 小时或周限额再比较 Max。Ultra 免除 5 小时限制需要账户经过验证，仍受周限额约束。${link('/claude/code/', '查看 Claude Code 额度规则')}</p>`,
      'chatgpt-plus-vs-pro': `<p>Plus 适合需要高级推理或文件分析的人。只有当现有额度妨碍工作，或确实需要 Pro 模型时，才值得比较更高档位。${link('/chatgpt/pro/', '查看三档 Pro 的 Ultrafast 区别')}</p>`,
      'chatgpt-plus-vs-claude-pro': `<p>月费相同时，重点看使用场景和账期。ChatGPT Plus 不支持年付；Claude Pro 美国官网年付 $200，比连续订阅 12 个月少 $40。两者都不附送每月 API 额度。${link('/claude/', '查看 Claude 年付规则')}</p>`,
    };
    const extra = domestic
      ? `<p>各家额度计量方式不同，按每月使用的模型与窗口分别核对。核验时售罄的档位只作价格参考。</p>`
      : section('同一地区的月费', matrix(list, featured, regions));
    page(
      path,
      hub,
      names + ' 价格对比',
      desc,
      comparison +
        (reading[key] || '') +
        extra +
        section(
          '换一组套餐',
          links([
            [hub, '自选套餐对比'],
            [domestic ? '/plan/' : '/subscriptions/', '全部套餐'],
          ]),
        ),
      domestic ? codingDate : globalDate,
    );
    return [path, names];
  });
  const choices = options([...regions].map(([k, v]) => [k, v]));
  const form = `<form class="js chooser" id="compare"><div class="filters"><label>套餐类别<select name="kind"><option value="global">全球订阅</option><option value="coding">国内编程套餐</option></select></label><label>地区<select name="country">${options([['', '各地最低价']])}${choices}</select></label></div>
  <div class="slots">${[1, 2, 3].map((i) => `<label>套餐 ${i}<select name="item"></select></label>`).join('')}</div>
  <div class="actions"><button type="button" data-copy>复制对比链接</button><button type="reset">重置</button><span role="status"></span></div></form><div id="comparison"></div>`;
  page(
    hub,
    hub,
    'AI 套餐对比',
    '选择两到三个同类套餐并排查看。全球订阅可按同一地区比较，编程套餐分别列出月费、额度和模型。',
    form +
      section(
        '常用订阅对比',
        links([
          ...entries.slice(0, 4),
          ['/compare/chatgpt-go-vs-plus/', 'ChatGPT Go vs Plus'],
          ['/compare/chatgpt-free-vs-plus/', 'ChatGPT Free vs Plus'],
          ['/compare/claude-free-vs-pro/', 'Claude Free vs Pro'],
        ]),
      ) +
      section('国内编程套餐对比', links(entries.slice(4))) +
      section(
        '从价格表挑选',
        links([
          ['/subscriptions/', '全部全球订阅'],
          ['/plan/', '全部编程套餐'],
        ]),
      ),
    codingDate,
  );
  return entries;
}
export function tools(data) {
  const { globalDate, codingDate, relayDate, fxDate } = data;
  comparisons(data);
  page(
    '/method/',
    '/method/',
    '数据来源与价格说明',
    'AIPlanMap 整理禾维 AI 的公开报价。订阅按当地标价折算，编程套餐将优惠和正常月费分开。',
    section(
      '美元比价与国家价格指数',
      `<p>首页和价格趋势使用美元。官网、App Store 各自匹配同一汇率日的美元报价；无匹配则不参与美元比较。年付除以 12，周付按周展示。比价金额采用数据源提供的税费调整金额，可能与原币标价折算不同。${link('/price-index/', '查看指数样本与方法')}</p>`,
    ) +
      section(
        '人民币标价参考页',
        `<p>价格核验日期 ${e(globalDate)}，汇率日期 ${e(fxDate)}。当地月度标价乘以对应人民币汇率，保留原始含税状态。比较前不四舍五入，展示至分。同一地区取官网和 App Store 中较低的有效标价。</p><p>报价不代表当地账户、支付方式或跨区购买资格。税费、发卡行汇率和结算价可能不同。本次未纳入 ${data.excluded} 条已过期、不可用或不参与比价的记录。</p><div class="links">${Object.entries(
          brands,
        )
          .map(([k, b]) => out(`https://www.hvoyai.com/official-plans/${k}/`, b + ' 价格资料'))
          .join('')}</div>`,
      ) +
      section(
        '国内编程套餐',
        `<p>汇总日期 ${codingDate}。只收录人民币标价、面向个人且未标记停售的档位。各档上次核验日期和库存状态分别展示。首月价不代替正常月费；售罄或暂停新购的档位仅供历史参考。</p><p>推算额度标为「估算」。5 小时、每周、每月额度不能相加，积分和请求数也不等同于 Token。</p>${out('https://www.hvoyai.com/coding-plans/', '编程套餐资料')}`,
      ) +
      section(
        '按量报价',
        `<p>参考 ${relayDate} 的模型中转报价。只匹配同一模型，取每条报价输入价和输出价的平均数，再取中位数。实际输入输出比例、缓存和计费规则不同，费用也会变化。</p>${out('https://www.hvoyai.com/leaderboard/', '模型报价资料')}`,
      ) +
      '<p>AIPlanMap 独立整理价格，不销售账号，与产品厂商无隶属关系。品牌标识来自 LobeHub Icons。</p>',
    codingDate,
  );
}
