import { page, links, section, brands, recharge } from './layout.mjs';

export function extraTopics({
  groups,
  en,
  date,
  featureTable,
  pricesByCountry,
  topicLinks,
  citations,
  sticker,
  usd,
  pairs,
}) {
  const prefix = en ? '/en' : '';
  const gpt = prefix + '/chatgpt/',
    claude = prefix + '/claude/';
  const choose = (zh, eng) => (en ? eng : zh);
  const pros = groups.chatgpt.filter((p) => p.slug.startsWith('pro-'));
  const proPrices = pros.map((p) => usd(sticker(p))).join(' / ');
  page(
    gpt + 'pro/',
    gpt,
    choose('ChatGPT Pro 套餐对比：Pro 100、200 和 500 怎么选？', 'ChatGPT Pro plans: Pro 100 vs 200 vs 500'),
    choose(
      `美国官网月费为 ${proPrices}。三个档位的区别主要是包含的用量，以及哪些模型和入口可以用 Ultrafast。`,
      `US web prices are ${proPrices} per month. Compare included usage and which models and surfaces support Ultrafast.`,
    ),
    featureTable('chatgpt', pros, en) +
      section(
        choose('每月多付的钱换来了什么？', 'What does the extra cost buy?'),
        `<p>${choose(`从 Pro 100 到 Pro 200 每月多付 ${usd(sticker(pros[1]) - sticker(pros[0]))}，适合需要更多用量，或只在 Work 和 Codex 里使用指定加速模型的人。若需要其他 Ultrafast 模型，再考虑 Pro 500。价格倍数并不等于消息数倍数。`, `Moving from Pro 100 to Pro 200 adds ${usd(sticker(pros[1]) - sticker(pros[0]))} a month for more usage and targeted Ultrafast access in Work and Codex. Consider Pro 500 for the other supported Ultrafast models. The price ratio is not a message multiplier.`)}</p>`,
      ) +
      section(choose('各地区 Pro 月费', 'Pro prices by country'), pricesByCountry(pros, en), en ? null : recharge) +
      links([
        [gpt + 'compare/', choose('计算升级成本', 'Calculate an upgrade')],
        [prefix + '/compare/chatgpt-plus-vs-pro/', choose('Plus 和 Pro 怎么选', 'Plus vs Pro')],
      ]) +
      citations('chatgpt', en),
    date,
    [],
    'ChatGPT Pro',
  );
  const claudeList = groups.claude;
  const claudeLinks = links(claudeList.map((p) => [prefix + p.path, p.name]));
  page(
    claude + 'code/',
    claude,
    choose(
      'Claude Code 订阅怎么选？Pro、Max、Ultra 用量与计费',
      'Claude Code plans: Pro, Max and Ultra usage limits',
    ),
    choose(
      'Pro 是包含 Claude Code 的最低个人付费档。先看你触及的是 5 小时窗口还是周上限，再决定是否升级。',
      'Pro is the lowest personal tier with Claude Code. Identify whether you hit the five-hour or weekly limit before paying for more capacity.',
    ),
    featureTable('claude', claudeList, en) +
      section(
        choose('为什么写代码之后，网页聊天也受限？', 'Why did chat hit a limit after a coding session?'),
        `<p>${choose('用订阅账户登录时，终端、IDE、桌面端和网页端共享用量。打开新会话并不会得到一份新的周额度。长对话、大文件和复杂任务会改变消耗速度。', 'The terminal, IDE, desktop app and web chat draw from the same subscription limits. Starting a new chat does not create a new weekly allowance. Long conversations, large files and complex tasks affect usage.')}</p>`,
      ) +
      section(
        choose('升级之前，先看两种限制', 'Two different reasons to upgrade'),
        `<p>${choose('如果经常在一个下午触顶，但周额度还有很多，先比较 Max 的 5 小时额度和已验证 Ultra 账户的窗口豁免。若每周提前用完，Ultra 仍有周上限，为 Max 的两倍。', 'If one afternoon regularly exhausts the short window, compare Max with the five-hour exemption for verified Ultra accounts. If the weekly limit is your constraint, Ultra still has a weekly cap, twice the Max allowance.')}</p>`,
      ) +
      section(
        choose('订阅登录和 API 计费的区别', 'Subscription access versus API billing'),
        `<p>${choose('用 Claude 订阅账户登录和通过 Console 的 API 密钥使用是两种计费方式。Pro 不含 Console API 用量；Max 和 Ultra 的每月 API 抵扣需要符合条件并领取，不会增加聊天或 Claude Code 的订阅额度。', 'Signing in with your subscription differs from using a Console API key. Pro does not cover API charges. Monthly API credits on eligible Max and Ultra plans must be claimed and do not increase chat or Claude Code subscription limits.')}</p>`,
      ) +
      claudeLinks +
      citations('claude', en),
    date,
    [],
    'Claude Code',
  );
  page(
    claude + 'max-20x/',
    claude,
    choose(
      'Claude Max 20x 更名 Ultra：原用户的价格和额度变化',
      'Claude Max 20x is now Ultra: price and usage changes',
    ),
    choose(
      'Anthropic 已将 Max 20x 更名为 Ultra。原用户自动迁移，订阅价格不变。旧名称中的 20x 不是当前的每周额度。',
      'Anthropic renamed Max 20x to Ultra. Existing subscriptions moved automatically with no price change. The old multiplier is not the current weekly allowance.',
    ),
    section(
      choose('原来的订阅需要重买吗？', 'Do existing subscribers need to buy again?'),
      `<p>${choose('不需要重新购买。Ultra 美国官网月费仍为 $200。现在每周用量为 Pro 的 10 倍，只有已验证账户免除 5 小时限制，并非不限量。地区价格表沿用原 Max 20x 报价记录。', 'No. The US web price remains $200 per month. Weekly usage is 10× Pro, and only verified accounts are exempt from the five-hour limit. Regional prices use the former Max 20x series.')}</p>`,
      [claude + 'ultra/', choose('查 Ultra 全球价格 →', 'See Ultra prices →')],
    ) +
      section(
        choose('与 Max 的区别', 'How Ultra differs from Max'),
        featureTable('claude', claudeList.slice(1), en),
      ) +
      claudeLinks +
      citations('claude', en),
    date,
    [],
    'Max 20x',
  );
  for (const [slug, key, names, keys, zh, text] of pairs) {
    if (!en && !zh) continue;
    const list = keys.map((k) => (k === 'free' ? 'free' : groups[key].find((p) => p.slug === k)));
    const paid = list.filter((p) => p !== 'free');
    const priceGap = sticker(paid.at(-1)) - (list[0] === 'free' ? 0 : sticker(list[0]));
    const title = `${brands[key]} ${names}`;
    const summary = choose(
      `美国官网按月付费，两档每月相差 ${usd(priceGap)}。${zh}`,
      `US monthly price gap from the first to the last tier: ${usd(priceGap)}. ${text}`,
    );
    page(
      `${prefix}/compare/${slug}/`,
      en ? englishHub(key) : '/compare/',
      title + choose('：价格、功能与选择建议', ': pricing and features'),
      summary,
      featureTable(key, list, en) +
        section(
          choose('不同地区的付费月价', 'Paid plan prices by market'),
          pricesByCountry(paid, en, false),
        ) +
        links(paid.map((p) => [prefix + p.path, p.name])) +
        links([[prefix + `/${key}/compare/`, choose('计算升级差价', 'Upgrade calculator')]]) +
        citations(key, en),
      date,
      [],
      title,
    );
  }
  if (!en) return;
  function englishHub(key) {
    return '/en/' + key + '/';
  }
  const cross = '/en/compare/chatgpt-plus-vs-claude-pro/';
  const duo = [groups.chatgpt.find((p) => p.slug === 'plus'), groups.claude.find((p) => p.slug === 'pro')];
  page(
    cross,
    cross,
    'ChatGPT Plus vs Claude Pro: price and annual cost',
    `The US web price is ${usd(sticker(duo[0]))} monthly for ChatGPT Plus and ${usd(sticker(duo[1]))} for Claude Pro. Claude Pro also offers annual billing.`,
    section(
      'What a full year costs',
      `<p>Twelve monthly payments for Plus total ${usd(12 * sticker(duo[0]))}. Claude Pro costs $200 upfront for a year. Plus does not offer annual billing. Neither plan includes a monthly API credit.</p>`,
    ) +
      section('Where the price differs', pricesByCountry(duo, true)) +
      links(duo.map((p) => [englishHub(p.brand) + p.slug + '/', p.name])) +
      citations('chatgpt', true) +
      citations('claude', true),
    date,
  );
  const all = Object.values(groups).flat();
  page(
    '/en/regions/',
    '/en/regions/',
    'ChatGPT and Claude subscription prices by country',
    'Compare monthly prices in the same market. Each cell shows the lower listed channel, its local price and the approximate USD cost. A dash means there is no eligible quote.',
    pricesByCountry(all, true) +
      section('Browse the individual plans', links(all.map((p) => ['/en' + p.path, p.name]))) +
      '<p>USD conversions use the same channel’s exchange rate for the price date. Taxes and payment eligibility vary.</p>',
    date,
  );
  const index = Object.entries(groups)
    .map(([key, list]) =>
      section(`${brands[key]} plans`, featureTable(key, ['free', ...list], true) + topicLinks(key, true), [
        englishHub(key),
        'View plan guide →',
      ]),
    )
    .join('');
  page(
    '/en/',
    '/en/',
    'AI subscription plans: ChatGPT and Claude pricing',
    'Compare Free and paid plans, check US web prices, and look up local monthly fees by country and billing channel.',
    links([
      ['/en/regions/', 'Check your country'],
      [cross, 'ChatGPT Plus vs Claude Pro'],
    ]) + index,
    date,
  );
}
