import {
  page,
  e,
  money,
  link,
  links,
  out,
  section,
  table,
  pick,
  select,
  filterTable,
  options,
} from './layout.mjs';

export const sellerPath = (key) => `/plan/${key.replaceAll('_', '-')}/`;
const categories = [
  ['/plan/coding-plan/', 'Coding Plan'],
  ['/plan/token-plan/', 'Token Plan'],
];
export const formatQuota = (p) => p.quotas.map(e).join('<br>') || '未公开';
const cost = (p) =>
  p.limit && p.fee > 0 ? `¥${(p.fee / p.limit).toFixed(4)}${p.estimated ? '（估算）' : ''}` : '不折算';
const intro = (p) => (p.intro == null ? '' : `<small>首月 ${money(p.intro)}</small>`);
const choices = (values) => [...new Set(values)].sort((a, b) => a.localeCompare(b, 'zh')).map((v) => [v, v]);
export function codingTable(plans, compact = false) {
  const rows = plans.map(
    (
      p,
    ) => `<tr data-price="${p.fee ?? ''}" data-seller="${e(p.seller)}" data-type="${e(p.type)}" data-model="${e(JSON.stringify(p.models))}" data-status="${p.extra ? '加量包' : e(p.status)}">
    <td>${link(p.path, p.title, 'name')}<small>${e(p.type)} · ${p.extra ? '加量包 · ' : ''}${e(p.status)}</small><small class="mobile">核验 ${e(p.date)}</small></td>
    <td class="num"><b>${money(p.fee)}</b>${intro(p)}</td><td class="wide">${e(p.quotas[0] || '未公开')}<small>${p.quotas.length > 1 ? '另有 ' + (p.quotas.length - 1) + ' 条额度说明' : ''}</small></td>
    <td class="wide">${e(p.models[0] || '未列明')}<small>${p.models.length > 1 ? `等 ${p.models.length} 个模型` : ''}</small></td><td class="wide">${e(p.date)}</td><td>${pick(p)}</td></tr>`,
  );
  const sheet = table(
    ['厂商 / 档位', '月费', '额度示例', '支持模型', '核验日期', '操作'],
    rows,
    'summary coding',
  );
  if (compact) return sheet;
  const selectors =
    select('seller', '厂商', choices(plans.map((p) => p.seller))) +
    select('type', '类型', choices(plans.map((p) => p.type))) +
    select('budget', '预算', [
      [50, '50 元以内'],
      [100, '100 元以内'],
      [200, '200 元以内'],
      [500, '500 元以内'],
    ]) +
    select('model', '模型', choices(plans.flatMap((p) => p.models))) +
    select('status', '状态', choices(plans.map((p) => (p.extra ? '加量包' : p.status))));
  return filterTable(sheet, selectors);
}
const note =
  '<p class="note">正常月费不含首月折扣。状态和价格以各档核验日为准；售罄、暂停新购及加量包单独标示。</p>';
