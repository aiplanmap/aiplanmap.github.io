// Editorial review is independent of the price feed. Do not advance this date on price refresh.
export const reviewed = '2026-12-12';
const openai = 'https://help.openai.com/en/articles/';
const anthropic = 'https://support.claude.com/en/articles/';
export const sources = {
  chatgpt: {
    Free: openai + '9275245-chatgpt-free-tier-faq',
    Go: openai + '11989085-what-is-chatgpt-go',
    Plus: openai + '6950777-what-is-chatgpt-plus',
    Pro: openai + '9793128-about-chatgpt-pro-tiers',
    'Business & Enterprise': 'https://openai.com/business/chatgpt-pricing/',
  },
  claude: {
    Anthropic: 'https://claude.com/pricing',
    Pro: anthropic + '8325606-what-is-the-pro-plan',
    Max: anthropic + '11049741-what-is-the-max-plan',
    Ultra: anthropic + '17728952-what-is-the-ultra-plan',
    'Claude Code': anthropic + '11145838-use-claude-code-with-your-pro-max-or-ultra-plan',
    API: anthropic + '17154008-monthly-api-credits-for-max-ultra-and-team-plans',
  },
};

// Keys match persistent price IDs rather than translated display names.
export const benefits = {
  chatgpt: {
    free: [
      '能联网搜索、上传文件、分析数据和生成图片，工具有使用上限。',
      'Search the web, upload files, analyze data and create images within free tool limits.',
    ],
    'chatgpt-go-monthly': [
      '比 Free 有更多文件上传、图片生成和数据分析用量，记忆更长。',
      'More file uploads, image generation and data analysis than Free, with longer memory.',
    ],
    'chatgpt-plus-monthly': [
      '高峰期优先访问，提供高级推理和更高的模型限额，部分地区可用深度研究。',
      'Priority at busy times, advanced reasoning, higher model limits and deep research where available.',
    ],
    'chatgpt-pro-100': [
      '进入 Pro 系列，可用 Pro 模型、Codex 和深度研究。不含 Ultrafast。',
      'Entry Pro tier with Pro models, Codex and deep research. No Ultrafast.',
    ],
    'chatgpt-pro-200': [
      '用量高于 Pro 100。Ultrafast 仅限 Work 和 Codex 中的 GPT-6.2 Sol。',
      'More usage than Pro 100. Ultrafast is limited to GPT-6.2 Sol in Work and Codex.',
    ],
    'chatgpt-pro-500': [
      '三档中包含的用量最高，Ultrafast 还覆盖 GPT-6 Astra 与 GPT-6.1 Sol。',
      'Highest included Pro usage. Ultrafast also covers GPT-6 Astra and GPT-6.1 Sol.',
    ],
  },
  claude: {
    free: [
      '可聊天、搜索和创建文件。每 5 小时和每周均有限额，不含 Claude Code。',
      'Chat, search and create files. Five-hour and weekly limits apply. Claude Code is not included.',
    ],
    'claude-pro-monthly': [
      '包含 Claude Code 和项目功能。每 5 小时及每周都有用量限制，不含每月 API 抵扣。',
      'Includes Claude Code and Projects. Five-hour and weekly limits apply. No monthly API credits.',
    ],
    'claude-max-5x-monthly': [
      '每 5 小时及每周用量均为 Pro 的 5 倍，符合条件可领取每月 $100 API 抵扣。',
      '5× the Pro allowance both per five hours and per week. Eligible for $100 in monthly API credits.',
    ],
    'claude-max-20x-monthly': [
      '原 Max 20x。每周用量为 Pro 的 10 倍，已验证账户无 5 小时限制。符合条件可领取每月 $200 API 抵扣。',
      'Formerly Max 20x. 10× Pro weekly usage and no five-hour cap for verified accounts. Eligible for $200 in monthly API credits.',
    ],
  },
};

