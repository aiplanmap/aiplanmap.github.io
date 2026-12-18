import assert from 'node:assert/strict';
import { page, e, link, links, out, section, table, brands, money } from './layout.mjs';
import { best, matrix, featured } from './global.mjs';
import { benefits, sourceFor } from './benefits.mjs';

const pairs = [
  ['chatgpt-plus-vs-claude-pro', 'chatgpt-plus-monthly', 'claude-pro-monthly'],
  ['chatgpt-plus-vs-gemini-pro', 'chatgpt-plus-monthly', 'gemini-ai-pro'],
  ['claude-pro-vs-max', 'claude-pro-monthly', 'claude-max-5x-monthly', 'claude-max-20x-monthly'],
  ['chatgpt-plus-vs-pro', 'chatgpt-plus-monthly', 'chatgpt-pro-100', 'chatgpt-pro-200', 'chatgpt-pro-500'],
];
function comparisons({ offers, regions, globalDate }) {
  const hub = '/compare/';
  pairs.forEach(([key, ...ids]) => {
    const list = ids.map((id) => offers.find((p) => p.id === id));
    assert(list.every(Boolean), `对比套餐需更新：${key}`);
    const names =
      {
        'chatgpt-plus-vs-pro': 'ChatGPT Plus vs Pro（100 / 200 / 500）',
        'claude-pro-vs-max': 'Claude Pro vs Max 5x vs Ultra',
      }[key] || list.map((p) => p.title).join(' vs ');
    const path = hub + key + '/';
    const prices = list.map((p) => best(p, 'US').price);
    const delta = Math.max(...prices) - Math.min(...prices);
    const desc = `${names}，美国月费分别为 ${prices.map(money).join('、')}，相差 ${money(delta)}。`;
    const rows = [
      ['美国月费', (p) => money(best(p, 'US').price)],
      ['最低标价', (p) => money(best(p).price)],
      ['低价地区', (p) => e(best(p).region)],
      ['渠道', (p) => e(best(p).channel)],
      ['覆盖地区数', (p) => new Set(p.quotes.map((q) => q.code)).size],
    ];
    const covered = list.every((p) => benefits[p.brand]?.[p.id]);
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
    const extra = section('同一地区的月费', matrix(list, featured, regions));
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
            ['/subscriptions/', '人民币标价'],
          ]),
        ),
      globalDate,
    );
  });
}
export function tools(data) {
  const { globalDate, fxDate } = data;
  comparisons(data);
  page(
    '/method/',
    '/method/',
    '数据来源与价格说明',
    'AIPlanMap 整理禾维 AI 的公开报价。查看美元比价、计费周期、汇率与国家价格指数的计算方法。',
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
      '<p>AIPlanMap 独立整理价格，不销售账号，与产品厂商无隶属关系。品牌标识来自 LobeHub Icons。</p>',
    globalDate,
  );
}