function calculator(plans, relayDate) {
  const eligible = plans.filter((p) => !p.extra && p.fee > 0);
  const form = eligible.length
    ? `<form class="calculator js" data-calculator>
    <label>编程套餐<select name="plan">${options(eligible.map((p) => [p.id, `${p.title} · ${p.type} · ${money(p.fee)}`]))}</select></label>
    <label>每月用量（百万 Token）<input type="number" required min="0.001" max="1000000" step="any" name="usage" value="10"></label>
    <label>API 模型<select name="rate"></select></label>
    <label>API 每百万 Token 单价（元）<input type="number" min="0" max="10000000" step="any" name="custom" placeholder="可输入自有报价"></label>
    <output aria-live="polite"></output></form>`
    : '<p>仅收录免费档位，不按付费套餐计算成本。</p>';
  return `${form}<p>月费 ÷ 实际月用量为每百万 Token 成本。只计算正常月费；未公开月度 Token 上限的档位无法判断用量是否够用。请求数、积分和短期限额不折算成月额度。</p>
  <p>API 参考价取 ${e(relayDate)} 禾维 AI 同模型中转报价的中位数，假设输入、输出各占一半。无匹配报价时可自行填写单价。</p>`;
}
function costs(plans) {
  return table(
    ['套餐', '月费', '月度 Token 额度', '用满时每百万 Token'],
    plans.map(
      (p) =>
        `<tr><td>${link(p.path, p.title)}<small>${e(p.type)} · ${e(p.status)}</small></td><td>${money(p.fee)}</td><td>${p.limit ? `${p.limit}M${p.estimated ? '（估算）' : ''}` : '无固定数值'}</td><td>${cost(p)}</td></tr>`,
    ),
    'matrix',
  );
}
export function codingPages({ coding, sellers, codingDate, relayDate }) {
  const hub = '/plan/',
    calc = '/calculator/';
  const sellersNav = links([...sellers].map(([k, s]) => [sellerPath(k), s]));
  for (const [path, name] of [[hub, '国内 AI 编程套餐'], ...categories]) {
    const plans = coding.filter((p) => path === hub || p.type.endsWith(name));
    const display = name === '国内 AI 编程套餐' ? name : name + ' 国内套餐';
    page(
      path,
      hub,
      `${display}价格对比`,
      `${new Set(plans.map((p) => p.brand)).size} 家厂商，${plans.length} 个档位。按月费、模型与供应状态筛选，点套餐名查看全部额度窗口。`,
      links([[hub, '全部套餐'], ...categories].filter(([href]) => href !== path)) +
        section('套餐与月费', codingTable(plans) + note, [calc, '按用量算成本 →']) +
        section('按厂商查找', sellersNav) +
        out('https://www.hvoyai.com/coding-plans/', '禾维 AI 编程套餐资料'),
      codingDate,
    );
  }
  page(
    calc,
    calc,
    '编程套餐与 API 成本计算器',
    '选择套餐，输入每月实际用量。根据同模型参考报价或自己的 API 单价，核算相同用量下的月支出。',
    calculator(coding, relayDate) +
      section('有固定月度 Token 额度的档位', costs(coding.filter((p) => p.limit && !p.extra))) +
      section(
        '各厂商用量计算器',
        links([...sellers].map(([key, name]) => [sellerPath(key) + 'calc/', name])),
      ),
    codingDate,
  );
  for (const [key, seller] of sellers) {
    const path = sellerPath(key),
      plans = coding.filter((p) => p.brand === key).sort((a, b) => a.fee - b.fee);
    const types = [...new Set(plans.map((p) => p.type))].join('、');
    const desc = `${seller} ${types} 共 ${plans.length} 档。${plans.map((p) => `${p.name} ${money(p.fee)}`).join('，')}。`;
    page(
      path,
      hub,
      `${seller} ${types} 价格与额度`,
      desc,
      section('各档月费', codingTable(plans, true) + note, [path + 'calc/', '计算使用成本 →']) +
        section(
          '额度窗口与支持模型',
          table(
            ['套餐', '额度', '覆盖模型'],
            plans.map(
              (p) =>
                `<tr><td>${link(p.path, p.name)}<small>${e(p.type)}</small></td><td>${formatQuota(p)}</td><td>${e(p.models.join('、') || '未公开')}</td></tr>`,
            ),
            'matrix',
          ),
        ) +
        out(`https://www.hvoyai.com/coding-plans/${key}/`, `${seller} 套餐数据来源`) +
        section('其他厂商', sellersNav),
      codingDate,
      [],
      seller,
    );
    page(
      path + 'calc/',
      calc,
      `${seller} 编程套餐用量计算器`,
      `${seller} 各档月费与每百万 Token 成本。${plans.filter((p) => p.limit).length} 个档位可按固定月额度折算。`,
      calculator(plans, relayDate) +
        section('按月额度折算', costs(plans.filter((p) => !p.extra)), [path, '查看厂商全部套餐 →']),
      codingDate,
    );
    for (const p of plans) {
      const status = p.extra ? '加量包，不能当独立月订阅比较' : p.status;
      const heading = `${seller} ${p.type} ${p.name}`;
      const rows = [
        ['正常月费', money(p.fee)],
        ...(p.intro == null ? [] : [['首月价', money(p.intro) + '，不作为续费月价']]),
        ['供应状态', e(status)],
        ['额度明细', formatQuota(p)],
        ['用满月额度时每百万 Token', cost(p)],
        ['覆盖模型', e(p.models.join('、') || '未公开')],
        ['上次核验', e(p.date)],
        ['厂商资料', out(p.url, '查看厂商页面')],
      ];
      page(
        p.path,
        hub,
        `${heading} 价格与使用限制`,
        `${heading} 月费 ${money(p.fee)}，${status}。${p.quotas[0] || '额度暂未公布'}。上次核验：${p.date}。`,
        `<div class="actions">${pick(p)}${p.extra || !p.fee ? '' : link(`${path}calc/?plan=${p.id}`, '按实际用量算成本')}${link(path, '厂商全部套餐 →')}</div>` +
          `<dl>${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>` +
          (plans.length > 1
            ? section(
                `${seller} 其他档位`,
                codingTable(
                  plans.filter((x) => x !== p),
                  true,
                ),
              )
            : '') +
          out(`https://www.hvoyai.com/coding-plans/${key}/`, '查看禾维 AI 的厂商资料'),
        p.date,
        [[path, seller]],
        p.name,
      );
    }
  }
}