export function advice(key, en) {
  const pairs =
    key === 'chatgpt'
      ? [
          [
            '偶尔查资料或改文稿',
            '先用 Free。等你能说出经常碰到的是哪一种限制，再考虑付费。',
            'Occasional research or editing',
            'Try Free first. Upgrade once you know which limit regularly interrupts your work.',
          ],
          [
            '经常上传讲义、表格或生成图片',
            '如果问题是工具次数不够，先比较 Go；如果工作需要更高级的推理或深度研究，再看 Plus。',
            'Frequent uploads or images',
            'Look at Go for more of the tools you already use. Consider Plus if you need more advanced reasoning or deep research.',
          ],
          [
            '编程或长任务频繁中断',
            '先看最低一档 Pro 是否解决问题。若需要 Ultrafast，核对具体模型和使用入口，不要单凭月费推算速度。',
            'Long coding sessions',
            'Start with the lowest Pro option that removes your bottleneck. For Ultrafast, check the exact model and surface rather than inferring speed from price.',
          ],
          [
            '多人协作与统一付款',
            '如果需要集中账单、成员权限或企业安全控制，单人 Pro 不能替代 Business 或 Enterprise 工作区。',
            'Shared billing or administration',
            'Compare Business and Enterprise for centralized billing, roles and workspace controls. A personal Pro subscription does not replace them.',
          ],
        ]
      : [
          [
            '日常对话与阅读',
            '如果很少遇到限制，又不用终端编程，可以继续使用 Free。',
            'Reading and occasional chat',
            'Stay on Free if you rarely hit limits and do not use terminal-based coding.',
          ],
          [
            '需要 Claude Code',
            '从 Pro 开始。若每次写代码后聊天也很快触顶，先核对两个入口共用的额度。',
            'Using Claude Code',
            'Start with Pro. If chat runs out soon after coding, check the shared allowance before upgrading.',
          ],
          [
            '经常等到下一个 5 小时窗口',
            'Max 增加窗口和周用量；如果工作集中在短时间内，先确认账户能否享受 Ultra 免 5 小时限制的权益。',
            'Hitting the five-hour cap',
            'Max increases both allowances. If your work comes in bursts, check whether your account is verified for the Ultra five-hour exemption.',
          ],
          [
            '团队统一管理',
            '需要多个席位、成员管理或集中账单时，应比较 Team 与 Enterprise，而非叠加个人订阅。',
            'Managing a team',
            'For multiple seats, member administration or central billing, compare Team and Enterprise instead of stacking individual subscriptions.',
          ],
        ];
  return pairs.map((row) => row.slice(en ? 2 : 0, en ? 4 : 2));
}
export function faq(key, en) {
  const rows =
    key === 'chatgpt'
      ? [
          [
            'ChatGPT Plus 可以年付吗？',
            'OpenAI 目前不支持 Go、Plus 或 Pro 年付或一次预付多个月。月费乘以 12 只是预算，不是年付优惠。',
            'Can I pay for ChatGPT Plus annually?',
            'OpenAI does not currently offer annual billing or prepayment for multiple months on Go, Plus or Pro. Twelve monthly payments are a budget estimate, not an annual discount.',
          ],
          [
            '购买 Plus 会附送 API 额度吗？',
            '不会。Go 和 Plus 的 ChatGPT 订阅与 OpenAI API 分开计费。开发应用需要另算 API 成本。',
            'Does ChatGPT Plus include API credits?',
            'No. Go and Plus subscriptions are billed separately from OpenAI API usage. Budget separately for applications using the API.',
          ],
          [
            '怎么升级 ChatGPT 套餐？',
            '登录要付费的账户，从个人菜单进入 Upgrade Plan。核对结算币种、税费和续费金额，再决定是否订阅。',
            'How do I upgrade my ChatGPT plan?',
            'Sign in to the account you want to use, open the profile menu and select Upgrade Plan. Check the currency, taxes and renewal amount at checkout.',
          ],
          [
            '为什么没有列每档固定消息数？',
            '模型可用性和限额会随产品更新和账户情况变化。固定次数容易过期，请在账户的模型选择器和用量提示中核对。',
            'Why is there no fixed message count?',
            'Model access and limits can change by rollout and account. Check the model picker and usage notices in your own account.',
          ],
        ]
      : [
          [
            'Claude Pro 按月付还是按年付？',
            '美国官网月付 $20，年付一次收 $200。连续用 12 个月，年付比逐月续费少 $40；只用 10 个月，两种方式同为 $200。',
            'Is Claude Pro cheaper annually?',
            'The US web plan costs $20 monthly or $200 upfront for a year. At ten paid months the totals tie. At twelve months annual billing saves $40 before taxes.',
          ],
          [
            'Claude Max 20x 现在叫什么？',
            '现名 Ultra，原订阅自动迁移且月费不变。当前每周用量按 Pro 的 10 倍计算，不应把旧名称当作当前额度。',
            'What happened to Claude Max 20x?',
            'It became Ultra. Existing subscribers moved automatically at the same price. The current weekly allowance is 10× Pro, not the old name’s multiplier.',
          ],
          [
            'Claude Code 和网页聊天分别计算额度吗？',
            '通过同一个订阅登录时共用用量。模型、对话长度、附件和任务复杂度都会影响消耗，不等于固定消息条数。',
            'Does Claude Code have a separate allowance?',
            'No. When signed in with the same subscription, chat and Claude Code share usage. Models, context length, files and task complexity all affect consumption.',
          ],
          [
            'API 抵扣可以直接冲减订阅费吗？',
            '不能。Pro 不含 API 抵扣；Max 和 Ultra 新订阅者满足 7 天等条件后，需在网页端关联 Console 组织并领取。抵扣用于 API 消费，不是月费返现。',
            'Can I subtract API credits from my subscription fee?',
            'No. Pro does not include monthly API credits. Eligible new Max and Ultra subscribers can claim credits after seven days by linking a Console organization on the web. Credits cover API usage, not the subscription bill.',
          ],
        ];
  return rows.map((row) => row.slice(en ? 2 : 0, en ? 4 : 2));
}

// Only add markets with observed search interest or a distinct channel/lowest-price case.
export const focusMarkets = {
  chatgpt: ['PH', 'JP', 'TR', 'IN', 'SG'],
  claude: ['PH', 'PK', 'NZ', 'JP', 'US'],
};
export const sourceFor = (p) => {
  const tier =
    p.brand === 'chatgpt'
      ? p.slug.startsWith('pro-')
        ? 'Pro'
        : p.name.split(' ')[1]
      : { pro: 'Pro', 'max-5x': 'Max', 'max-20x': 'Ultra' }[p.slug];
  return sources[p.brand][tier];
};
