#!/usr/bin/env node
/**
 * 订阅价图 / AI Plan Price Atlas — static site generator.
 *
 *   node scripts/generate-site.mjs
 *
 * Reads reference/official-plans-{chatgpt,claude,gemini}.json (written by
 * scripts/sync-data.mjs), renders every page of dist/ from scratch.
 * dist/ is never edited by hand.
 *
 * ALL copy and data wiring lives in the config blocks below. Adding a plan,
 * a region page, or changing a sentence is a config edit, not template surgery.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/* ===================================================================== */
/* CONFIG — SITE                                                          */
/* ===================================================================== */

const SITE = {
  name: '订阅价图',
  latin: 'AI PLAN PRICE ATLAS',
  origin: 'https://aiplanmap.github.io',
  lang: 'zh-CN',
  buildNote: '每日重建；页面在构建时生成，不在浏览器里请求数据。',
  hvoyai: 'https://www.hvoyai.com/',
  hvoyaiPlans: (product) => `https://www.hvoyai.com/official-plans/${product}/`,
  hvoyaiLeaderboard: 'https://www.hvoyai.com/leaderboard/',
  hvoyaiBoards: {
    chatgpt: [{ href: 'https://www.hvoyai.com/leaderboard/gpt62astra/', label: 'GPT-6.2 Astra' }],
    claude: [{ href: 'https://www.hvoyai.com/leaderboard/opus55/', label: 'Opus 5.5' }],
    gemini: [
      { href: 'https://www.hvoyai.com/leaderboard/gemini4neon/', label: 'Gemini 4 Neon' },
      { href: 'https://www.hvoyai.com/leaderboard/gemini4carbon/', label: 'Gemini 4 Carbon' },
    ],
  },
  sourceLabel: 'hvoyai 官方订阅价格接口',
  minPlansForIndex: 8,
  /* sister site for per-token API prices (site 3) */
  relayModels: 'https://relaylens.github.io/models/',
  relayModelsLabel: 'RelayLens 中转透镜的模型 API 报价对比',
  /* English sister site for the same coding-plan data (site 7, lang=en) */
  planversus: 'https://planversus.github.io',
  /* hvoyai Chinese coding-plan hub and per-seller pages (no language prefix) */
  hvoyaiCodingPlans: 'https://www.hvoyai.com/coding-plans/',
  hvoyaiCodingSeller: (sellerKey) => `https://www.hvoyai.com/coding-plans/${sellerKey}/`,
};

/* ===================================================================== */
/* CONFIG — HOME                                                          */
/* ===================================================================== */

const HOME = {
  navKey: 'home',
  path: '/',
  title: 'ChatGPT、Claude、Gemini 全球订阅价格对比 2026 — {planCount} 个套餐、{countryCount} 个地区',
  description:
    '同一份 ChatGPT Plus，菲律宾折合 {plusLow}、美国 {plusUS}。逐条对比 ChatGPT、Claude、Gemini 共 {planCount} 个官方套餐在 {countryCount} 个地区的本地价格与人民币折算，每日更新。',
  keywords:
    'chatgpt价格,chatgpt订阅价格,claude价格,gemini价格,gemini订阅,chatgpt全球价格对比,gpt各区价格,ai订阅价格',
  eyebrow: '2026 年 12 月 · 官方标价快照 · 每日重建',
  h1: 'ChatGPT、Claude、Gemini<br><span class="thin">全球订阅价格对比：{planCount} 个套餐 × {countryCount} 个地区，统一折成人民币</span>',
  lede:
    '同一份 ChatGPT Plus，在菲律宾标价 ₱1,100，折合 {plusLow}；在美国是 $20，折合 {plusUS}。Gemini AI Plus 最低只要 {geminiLow}，出现在{geminiLowCountry}。我们把三家厂商的 {planCount} 个官方订阅套餐、{countryCount} 个地区的本地标价逐条拉出来，按当日汇率折成人民币，不替任何平台背书，只把数字摊开。数据核验日期 {updatedDate}，汇率日期 {fxDate}。',
  heroListTitle: '三家的最低月费',
  heroList: [
    { product: 'chatgpt', note: '{planName} · {country}', price: '{price}' },
  ],
  conclusions: [
    {
      k: '价差最大的套餐',
      v: '{maxGapMultiple}×',
      d: '{maxGapPlan}：{maxGapLowCountry} {maxGapLow}，{maxGapHighCountry} {maxGapHigh}',
    },
    {
      k: 'ChatGPT Plus 最低',
      v: '{plusLow}',
      d: '{plusLowCountry}，比美国 {plusUS} 低 {plusSave}',
    },
    {
      k: '三家里价差最小的品类',
      v: '{claudeFamilyGap}%',
      d: 'Claude 三档的全球价差都在 {claudeFamilyGap}% 以内：Pro {claudeLow}（{claudeLowCountry}）到 {claudeHigh}（{claudeHighCountry}）',
    },
  ],
  sections: {
    productsNum: '01',
    productsTitle: '三个品类，分开看',
    productsIntro:
      '同一家厂商的不同档位，低价地区并不相同。ChatGPT 的低价盘在东南亚与拉美，Claude 两档 Max 的最低点在新西兰，Gemini 的低价点则落在玻利维亚、土耳其和印度。先选品类，再看具体套餐。',
    tableNum: '02',
    tableTitle: '{planCount} 个套餐的全球最低价',
    tableIntro:
      '按“官网直购 / App Store 两者取低、同地区同套餐取低”的口径计算。人民币为含税终价折算（能取得含税价时），汇率日期见页脚。点套餐名可看该套餐全部有报价地区的逐条价格。',
    indexNum: '03',
    indexTitle: '地区价格指数：哪里订阅整体更便宜',
    indexIntro:
      '把每个套餐在当地的折合价除以美国价，再对 {indexCoverage} 个以上套餐有报价的地区取平均，得到价格指数（美国 = 100）。指数越低，整体订阅越便宜；它回答的是“哪个区最便宜”，而不是单个套餐。',
    countryNum: '04',
    countryTitle: '按国家看：有人在搜的 {countryPages} 个国家',
    countryIntro:
      '搜索数据里，带国名的价格查询集中在{countryNames}。每个国家一页，列出 ChatGPT、Claude、Gemini 在当地的全部套餐：原币标价、人民币折算、相对美国指数。',
    methodNum: '05',
    methodTitle: '这些数字是怎么来的',
    codingNum: '06',
    codingTitle: '国内编程套餐：{sellerCount} 家的 coding plan 与 token plan',
    codingIntro:
      '海外订阅之外，国内厂商按月卖编程套餐和 token 套餐：标价是人民币，额度按 5 小时、周或月给。这里按厂商列出在售档位的价格、额度与模型。',
  },
  indexTopN: 8,
  faq: [
    {
      q: '这些是官方订阅价，还是中转站/API 的价格？',
      a: '是官方订阅的标价：ChatGPT、Claude、Gemini 各自官网与应用内购的月费，不是按 token 计费的 API，也不是任何中转平台的价格。本站与 OpenAI、Anthropic、Google 均无隶属关系。只看 API 中转价格的话，本站不覆盖，请到 <a href="https://www.hvoyai.com/">hvoyai 的中转站排行榜</a>。',
    },
    {
      q: '人民币价格是怎么算出来的？',
      a: '每个地区先取当地货币标价，再用数据源给出的当日汇率（fxRateToCny，汇率日期见页脚）折算成人民币。数据源同时给出含税前后的金额时，采用含税终价；税率未知的地区按标价计，不做估算。',
    },
    {
      q: '为什么同一个套餐在不同地区差这么多？',
      a: '三条主要原因：厂商的区域定价（同一档在低收入市场定得更低）、当地消费税与增值税（美国标价通常不含税，欧洲、日本标价通常含税）、以及应用商店的本地定价与抽成。汇率波动会进一步放大差额，尤其是土耳其里拉、埃及镑、阿根廷比索这类货币。',
    },
    {
      q: '可以按表格里的最低价地区去订阅吗？',
      a: '多数官方订阅要求当地的支付方式或账单地址，跨区订阅可能违反厂商服务条款，也可能因风控被取消。本站只做价格公开信息的横向对比，不提供代购、不为跨区订阅背书。决定之前请先读厂商的条款。',
    },
    {
      q: '多久更新一次？',
      a: '每天重建一次：同步脚本重新拉取三家厂商的官方价格，生成器重算全部地区的折算价并重新发布静态页面。页面底部的“价格验证时间”是数据源最近一次核验价格的时间，不是页面生成时间。',
    },
    {
      q: '为什么没有 Grok、DeepSeek、Kimi 的套餐？',
      a: '当前可用的官方套餐数据只覆盖 ChatGPT、Claude、Gemini 三家；Grok 的接口返回 0 个套餐，其余产品没有套餐数据。缺数据就不写，不用估算值填充。国内厂商的编程套餐与 token 套餐是另一份数据，见本页的“国内编程套餐”一节。',
    },
  ],
};

/* ===================================================================== */
/* CONFIG — PRODUCTS                                                      */
/* ===================================================================== */

const PRODUCTS = [
  {
    key: 'chatgpt',
    slug: 'chatgpt',
    name: 'ChatGPT',
    org: 'OpenAI',
    navKey: 'chatgpt',
    kicker: 'OPENAI · 5 PLANS',
    title: 'ChatGPT 订阅价格 2026 — Plus、Pro 五个档位的各区域价格对比',
    h1: 'ChatGPT 订阅价格：五个档位，{countryCount} 个地区',
    description:
      'ChatGPT Go、Plus、Pro 100/200/500 在 {countryCount} 个地区的官方月费，折成人民币逐条对比。Plus 最低 {plusLow}（{plusLowCountry}），美国 {usPlus}。',
    keywords: 'chatgpt价格,chatgpt订阅价格,gpt价格,chatgpt plus价格,chatgpt pro价格,gpt各区价格,chatgpt全球价格',
    lede:
      'ChatGPT 现在有五个官方付费档：Go、Plus、Pro 100、Pro 200、Pro 500。美国标价从 $8 到 $500，跨度很大；地区之间的差异也不一样——Plus 和 Pro 200 的最低点都在{plusLowCountry}，Pro 100 与 Pro 500 的最低点则落在{proLowPair}。',
    intro: [
      '先给结论：如果你的目标是 Plus，{plusLowCountry}的 {plusLow} 是 {countryCount} 个地区里的最低价，比美国价 {usPlus} 低 {plusSavePct}；如果看 Pro 200，最低同样是{plusLowCountry}（{pro200Low}），而{pro200HighCountry}的 {pro200High} 是全球最高，两者相差接近一倍。',
      'ChatGPT 是三家厂商里档位最多、金额跨度最大的一家。Go 这一档在美国是 $8，但在{goLowCountry}折合只要 {goLow}，比美国低 {goSavePct}；Pro 500 的最低与最高之间，每月绝对差额超过 ¥1,000。',
    ],
    analysis: [
      {
        h: 'ChatGPT 的低价地区集中在哪',
        p: 'Plus、Pro 200 的最低价都在{plusLowCountry}；Go 在{goLowCountry}；Pro 100 与 Pro 500 在{proLowPair}。整体看，低价地区集中在东南亚与拉美，而{pro500HighCountry}这类市场则常常排在最高价的一端。',
      },
      {
        h: 'Pro 三档怎么读',
        p: 'Pro 100、Pro 200、Pro 500 是美国价 $100、$200、$500 的三档，不是“第 100 个版本”。三档的地区分布不同：Pro 100 与 Pro 500 的低价区在智利，Pro 200 在菲律宾。选档之前先确认自己需要哪一档的额度，再去看对应套餐页的地区表。',
      },
      {
        h: '为什么 Plus 的价差比 Pro 小',
        p: 'Plus 是标准化程度最高的一档，各地区的本地定价大多围绕 $16–$28 的等值区间浮动；Pro 档位金额大，税率、应用商店分成和汇率误差被放大，绝对差额自然更大。用百分比看，Pro 200 的全球价差（{pro200Gap}%）比 Plus（{plusGap}%）高出一截。',
      },
    ],
    faq: [
      {
        q: 'ChatGPT Plus 在哪个地区最便宜？',
        a: '{plusLowCountry}目前是 {countryCount} 个地区里的最低价：{plusLow}，比美国价 {usPlus} 低 {plusSavePct}。完整排序在 Plus 套餐页。',
      },
      {
        q: '为什么同一档 ChatGPT 在不同国家价格不同？',
        a: 'OpenAI 按当地市场定价，叠加各国消费税/增值税与应用商店的本地价格。比如美国标价不含销售税，欧洲、日本标价通常含税，所以“折合人民币”后并不完全可比。',
      },
      {
        q: 'App Store 和官网价格一样吗？',
        a: '不一定。本站对每个地区、每个套餐取官网直购与应用内购中的较低价，并在方法页说明口径。两者差额通常来自应用商店抽成与本地定价策略。',
      },
      {
        q: 'ChatGPT Go 和 Plus 差在哪？',
        a: 'Go 是更低价的入门档（美国 $8/月），额度少于 Plus；Plus 是美国 $20/月的主力档。价格上 Go 的全球最低是 {goLow}，Plus 是 {plusLow}。功能额度以 OpenAI 官方说明为准，本站只比价格。',
      },
    ],
  },
  {
    key: 'claude',
    slug: 'claude',
    name: 'Claude',
    org: 'Anthropic',
    navKey: 'claude',
    kicker: 'ANTHROPIC · 3 PLANS',
    title: 'Claude 订阅价格 2026 — Pro 与 Max 5x/20x 的全球地区价格',
    h1: 'Claude 订阅价格：三档，{countryCount} 个地区',
    description:
      'Claude Pro、Max 5x、Max 20x 在 {countryCount} 个地区的官方月费与人民币折算。Pro 最低 {cheapPrice}（{cheapCountry}），全球价差仅 {claudeGap}%。',
    keywords: 'claude价格,claude订阅价格,claude pro价格,claude max价格,claude各地区价格',
    lede:
      'Claude 只有三档：Pro（美国 $20）、Max 5x（$100）、Max 20x（$200）。它是三家里全球价差最小的一家——Pro 从{cheapCountry}的 {cheapPrice} 到{claudeHighCountry}的 {claudeHigh}，只差 {claudeGap}%。',
    intro: [
      'Claude 的地区定价比 ChatGPT 克制：三档在 {countryCount} 个地区都有报价，Pro 的全球最高价与最低价相差 {claudeGap}%，Max 5x 与 Max 20x 的价差更小。对做预算的人来说，这意味着“挑地区”在 Claude 上省不了多少钱。',
      '但低价地区与 ChatGPT 完全不同：Pro 最低在{cheapCountry}（{cheapPrice}），两档 Max 的最低点都在{maxLowCountry}（Max 20x 为 {max20Low}）。{claudeHighCountry}则是三档里最贵的地区。',
    ],
    analysis: [
      {
        h: 'Claude 的地区价差为什么小',
        p: 'Anthropic 在多数地区直接按美元结算，只有一部分市场给出本地货币定价；本地定价的地区也大多围绕美元价上下浮动，而不是按购买力重新定价。结果是 Pro 的全球区间只有 {claudeGap}%，远小于 Gemini 的 {geminiGap}%。',
      },
      {
        h: 'Max 两档的定价关系',
        p: 'Max 5x 与 Max 20x 的美国价分别是 $100 与 $200，正好 2 倍关系；各地区的折合价也基本维持这一比例。{maxLowCountry}是两档共同的最低价地区，{claudeHighCountry}是共同最高价地区。',
      },
      {
        h: '要不要为了价差换区',
        p: 'Claude 的价差通常不足以抵消跨区支付的摩擦：最低与最高之间每月只差十几到一百多元人民币。比起换区，更值得关注的是账单地址、支付方式与续费稳定性。',
      },
    ],
    faq: [
      {
        q: 'Claude Pro 在哪个地区最便宜？',
        a: '{cheapCountry}：{cheapPrice}/月，比美国价 {usPro} 低 {cheapSavePct}。完整 {countryCount} 个地区排序见 Claude Pro 套餐页。',
      },
      {
        q: 'Claude Max 5x 和 Max 20x 差多少？',
        a: '美国价分别为 $100 与 $200，折合 {max5Low} 与 {max20Low}（均为{maxLowCountry}最低价）。两档在各地区基本维持 1:2 的比例。',
      },
      {
        q: 'Claude 为什么有很多地区按美元计价？',
        a: 'Anthropic 只在部分市场提供本地货币定价，其余地区统一按美元结算。按美元结算的地区，折合人民币的差异只来自汇率，不含区域定价。',
      },
      {
        q: 'Claude 的价格含税吗？',
        a: '取决于地区。数据源能识别含税价时采用含税终价，无法识别时按标价计并在方法页说明。欧洲部分国家会在结账时另加 VAT。',
      },
    ],
  },
  {
    key: 'gemini',
    slug: 'gemini',
    name: 'Gemini',
    org: 'Google',
    navKey: 'gemini',
    kicker: 'GOOGLE · 4 PLANS',
    title: 'Gemini 订阅价格 2026 — AI Plus、AI Pro、AI Ultra 各地区价格对比',
    h1: 'Gemini 订阅价格：四档，{countryCount} 个地区',
    description:
      'Google AI Plus、AI Pro、AI Ultra 100/200 在 {countryCount} 个地区的官方月费与人民币折算。AI Plus 最低 {cheapPrice}（{cheapCountry}），比美国低四成。',
    keywords: 'gemini价格,gemini订阅,gemini套餐,gemini购买,gemini订阅价格,google ai pro价格,gemini各地区价格',
    lede:
      'Gemini 的四档——AI Plus、AI Pro、AI Ultra 100、AI Ultra 200——价格带最宽。AI Plus 最低只要 {cheapPrice}（{cheapCountry}），AI Ultra 200 最高到 {ultraHigh}（{ultraHighCountry}），相差 {ultraGap} 倍。',
    intro: [
      'Google 的区域定价在三家里最激进：{cheapCountry}同时是 AI Plus、AI Pro、AI Ultra 200 三档的最低价地区，折合价只有美国价的六成左右。{ultra100LowCountry}则是 AI Ultra 100 的最低点。',
      'Gemini 的覆盖面略窄：{countryCount} 个地区有报价，其中 AI Plus 只有 {gPlusCount} 个地区、AI Ultra 100 只有 {gUltra100Count} 个，是 12 个套餐里覆盖最少的两个。看表时注意“该地区无报价”不等于免费或更便宜。购买入口只有 Google One 网页与 App Store 内购两个，本站对两者取低；没有第三方授权代购。',
    ],
    analysis: [
      {
        h: 'Gemini 的四档怎么排',
        p: 'AI Plus 是美国 $4.99 的入门档；AI Pro 是 $19.99 的主力档；AI Ultra 100 与 AI Ultra 200 是美国 $99.99 与 $199.99 的高阶档。四档的低价地区并不完全重合：Plus/Pro/Ultra 200 在{cheapCountry}最低，Ultra 100 在{ultra100LowCountry}最低。',
      },
      {
        h: '为什么 Gemini 的换区收益最大',
        p: 'Google 在新兴市场给出了明显低于美国的价格：{cheapCountry}的 AI Plus 折合 {cheapPrice}，只有美国 {usPlus} 的 {cheapPct}%。同样的倍数关系也出现在 AI Pro 与 AI Ultra 200 上。对价格敏感的用户，Gemini 是三家里面“换区”收益最大的。',
      },
      {
        h: 'Ultra 100 与 Ultra 200 不是同一档',
        p: 'AI Ultra 100 与 AI Ultra 200 是美国 $99.99 与 $199.99 的两档，额度不同；它们的低价地区也不同（{ultra100LowCountry} vs {cheapCountry}）。不要只看“Ultra”两个字就当成同一档比价。',
      },
    ],
    faq: [
      {
        q: 'Gemini 哪个套餐最便宜？',
        a: 'AI Plus：{cheapCountry}折合 {cheapPrice}/月，是四档里最低的入门价，比美国价 {usPlus} 低 {cheapSavePct}。完整地区排序见 Google AI Plus 套餐页。',
      },
      {
        q: 'Gemini AI Pro 和 AI Plus 差多少？',
        a: '美国价 $4.99 与 $19.99，约 4 倍；在{cheapCountry}，两者折合分别为 {cheapPrice} 与 {proLow}，比例接近但绝对差额更小。',
      },
      {
        q: '为什么有些地区没有 Gemini 报价？',
        a: 'AI Plus 覆盖 {gPlusCount} 个地区、AI Ultra 100 覆盖 {gUltra100Count} 个，另外两档覆盖 {gOtherCount} 个。没有报价的地区可能是当地未上线该档，或数据源尚未取得该地区的价格；本站不用估算值补空。',
      },
      {
        q: 'Gemini 的 AI Ultra 100 是什么？',
        a: '数据源里的 Google AI Ultra 100，美国标价 $99.99/月，与 AI Ultra 200（$199.99）是两个不同档位。本站按数据源的套餐名展示，不对功能额度做推断。',
      },
    ],
  },
];

/* ===================================================================== */
/* CONFIG — PLAN PAGE COPY                                                */
/* ===================================================================== */

const PLAN_COPY = {
  'chatgpt:go-monthly': {
    blurb:
      'ChatGPT Go 是 OpenAI 最便宜的付费档，美国标价 $8/月。{countryCount} 个地区都有报价，最低是{lowCountry}的 {lowPrice}，最高是{highCountry}的 {highPrice}；同一档位相差 {spanPct}%。',
    note:
      'Go 的额度少于 Plus，适合轻度使用或先试水。{belowUs} 个地区的折合价低于美国；如果只是偶尔用，按最低价地区看，一年比按美国价订阅省下约 {annualGap}。',
  },
  'chatgpt:plus-monthly': {
    blurb:
      'ChatGPT Plus 是 ChatGPT 最常被比价的一档，美国 $20/月。全球最低在{lowCountry}：{lowLocal}，折合 {lowPrice}；最高在{highCountry}：{highLocal}，折合 {highPrice}。{countryCount} 个地区里有 {belowUs} 个低于美国价。',
    note:
      'Plus 的价差（{spanPct}%）小于 Pro 档，但绝对金额仍然可观：最低与最高之间每月差 {absGap}。美国价大致处于全部地区的中位。',
  },
  'chatgpt:pro-100': {
    blurb:
      'ChatGPT Pro 100 的美国价是 $100/月。最低在{lowCountry}（{lowLocal} ≈ {lowPrice}），最高在{highCountry}（{highLocal} ≈ {highPrice}），全球价差 {spanPct}%。',
    note:
      'Pro 100 的低价地区与 Plus 不同：拉美的智利、哥伦比亚低于东南亚。{belowUs} 个地区低于美国价，另有约三分之一的地区按美元原价结算。',
  },
  'chatgpt:pro-200': {
    blurb:
      'ChatGPT Pro 200 美国 $200/月。{lowCountry}的 {lowLocal} 折合 {lowPrice}，是全球最低，比美国低 {lowSave}；{highCountry}的 {highLocal} 折合 {highPrice}，是全球最高，比美国高 {highMarkup}。这一档的价差在 ChatGPT 五个套餐里属于较大的。',
    note:
      'Pro 200 的绝对差额也接近每月 ¥1,000。高价位档位对税率与汇率更敏感，换区之前先确认支付方式与续费条款。',
  },
  'chatgpt:pro-500': {
    blurb:
      'ChatGPT Pro 500 美国 $500/月，是 ChatGPT 最贵的一档。最低在{lowCountry}：{lowLocal} ≈ {lowPrice}；最高在{highCountry}：{highLocal} ≈ {highPrice}；价差 {spanPct}%。',
    note:
      '这一档的每月绝对差额超过 ¥1,000，是 12 个套餐里绝对差额最大的之一。{belowUs} 个地区低于美国价。',
  },
  'claude:pro-monthly': {
    blurb:
      'Claude Pro 美国 $20/月。全球最低在{lowCountry}：{lowLocal}，折合 {lowPrice}；最高在{highCountry}：{highLocal}，折合 {highPrice}。{countryCount} 个地区全部有报价，价差只有 {spanPct}%。',
    note:
      'Claude 三档的全球价差都很小；Pro 是其中价差最大的一档，但最低与最高每月也只差 {absGap}。多数地区按美元结算，折合价的差异主要来自汇率，而不是区域定价。',
  },
  'claude:max-5x-monthly': {
    blurb:
      'Claude Max 5x 美国 $100/月。最低在{lowCountry}：{lowLocal} ≈ {lowPrice}；最高在{highCountry}：{highLocal} ≈ {highPrice}；价差 {spanPct}%，比 Pro 还小。',
    note:
      'Max 5x 与 Max 20x 的美国价是 1:2 关系，各地区基本维持这一比例；两档的最低价与最高价地区相同。',
  },
  'claude:max-20x-monthly': {
    blurb:
      'Claude Max 20x 美国 $200/月。{lowCountry}的 {lowLocal} 折合 {lowPrice} 为全球最低；{highCountry}的 {highLocal} 折合 {highPrice} 为最高，价差 {spanPct}%。',
    note:
      '这是 Claude 三档里金额最大的一档，但价差仍是三家里最小的。{belowUs} 个地区低于美国价。',
  },
  'gemini:ai-plus': {
    blurb:
      'Google AI Plus 是美国 $4.99/月的入门档。全球最低在{lowCountry}：{lowLocal}，折合 {lowPrice}，只有美国价 {usPrice} 的 {lowPct}%；最高在{highCountry}：{highLocal}，折合 {highPrice}。',
    note:
      'AI Plus 覆盖 {countryCount} 个地区，是 12 个套餐里覆盖最少的之一；没有报价不代表免费。{belowUs} 个地区低于美国价。',
  },
  'gemini:ai-pro': {
    blurb:
      'Google AI Pro 美国 $19.99/月。最低在{lowCountry}：{lowLocal} ≈ {lowPrice}，比美国低 {lowSave}；最高在{highCountry}：{highLocal} ≈ {highPrice}，比美国高 {highMarkup}。',
    note:
      'AI Pro 是 Gemini 的主力档，覆盖 {countryCount} 个地区。{belowUs} 个地区低于美国价，低价带集中在拉美与土耳其。',
  },
  'gemini:web-v1-ai-ultra-100': {
    blurb:
      'Google AI Ultra 100 美国 $99.99/月。最低在{lowCountry}：{lowLocal} ≈ {lowPrice}；最高在{highCountry}：{highLocal} ≈ {highPrice}。这一档只有 {countryCount} 个地区有报价。',
    note:
      'Ultra 100 与 Ultra 200 是两个不同档位，低价地区也不同（印度 vs 玻利维亚）。不要把它们当成同一档比价。',
  },
  'gemini:ai-ultra': {
    blurb:
      'Google AI Ultra 200 美国 $199.99/月。{lowCountry}的 {lowLocal} 折合 {lowPrice}，是全球最低；{highCountry}的 {highLocal} 折合 {highPrice}，是全球最高。{spanPct}% 的价差已经超过一倍。',
    note:
      '每月最低与最高相差 {absGap}，是全部套餐里绝对差额最大的一档。高金额档位的换区收益最大，但支付与条款风险也最高。',
  },
};

/* ===================================================================== */
/* CONFIG — COUNTRY PAGES  (/country/<code>/)                             */
/* ===================================================================== */
/*
 * Only countries with query evidence get a page (scripts/country-evidence.json).
 * Titles are written in the query's own form ("菲律宾 GPT 价格"), never the
 * hub's "全球价格对比" form. The PH/TR/JP copy was carried over unchanged from
 * the former /region/ pages, which now redirect here (see REDIRECTS).
 */

const COUNTRY_FAQ_COMMON = [
  {
    q: '这是官方订阅价，还是 API 中转价？',
    a: `这是官方订阅价，不是 API 中转价：表里是 ChatGPT、Claude、Gemini 官网与 App Store 的月费标价，按月订阅、不按 token 计费。想看同一批模型按 token 计费的 API 中转价格，请看 <a href="${SITE.relayModels}">${SITE.relayModelsLabel}</a>。`,
  },
];

const COUNTRIES = [
  {
    code: 'PH',
    slug: 'ph',
    name: '菲律宾',
    navKey: 'regions',
    title: '菲律宾 GPT 价格 2026：ChatGPT、Claude、Gemini 全部 {planHere} 档人民币价',
    h1: '菲律宾 GPT 价格：ChatGPT Plus {chatgptPlusRankWord}，附 Claude、Gemini 全部套餐',
    description:
      '菲律宾 ChatGPT Plus 折合 {chatgptPlus}，为全球最低；Pro 200 折合 {chatgptPro200}。同页列出 Claude、Gemini 在菲律宾的全部 {planHere} 档原币标价、人民币折算与相对美国指数。',
    keywords: '菲律宾gpt价格,菲律宾chatgpt价格,菲律宾gpt订阅,菲律宾chatgpt plus,菲律宾gpt pro价格,gpt菲律宾价格',
    lede:
      '菲律宾是 ChatGPT 的低价区：Plus 在 {countryCount} 个地区里排第 {chatgptPlusRank} 低，Pro 200 也是全球最低。但 Claude 在菲律宾按美元结算，没有本地价格优势；Gemini 比美国便宜，离全球最低却还有一段距离。',
    sections: [
      {
        h: 'ChatGPT：Plus 与 Pro 200 都是全球最低',
        p: 'ChatGPT Plus 在菲律宾标价 {chatgptPlusLocal}，折合 {chatgptPlus}，美国同档是 {chatgptPlusUS}，低 {chatgptPlusDelta}。Pro 200 同样排第 {chatgptPro200Rank}：{chatgptPro200Local} 折合 {chatgptPro200}，美国价 {chatgptPro200US}。Go 折合 {chatgptGo}，排第 {chatgptGoRank} 低。',
      },
      {
        h: 'Claude：按美元计价，没有本地折扣',
        p: 'Claude 三档在菲律宾都按美元结算：Pro {claudePro}、Max 5x {claudeMax5}、Max 20x {claudeMax20}，在全球排在中位偏贵的一侧。想在菲律宾用 Claude，价格上没有可利用的地区差。',
      },
      {
        h: 'Gemini：比美国便宜，但不是最低',
        p: 'Gemini AI Plus 在菲律宾折合 {geminiPlus}（美国 {geminiPlusUS}），排第 {geminiPlusRank} 低；AI Pro {geminiPro}，排第 {geminiProRank}；AI Ultra 200 {geminiUltra}。真正的全球最低在玻利维亚，不在菲律宾。',
      },
    ],
    /* every hard-written claim in this entry; the build stops if one turns false */
    claims: [
      ['ChatGPT Plus 全球最低', (r) => r.rank.chatgptPlus === 1],
      ['ChatGPT Pro 200 全球最低', (r) => r.rank.chatgptPro200 === 1],
      ['Claude 三档按美元结算', (r) => ['claudePro', 'claudeMax5', 'claudeMax20'].every((k) => r.currency[k] === 'USD')],
      ['Gemini AI Plus 低于美国但不是最低', (r) => r.idx.geminiPlus < 100 && r.rank.geminiPlus > 1],
      ['Gemini 全球最低在玻利维亚', (r) => r.lowCode.geminiPlus === 'BO'],
    ],
    faq: [
      {
        q: '菲律宾的 ChatGPT Plus 真的是全球最低吗？',
        a: '按本站当前数据，菲律宾 {chatgptPlus} 是 {countryCount} 个地区里的最低价。价格每日重建，具体以页面顶部的验证时间为准。',
      },
      {
        q: '在菲律宾订阅需要当地支付方式吗？',
        a: '通常需要菲律宾的支付方式或账单地址；跨区订阅可能违反服务条款。本站只对比标价，不提供代购或跨区方案。',
      },
      {
        q: '菲律宾的 Gemini 便宜吗？',
        a: '比美国低，但不是全球最低：AI Plus {geminiPlus}，全球最低在玻利维亚。Gemini 四档在菲律宾的排名分别为：AI Plus 第 {geminiPlusRank}、AI Pro 第 {geminiProRank}、AI Ultra 100 第 {geminiUltra100Rank}、AI Ultra 200 第 {geminiUltraRank}。',
      },
    ],
  },
  {
    code: 'TR',
    slug: 'tr',
    name: '土耳其',
    navKey: 'regions',
    title: '土耳其 ChatGPT 价格 2026：土区 Plus、Pro 与 Gemini、Claude 全部 {planHere} 档人民币价',
    h1: '土耳其 ChatGPT 价格：Plus 一般，Gemini 才是土区低价点',
    description:
      '土耳其 ChatGPT Plus 折合 {chatgptPlus}，只比美国低 {chatgptPlusDelta}；Gemini AI Plus 折合 {geminiPlus}，全球第 {geminiPlusRank} 低；AI Pro 与 Ultra 200 也都排在前五。',
    keywords: '土耳其 chatgpt 价格,土区chatgpt价格,土耳其 gpt plus 价格,chatgpt pro 土耳其 价格,gemini土区价格',
    lede:
      '土耳其里拉计价让价格随汇率波动。按当前汇率，ChatGPT Plus 折合 {chatgptPlus}，只比美国低一点；Gemini 才是土耳其真正的低价点：AI Plus 全球第 {geminiPlusRank} 低，AI Pro 第 {geminiProRank}，AI Ultra 200 第 {geminiUltraRank}。',
    sections: [
      {
        h: 'ChatGPT：Plus 没有明显优势',
        p: 'ChatGPT Plus 在土耳其标价 {chatgptPlusLocal}，折合 {chatgptPlus}，美国价 {chatgptPlusUS}，差额只有 {chatgptPlusDelta}。Go 折合 {chatgptGo}，排第 {chatgptGoRank}；Pro 100 与 Pro 500 按 {chatgptPro100Local} / {chatgptPro500Local} 结算，没有里拉定价。',
      },
      {
        h: 'Gemini：三档都在全球前五',
        p: 'Gemini AI Plus {geminiPlusLocal} 折合 {geminiPlus}，排第 {geminiPlusRank} 低，比美国低 {geminiPlusDelta}；AI Pro {geminiPro}，排第 {geminiProRank}；AI Ultra 200 {geminiUltra}，排第 {geminiUltraRank}。三家里面，Gemini 在土耳其的低价优势最清楚。',
      },
      {
        h: '汇率风险',
        p: '里拉计价的价格会随汇率变化，本站按数据源的当日汇率折算（汇率日期见页脚）。里拉继续贬值时，折合人民币会下降；但厂商也可能调整本地标价，两者不一定同步。',
      },
    ],
    claims: [
      ['ChatGPT Plus 只比美国低一点', (r) => r.idx.chatgptPlus >= 90 && r.idx.chatgptPlus < 100],
      ['Gemini 三档都在全球前五', (r) => r.rank.geminiPlus <= 5 && r.rank.geminiPro <= 5 && r.rank.geminiUltra <= 5],
      ['AI Pro 与 AI Ultra 200 同名次', (r) => r.rank.geminiPro === r.rank.geminiUltra],
      ['Pro 100 / Pro 500 没有里拉定价', (r) => r.currency.chatgptPro100 === 'USD' && r.currency.chatgptPro500 === 'USD'],
      ['ChatGPT 的低价点是 Go 不是 Plus', (r) => r.idx.chatgptGo < r.idx.chatgptPlus],
    ],
    faq: [
      {
        q: '土耳其的 ChatGPT Plus 便宜吗？',
        a: '不算便宜：折合 {chatgptPlus}，只比美国低 {chatgptPlusDelta}。ChatGPT 在土耳其的低价点是 Go（{chatgptGo}），不是 Plus。',
      },
      {
        q: '土耳其 Gemini 为什么便宜？',
        a: 'Google 给土耳其的本地定价明显低于美国：AI Plus 折合 {geminiPlus}，为全球第 {geminiPlusRank} 低；AI Pro 与 AI Ultra 200 也都排第 {geminiProRank}。这是区域定价，不是限时折扣。',
      },
      {
        q: '里拉价格会变吗？',
        a: '会。本地标价与汇率都可能调整；本站每日重建，汇率日期标在页脚。跨区订阅前先确认当期标价与条款。',
      },
    ],
  },
  {
    code: 'JP',
    slug: 'jp',
    name: '日本',
    navKey: 'regions',
    title: '日区 GPT 价格 2026：日本 ChatGPT、Claude、Gemini 全部 {planHere} 档人民币价',
    h1: '日区 GPT 价格：ChatGPT Plus 排第 {chatgptPlusRank} 低，Claude Pro 排第 {claudeProRank} 低',
    description:
      '日区 ChatGPT Plus 折合 {chatgptPlus}，比美国低 {chatgptPlusDelta}，全球第 {chatgptPlusRank} 低；Pro 200 同样排第 {chatgptPro200Rank}；Claude Pro 折合 {claudePro}，排第 {claudeProRank}。',
    keywords: '日区gpt价格,chatgpt 日区价格,日本chatgpt价格,日区gpt plus价格,日本claude价格,gemini日区价格',
    lede:
      '日区价格接近美国，但普遍低一档：ChatGPT Plus 折合 {chatgptPlus}，排第 {chatgptPlusRank} 低；Pro 200 排第 {chatgptPro200Rank}；Claude Pro 的日元价折合 {claudePro}，排第 {claudeProRank}。日本的优势更多在支付与网络稳定，而不在价差。',
    sections: [
      {
        h: 'ChatGPT：Plus 与 Pro 200 都在前五',
        p: 'ChatGPT Plus 在日本标价 {chatgptPlusLocal}，折合 {chatgptPlus}，美国价 {chatgptPlusUS}，低 {chatgptPlusDelta}。Pro 200 标价 {chatgptPro200Local}，折合 {chatgptPro200}，同样排第 {chatgptPro200Rank}。Go 折合 {chatgptGo}，排第 {chatgptGoRank}，优势很小。',
      },
      {
        h: 'Claude：日元定价，全球第三低',
        p: 'Claude Pro 在日本按日元计价：{claudeProLocal}，折合 {claudePro}，排第 {claudeProRank} 低。Max 5x 与 Max 20x 则按美元结算，与全球中位价持平。',
      },
      {
        h: 'Gemini：Plus 与 Pro 低约一成',
        p: 'Gemini AI Plus 折合 {geminiPlus}，排第 {geminiPlusRank}；AI Pro {geminiPro}，排第 {geminiProRank}；AI Ultra 200 {geminiUltra}。日本不是 Gemini 的最低价地区；AI Plus 与 AI Pro 比美国便宜约一成，Ultra 200 则基本持平。',
      },
    ],
    claims: [
      ['Plus 与 Pro 200 都在前五', (r) => r.rank.chatgptPlus <= 5 && r.rank.chatgptPro200 <= 5],
      ['Plus 与 Pro 200 同名次', (r) => r.rank.chatgptPlus === r.rank.chatgptPro200],
      ['Claude Pro 全球第三低', (r) => r.rank.claudePro === 3],
      ['Max 两档按美元结算', (r) => r.currency.claudeMax5 === 'USD' && r.currency.claudeMax20 === 'USD'],
      ['Gemini Plus/Pro 低约一成', (r) => [r.idx.geminiPlus, r.idx.geminiPro].every((v) => v >= 85 && v <= 95)],
      ['Gemini Ultra 200 与美国基本持平', (r) => r.idx.geminiUltra >= 97 && r.idx.geminiUltra <= 103],
    ],
    faq: [
      {
        q: '日区的 ChatGPT Plus 便宜吗？',
        a: '比美国低 {chatgptPlusDelta}，折合 {chatgptPlus}，在 {countryCount} 个地区里排第 {chatgptPlusRank} 低。不是最低价，但属于偏低的一档。',
      },
      {
        q: '日本标价含税吗？',
        a: '日本官网按含税价标价。数据源对多数标明“含税”的官网价同时给出不含税金额，本站人民币折算用的是数据源的计价金额（finalMonthlyCny），所以这些官网档位的折合价会比按标价直接换算低一些；App Store 价格的含税情况数据源未标明，按标价折算。具体以结账页为准。',
      },
      {
        q: '在日本订 Claude 还是 ChatGPT 划算？',
        a: '按当前数据，Claude Pro 折合 {claudePro}，ChatGPT Plus 折合 {chatgptPlus}；两者差距不大，选择应看模型与额度需求，而不是价差。',
      },
    ],
  },
  {
    code: 'BO',
    slug: 'bo',
    name: '玻利维亚',
    navKey: 'regions',
    title: '玻利维亚 GPT 价格 2026：ChatGPT、Gemini、Claude 全部 {planHere} 档人民币价',
    h1: '玻利维亚 GPT 价格：ChatGPT 按美元计价，Gemini AI Plus {geminiPlusRankWord}',
    description:
      '玻利维亚 ChatGPT Plus 按 {chatgptPlusLocal} 计价，折合 {chatgptPlus}，与美国同价；Gemini AI Plus 折合 {geminiPlus}，{geminiPlusRankWord}。{planHere} 档原币标价、人民币折算与相对美国指数一页列完。',
    keywords: '玻利维亚gpt价格,chatgpt 玻利维亚,玻利维亚 chatgpt,玻利维亚gemini,玻利维亚 gpt',
    lede:
      '玻利维亚的低价只属于 Gemini：AI Plus、AI Pro、AI Ultra 200 用玻利维亚诺（BOB）计价，AI Plus 折合 {geminiPlus}，{geminiPlusRankWord}。ChatGPT 在玻利维亚按美元结算，Plus {chatgptPlusLocal} 折合 {chatgptPlus}，与美国价 {chatgptPlusUS} 一致；整体价格指数 {index}，在 {indexTotal} 个可比地区里排第 {indexRank} 低。',
    sections: [
      {
        h: 'ChatGPT：按美元结算，没有本地折扣',
        p: 'ChatGPT Plus 在玻利维亚标价 {chatgptPlusLocal}，折合 {chatgptPlus}，美国同档 {chatgptPlusUS}；Pro 200 {chatgptPro200Local}，折合 {chatgptPro200}。唯一低于美国的是 Go：{chatgptGoLocal} 折合 {chatgptGo}，排第 {chatgptGoRank} 低。搜“玻利维亚 GPT 价格”的读者要知道，ChatGPT 在这里不是低价区。',
      },
      {
        h: 'Gemini：本币定价，三档全球最低',
        p: 'Gemini AI Plus {geminiPlusLocal} 折合 {geminiPlus}，比美国 {geminiPlusUS} 低 {geminiPlusDelta}；AI Pro {geminiProLocal} 折合 {geminiPro}，排第 {geminiProRank} 低；AI Ultra 200 {geminiUltraLocal} 折合 {geminiUltra}，排第 {geminiUltraRank} 低。AI Ultra 100 是例外：{geminiUltra100} 排第 {geminiUltra100Rank}，最低在别处。',
      },
      {
        h: 'Claude：美元价，与美国持平',
        p: 'Claude 三档在玻利维亚都按美元结算：Pro {claudePro}、Max 5x {claudeMax5}、Max 20x {claudeMax20}，与美国价相同。价格指数里的低分，几乎全部来自 Gemini。',
      },
    ],
    claims: [
      ['ChatGPT Plus 与美国同价、按美元', (r) => r.currency.chatgptPlus === 'USD' && Math.abs(r.idx.chatgptPlus - 100) < 0.5],
      ['ChatGPT 只有 Go 低于美国', (r) => r.idx.chatgptGo < 99.5 && ['chatgptPlus', 'chatgptPro100', 'chatgptPro200', 'chatgptPro500'].every((k) => r.idx[k] >= 99.5)],
      ['Gemini 三档全球最低', (r) => r.rank.geminiPlus === 1 && r.rank.geminiPro === 1 && r.rank.geminiUltra === 1],
      ['Gemini 三档约为美国六成', (r) => [r.idx.geminiPlus, r.idx.geminiPro, r.idx.geminiUltra].every((v) => v >= 50 && v <= 70)],
      ['AI Ultra 100 不是最低', (r) => r.rank.geminiUltra100 > 1],
      ['Claude 三档与美国同价', (r) => ['claudePro', 'claudeMax5', 'claudeMax20'].every((k) => r.currency[k] === 'USD' && Math.abs(r.idx[k] - 100) < 0.5)],
      ['App Store 的 Gemini 按美元、比官网贵', (r) => r.appStoreUsdDearer.gemini],
    ],
    faq: [
      {
        q: '玻利维亚的 ChatGPT 便宜吗？',
        a: '不便宜。ChatGPT Plus 在玻利维亚按 {chatgptPlusLocal} 计价，折合 {chatgptPlus}，与美国价相同，在 {countryCount} 个地区里排第 {chatgptPlusRank}。只有 Go（{chatgptGo}）低于美国。',
      },
      {
        q: '为什么玻利维亚的价格指数这么低？',
        a: 'Gemini 在玻利维亚用本币定价：AI Plus {geminiPlus}、AI Pro {geminiPro}、AI Ultra 200 {geminiUltra}，三档都只有美国价的六成左右。ChatGPT 与 Claude 按美元结算，没有拉低指数。',
      },
      {
        q: '玻利维亚的 Gemini 在 App Store 也这么便宜吗？',
        a: '不是。数据源里玻利维亚 App Store 的 Gemini 按美元计价，比官网的玻利维亚诺价贵；表中取的是两者中的较低价，也就是官网价。',
      },
    ],
  },
  {
    code: 'SG',
    slug: 'sg',
    name: '新加坡',
    navKey: 'regions',
    title: '新加坡 GPT 价格 2026：ChatGPT、Claude、Gemini 全部 {planHere} 档人民币价',
    h1: '新加坡 GPT 价格：Plus 折合 {chatgptPlus}，比美国贵',
    description:
      '新加坡 ChatGPT Plus {chatgptPlusLocal} 折合 {chatgptPlus}，比美国 {chatgptPlusUS} 高 {chatgptPlusDelta}；Claude 三档在 {countryCount} 个地区里排最贵一端。{planHere} 档新元标价、人民币折算与相对美国指数。',
    keywords: '新加坡gpt价格,chatgpt 新加坡 价格,gpt新加坡价格,新加坡chatgpt plus,新加坡claude价格',
    lede:
      '新加坡不是低价区：ChatGPT Plus 标价 {chatgptPlusLocal}，折合 {chatgptPlus}，比美国 {chatgptPlusUS} 高 {chatgptPlusDelta}；Claude Pro 折合 {claudePro}，在 {countryCount} 个地区里排第 {claudeProRank}。整体价格指数 {index}（美国 = 100），在 {indexTotal} 个可比地区里排第 {indexRank}。',
    sections: [
      {
        h: 'ChatGPT：新元定价，略高于美国',
        p: 'ChatGPT Plus {chatgptPlusLocal} 折合 {chatgptPlus}，排第 {chatgptPlusRank} 低；Pro 200 {chatgptPro200Local} 折合 {chatgptPro200}，排第 {chatgptPro200Rank}。Go 折合 {chatgptGo}，与美国基本持平。',
      },
      {
        h: 'Claude：三档都在最贵的一端',
        p: 'Claude 在新加坡用新元定价：Pro {claudeProLocal} 折合 {claudePro}，Max 5x {claudeMax5}，Max 20x {claudeMax20}，三档在 {countryCount} 个地区里分别排第 {claudeProRank}、{claudeMax5Rank}、{claudeMax20Rank}。',
      },
      {
        h: 'Gemini：同样高于美国',
        p: 'Gemini AI Plus 折合 {geminiPlus}（美国 {geminiPlusUS}），AI Pro {geminiPro}，AI Ultra 200 {geminiUltra}，都比美国价高。Gemini 的低价在玻利维亚、土耳其这类本币定价更低的市场。',
      },
    ],
    claims: [
      ['ChatGPT Plus 比美国贵', (r) => r.idx.chatgptPlus > 100.5],
      ['Go 与美国基本持平', (r) => r.idx.chatgptGo >= 95 && r.idx.chatgptGo <= 105],
      ['Claude 三档在最贵一端', (r) => ['claudePro', 'claudeMax5', 'claudeMax20'].every((k) => r.rank[k] >= r.total[k] - 4)],
      ['Gemini 三档都比美国贵', (r) => ['geminiPlus', 'geminiPro', 'geminiUltra'].every((k) => r.idx[k] > 100.5)],
      ['没有一档明显低于美国', (r) => Object.values(r.idx).every((v) => v >= 95)],
      ['整体指数高于美国', (r) => r.index > 100],
    ],
    faq: [
      {
        q: '新加坡的 ChatGPT Plus 多少钱？',
        a: '{chatgptPlusLocal}/月，折合 {chatgptPlus}，比美国价 {chatgptPlusUS} 高 {chatgptPlusDelta}，在 {countryCount} 个地区里排第 {chatgptPlusRank} 低。',
      },
      {
        q: '新加坡订阅 AI 比美国便宜吗？',
        a: '不便宜。新加坡的价格指数是 {index}（美国 = 100），高于美国；{planHere} 档里只有少数几档与美国持平，没有一档明显更低。',
      },
      {
        q: '新加坡的标价含税吗？',
        a: '数据源对多数新加坡报价没有标明含税情况，本站按标价折算，不做税率估算。实际结账金额以官方结账页为准。',
      },
    ],
  },
];

/* Product × country pages. Built only where country-evidence.json clears the
 * combo rule; the copy lives here, the decision lives in the evidence file. */
const COUNTRY_PRODUCT_COPY = {
  'PH:chatgpt': {
    title: '菲律宾 ChatGPT Plus / Pro 价格 2026：官网与 App Store 五档人民币价',
    h1: '菲律宾 ChatGPT Plus、Pro 价格：官网与 App Store 逐档对比',
    description:
      '菲律宾 ChatGPT Plus 官网 {plusWebLocal} 折合 {plusWeb}，App Store {plusAppLocal} 折合 {plusApp}；Pro 200 官网折合 {pro200Web}，{pro200RankWord}。Go、Plus、Pro 100/200/500 两个渠道逐档列出。',
    keywords: '菲律宾gpt pro价格,菲律宾 chatgpt plus 价格,菲律宾chatgpt价格,菲律宾 chatgpt pro,gpt pro 菲律宾,chatgpt 菲律宾价格',
    lede:
      'ChatGPT 在菲律宾的五档都有官网（web）与 App Store 两个价格。Plus 官网标价 {plusWebLocal}，按数据源计价金额折合 {plusWeb}，{plusRankWord}；App Store 标价 {plusAppLocal}，折合 {plusApp}。Pro 200 官网 {pro200WebLocal} 折合 {pro200Web}，{pro200RankWord}。{cheaperChannelNote}',
    faq: [
      {
        q: '菲律宾 ChatGPT Plus 多少钱？',
        a: '官网标价 {plusWebLocal}，折合 {plusWeb}/月；App Store 标价 {plusAppLocal}，折合 {plusApp}/月。美国 Plus 为 {plusUS}。',
      },
      {
        q: '菲律宾 ChatGPT Pro 多少钱？',
        a: 'Pro 100 官网折合 {pro100Web}，Pro 200 官网折合 {pro200Web}（{pro200RankWord}），Pro 500 官网折合 {pro500Web}。App Store 价格见上表，三档都比官网贵。',
      },
      {
        q: '为什么 App Store 标价更低，折合人民币反而更贵？',
        a: '官网价在数据源里标明“含税”，并给出了不含税的计价金额，本站按这个金额折算；App Store 价格的含税情况未标明，按标价折算。两个渠道的折算口径不同，所以 Plus 的 App Store 标价 {plusAppLocal} 虽然低于官网 {plusWebLocal}，折合人民币却更高。',
      },
    ],
  },
};

/* Old URLs that moved. Each becomes a noindex redirect stub, not a page. */
const REDIRECTS = [
  { from: '/region/ph/', to: '/country/ph/' },
  { from: '/region/tr/', to: '/country/tr/' },
  { from: '/region/jp/', to: '/country/jp/' },
];

/* ===================================================================== */
/* CONFIG — CHEAPEST + METHOD                                             */
/* ===================================================================== */

const CHEAPEST = {
  navKey: 'cheapest',
  path: '/cheapest/',
  title: '哪个地区订阅 AI 最便宜？2026 低价区排名与全球价格指数',
  description:
    '把 ChatGPT、Claude、Gemini 共 {planCount} 个套餐在各地区的折合价除以美国价，得到价格指数（美国=100）。{indexTop1} 指数 {indexTop1Value} 最低，{indexBottom1} 最高。',
  keywords: 'gpt低价区,chatgpt低价区,gpt哪个区最便宜,chatgpt哪个区最便宜,gpt最便宜的地区,chatgpt最便宜的国家,ai订阅哪个区便宜',
  zoneTopN: 3,
  h1: '哪个地区订阅 AI 最便宜？',
  lede:
    '单看一个套餐容易被个别档位带偏。我们把 12 个套餐在各地区的折合价分别除以美国价，再对有 {minPlans} 个以上套餐报价的地区取平均，得到“价格指数”（美国 = 100）。指数越低，整体订阅越便宜。按当前数据，{indexTop1}指数 {indexTop1Value} 最低，{indexBottom1}指数 {indexBottom1Value} 最高；数据核验日期 {updatedDate}。',
  faq: [
    {
      q: '价格指数是怎么算的？',
      a: '对每个地区、每个有报价的套餐，用当地折合人民币价除以该套餐的美国价，得到比值；再对该地区全部可比套餐取算术平均，乘以 100。美国 = 100。只统计至少有 {minPlans} 个套餐有报价的地区，避免样本过少。',
    },
    {
      q: '指数最低的地区就一定最划算吗？',
      a: '不一定。指数低说明“整体标价低”，但还要看具体套餐是否有报价、支付方式是否可用、税费与续费是否稳定。单套餐的最低价见各套餐页。',
    },
    {
      q: '为什么有的地区指数缺失？',
      a: '该地区可比套餐少于 {minPlans} 个，样本不足，指数不可靠，因此不参与排名，但仍可能在单个套餐页出现。',
    },
  ],
};

const METHOD = {
  navKey: 'method',
  path: '/method/',
  title: '价格数据来源与换算方法 — 订阅价图',
  description:
    '本站价格来自 hvoyai 的官方订阅价格接口，覆盖 ChatGPT、Claude、Gemini 共 {planCount} 个套餐、{countryCount} 个地区；每日重建，含税口径、汇率与取低规则都在这里说明。',
  keywords: 'ai订阅价格数据来源,chatgpt价格换算,官方订阅价格方法',
  h1: '这些价格是怎么来的',
  lede:
    '本站只做一件事：把 ChatGPT、Claude、Gemini 的官方订阅标价按地区摊开，统一折成人民币。覆盖 {planCount} 个套餐、{countryCount} 个地区；价格核验日期 {updatedDate}，汇率日期 {fxDate}。下面是完整的数据口径，方便你核对每一个数字。',
};

/* ===================================================================== */
/* DATA                                                                   */
/* ===================================================================== */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');

const esc = (value) =>
  String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const fmtNum = (n, d = 2) =>
  Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });

const money = (n) => `¥${fmtNum(n, 2)}`;

function fmtLocal(item) {
  const n = Number(item.priceAmount);
  const decimals = Math.abs(n - Math.round(n)) > 0.005 ? 2 : 0;
  return `${item.currencyCode} ${n.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: 2,
  })}`;
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'reference', file), 'utf8'));
}

const productData = PRODUCTS.map((cfg) => {
  const data = readJson(`official-plans-${cfg.key}.json`);
  if (!data.ok) throw new Error(`data for ${cfg.key} is not ok`);
  return { cfg, data };
});

/* country registry (Chinese names from the source) */
const countryMap = new Map();
for (const { data } of productData) {
  for (const region of data.regions ?? []) {
    if (!countryMap.has(region.countryCode)) {
      countryMap.set(region.countryCode, {
        code: region.countryCode,
        zh: region.countryName.zh || region.countryName.en || region.countryCode,
        en: region.countryName.en || region.countryCode,
      });
    }
  }
}
const countryName = (code) => countryMap.get(code)?.zh ?? code;

/* normalise: cheapest channel per country per plan */
const PLANS = [];
const PRODUCT_VIEW = new Map();

for (const { cfg, data } of productData) {
  const plans = data.plans.map((plan) => {
    const slug = plan.planKey === 'web-v1-ai-ultra-100' ? 'ai-ultra-100' : plan.planKey.replace(/-monthly$/, '');
    const view = {
      productKey: cfg.key,
      productName: cfg.name,
      productOrg: cfg.org,
      planKey: plan.planKey,
      planId: plan.planId,
      slug,
      path: `/${cfg.slug}/${slug}/`,
      nameZh: plan.planName.zh || plan.planName.en,
      nameEn: plan.planName.en,
      rows: new Map(),
    };
    PLANS.push(view);
    return view;
  });
  const byKey = new Map(plans.map((p) => [p.planKey, p]));

  for (const item of data.items) {
    if (item.status !== 'available') continue;
    const plan = byKey.get(item.planKey);
    if (!plan) continue;
    const cny = Number.isFinite(item.finalMonthlyCny) ? item.finalMonthlyCny : item.priceAmountCny;
    if (!Number.isFinite(cny)) continue;
    const current = plan.rows.get(item.countryCode);
    if (!current || cny < current.cny) {
      plan.rows.set(item.countryCode, {
        code: item.countryCode,
        cny,
        local: fmtLocal(item),
        channel: item.channelSlug,
        currency: item.currencyCode,
        item,
      });
    }
  }

  const view = {
    ...cfg,
    data,
    plans,
    itemCount: data.items.length,
    sourceUpdatedAt: data.updatedAt,
    fxDate: data.items.find((i) => i.fxDate)?.fxDate ?? data.updatedAt.slice(0, 10),
  };
  PRODUCT_VIEW.set(cfg.key, view);
}

/* enrich rows, compute per-plan stats */
for (const plan of PLANS) {
  const rows = [...plan.rows.values()].map((row) => ({ ...row, country: countryMap.get(row.code) ?? { code: row.code, zh: row.code, en: row.code } }));
  rows.sort((a, b) => a.cny - b.cny || a.code.localeCompare(b.code));
  plan.sorted = rows;
  plan.low = rows[0];
  plan.high = rows[rows.length - 1];
  const us = plan.rows.get('US');
  plan.usCny = us?.cny ?? null;
  plan.countryCount = rows.length;
  plan.spanPct = ((plan.high.cny / plan.low.cny) - 1) * 100;
  plan.belowUs = plan.usCny ? rows.filter((r) => r.cny < plan.usCny - 0.005).length : 0;
  plan.rankOf = new Map(rows.map((r, i) => [r.code, i + 1]));
  plan.name = plan.nameZh;
}

/* country index */
const countryStats = new Map();
for (const plan of PLANS) {
  if (!plan.usCny) continue;
  for (const row of plan.sorted) {
    if (!countryStats.has(row.code)) {
      countryStats.set(row.code, { code: row.code, ratios: [], plans: [], count: 0, best: null });
    }
    const stat = countryStats.get(row.code);
    const ratio = row.cny / plan.usCny;
    stat.ratios.push(ratio);
    stat.plans.push({ plan, ratio, cny: row.cny });
    stat.count += 1;
    if (!stat.best || ratio < stat.best.ratio) stat.best = { plan, ratio, cny: row.cny };
  }
}
for (const stat of countryStats.values()) {
  stat.index = stat.ratios.length
    ? (stat.ratios.reduce((a, b) => a + b, 0) / stat.ratios.length) * 100
    : null;
}
const indexedCountries = [...countryStats.values()]
  .filter((s) => s.index !== null && s.count >= SITE.minPlansForIndex)
  .sort((a, b) => a.index - b.index || a.code.localeCompare(b.code));

/* global stats */
const updatedDate = productData
  .map(({ data }) => data.updatedAt)
  .sort()
  .at(-1)
  .slice(0, 10);
const fxDate = productData.map(({ data }) => data.items.find((i) => i.fxDate)?.fxDate).filter(Boolean).sort().at(-1) ?? updatedDate;
const GLOBAL = {
  planCount: PLANS.length,
  productCount: PRODUCTS.length,
  countryCount: new Set(PLANS.flatMap((p) => [...p.rows.keys()])).size,
  pointCount: productData.reduce((n, { data }) => n + data.items.length, 0),
  comboCount: PLANS.reduce((n, p) => n + p.sorted.length, 0),
  updatedDate,
  updatedCn: `${updatedDate.slice(0, 4)} 年 ${Number(updatedDate.slice(5, 7))} 月 ${Number(updatedDate.slice(8, 10))} 日`,
  fxDate,
  indexedCount: indexedCountries.length,
};

/* plan / product lookup helpers */
const planByPath = new Map(PLANS.map((p) => [p.path, p]));
const plansOf = (productKey) => PRODUCT_VIEW.get(productKey).plans;
const planByKey = (productKey, planKey) => plansOf(productKey).find((p) => p.planKey === planKey);

/* country pages: evidence decides which pages exist */
const EVIDENCE = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts', 'country-evidence.json'), 'utf8'));
for (const c of COUNTRIES) {
  if (!EVIDENCE.countries[c.code]) throw new Error(`country ${c.code} has a page but no query evidence in country-evidence.json`);
  if (EVIDENCE.countries[c.code].slug !== c.slug) throw new Error(`country ${c.code}: slug mismatch with country-evidence.json`);
}
const COMBO_KEYS = Object.entries(EVIDENCE.combos)
  .filter(([, e]) => e.impressions >= EVIDENCE.comboRule.minImpressions && e.planLevelImpressions >= EVIDENCE.comboRule.minPlanLevelImpressions)
  .map(([k]) => k)
  .filter((k) => COUNTRIES.some((c) => c.code === k.split(':')[0]))
  .sort();
for (const k of COMBO_KEYS) {
  if (!COUNTRY_PRODUCT_COPY[k]) throw new Error(`combo ${k} clears the evidence rule but has no COUNTRY_PRODUCT_COPY entry`);
}

function savingsPct(row, base) {
  if (!base) return null;
  return (row.cny / base - 1) * 100;
}

function deltaText(pct) {
  if (pct === null || pct === undefined) return '—';
  if (Math.abs(pct) < 0.5) return '基准';
  return `${pct < 0 ? '低' : '高'} ${Math.abs(pct).toFixed(0)}%`;
}

function deltaHtml(pct) {
  if (pct === null || pct === undefined) return '<span class="delta base">—</span>';
  if (Math.abs(pct) < 0.5) return '<span class="delta base">≈美国</span>';
  return `<span class="delta ${pct < 0 ? 'neg' : 'pos'}">${pct < 0 ? '−' : '+'}${Math.abs(pct).toFixed(0)}%</span>`;
}

function rankWord(rank, total) {
  if (rank === 1) return '全球最低';
  return `全球第 ${rank} 低（共 ${total} 个地区）`;
}

function productVars(productKey) {
  const view = PRODUCT_VIEW.get(productKey);
  const plans = view.plans;
  const lowPlan = plans.reduce((a, b) => (b.low.cny < a.low.cny ? b : a));
  const highPlan = plans.reduce((a, b) => (b.high.cny > a.high.cny ? b : a));
  const gapPlan = plans.reduce((a, b) => (b.spanPct > a.spanPct ? b : a));
  return {
    ...GLOBAL,
    name: view.name,
    org: view.org,
    productKey,
    planCount: plans.length,
    countryCount: new Set(plans.flatMap((p) => [...p.rows.keys()])).size,
    cheapPlan: lowPlan.nameZh,
    cheapPrice: money(lowPlan.low.cny),
    cheapCountry: lowPlan.low.country.zh,
    cheapSavePct: lowPlan.usCny ? `${Math.abs(savingsPct(lowPlan.low, lowPlan.usCny)).toFixed(0)}%` : '—',
    cheapPct: lowPlan.usCny ? ((lowPlan.low.cny / lowPlan.usCny) * 100).toFixed(0) : '—',
    highPlan: highPlan.nameZh,
    highPrice: money(highPlan.high.cny),
    highCountry: highPlan.high.country.zh,
    gapPlan: gapPlan.nameZh,
    gapPct: gapPlan.spanPct.toFixed(0),
  };
}

/* ===================================================================== */
/* HTML HELPERS                                                           */
/* ===================================================================== */

function fill(template, vars) {
  return String(template).replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key) =>
    Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : match
  );
}

const stripTags = (s) => String(s).replace(/<[^>]+>/g, '');

function faqHtml(faq, vars) {
  return `<div class="faq">${faq
    .map(
      (entry) => `<details><summary>${esc(fill(entry.q, vars))}</summary><div class="a"><p>${fill(entry.a, vars)}</p></div></details>`
    )
    .join('\n')}</div>`;
}

function faqLd(faq, vars) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map((entry) => ({
      '@type': 'Question',
      name: stripTags(fill(entry.q, vars)),
      acceptedAnswer: { '@type': 'Answer', text: stripTags(fill(entry.a, vars)) },
    })),
  };
}

function boardLinks(productKey, prefix) {
  return SITE.hvoyaiBoards[productKey]
    .map((b) => `<a href="${b.href}">${esc(prefix)} ${esc(b.label)} 的实际 API 报价 →</a>`)
    .join('\n  ');
}

function funnelCta(productKey) {
  const name = PRODUCTS.find((p) => p.key === productKey).name;
  return `<div class="cta funnel">
  <p><b>订阅之外，也可以按 token 买 API。</b>hvoyai 的模型报价榜按模型列出各家平台的实际 API 单价，和 ${esc(name)} 的订阅月费分开计。</p>
  ${boardLinks(productKey, '看')}
</div>`;
}

/* country name, linked when that country has its own page */
function countryLabel(code) {
  const c = COUNTRIES.find((x) => x.code === code);
  return c ? `<a href="/country/${c.slug}/">${esc(c.name)}</a>` : esc(countryName(code));
}

/* cards for every country page (+ product × country pages for productKey) */
function countryCards(productKey) {
  const cards = [];
  for (const k of COMBO_KEYS) {
    const [code, pk] = k.split(':');
    if (productKey && pk !== productKey) continue;
    const c = COUNTRIES.find((x) => x.code === code);
    cards.push(`<a class="rel" href="/country/${c.slug}/${pk}/"><span>${esc(code)} · ${esc(PRODUCTS.find((p) => p.key === pk).name)}</span><strong>${esc(COUNTRY_PRODUCT_COPY[k].title.split(' 2026')[0])}</strong></a>`);
  }
  for (const c of COUNTRIES) {
    const stat = countryStats.get(c.code);
    cards.push(`<a class="rel" href="/country/${c.slug}/"><span>${esc(c.code)} · 指数 ${stat?.index ? stat.index.toFixed(0) : '—'}</span><strong>${esc(c.title.split(' 2026')[0])}</strong></a>`);
  }
  return cards.join('');
}

function table(headers, rows, caption) {
  return `<div class="table-wrap"><table class="data"><caption class="sr-only">${esc(caption)}</caption><thead><tr>${headers
    .map((h) => `<th scope="col">${h}</th>`)
    .join('')}</tr></thead><tbody>${rows
    .map(
      (cells) =>
        `<tr>${cells
          .map((cell, i) => {
            const value = typeof cell === 'string' ? cell : cell.html;
            const cls = typeof cell === 'object' && cell.cls ? ` class="${cell.cls}"` : '';
            return `<td data-label="${esc(stripTags(headers[i]))}"${cls}>${value}</td>`;
          })
          .join('')}</tr>`
    )
    .join('')}</tbody></table></div>`;
}

function navHtml(current) {
  const items = [
    ['home', '/', '总览'],
    ['chatgpt', '/chatgpt/', 'ChatGPT'],
    ['claude', '/claude/', 'Claude'],
    ['gemini', '/gemini/', 'Gemini'],
    ['cheapest', '/cheapest/', '最低地区'],
    ['plan', '/plan/', '编程套餐'],
    ['method', '/method/', '方法'],
  ];
  return `<nav class="nav" aria-label="主导航">${items
    .map(([key, href, label]) => `<a href="${href}"${key === current ? ' aria-current="page"' : ''}>${label}</a>`)
    .join('')}</nav>`;
}

function breadcrumbHtml(crumbs) {
  return `<nav class="crumbs" aria-label="面包屑"><div class="wrap"><ol>${crumbs
    .map((c, i) =>
      i === crumbs.length - 1
        ? `<li aria-current="page">${esc(c.label)}</li>`
        : `<li><a href="${c.href}">${esc(c.label)}</a></li>`
    )
    .join('')}</ol></div></nav>`;
}

function breadcrumbLd(crumbs) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((c, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: c.label,
      ...(c.href ? { item: SITE.origin + c.href } : {}),
    })),
  };
}

const ldScript = (obj) => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`;

/* Page-typed structured data. Every node carries the data date so search and
 * answer engines can read freshness without parsing the visible meta line. */
function pageLd({ type, name, path: pagePath, description, extra = {}, date = GLOBAL.updatedDate }) {
  return {
    '@context': 'https://schema.org',
    '@type': type,
    name,
    url: SITE.origin + pagePath,
    inLanguage: SITE.lang,
    dateModified: date,
    isPartOf: { '@type': 'WebSite', name: SITE.name, url: SITE.origin + '/' },
    ...(description ? { description } : {}),
    ...extra,
  };
}

function itemListLd(name, items, path) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name,
    url: SITE.origin + path,
    numberOfItems: items.length,
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      ...(item.description ? { description: item.description } : {}),
      ...(item.url ? { url: SITE.origin + item.url } : {}),
    })),
  };
}

function datasetLd({ name, path: pagePath, description, spatialCoverage, variableMeasured }) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Dataset',
    name,
    description,
    url: SITE.origin + pagePath,
    inLanguage: SITE.lang,
    dateModified: GLOBAL.updatedDate,
    temporalCoverage: GLOBAL.updatedDate,
    license: SITE.hvoyai,
    creator: { '@type': 'Organization', name: 'hvoyai', url: SITE.hvoyai },
    isBasedOn: SITE.hvoyai,
    ...(spatialCoverage ? { spatialCoverage } : {}),
    variableMeasured: variableMeasured ?? [
      { '@type': 'PropertyValue', name: '本地货币月费' },
      { '@type': 'PropertyValue', name: '人民币折算月费' },
      { '@type': 'PropertyValue', name: '相对美国价百分比' },
    ],
  };
}

function layout({ pagePath, title, description, keywords, navKey, crumbs, jsonld, main, dataDate = GLOBAL.updatedDate }) {
  const canonical = SITE.origin + pagePath;
  const ogImage = `${SITE.origin}/og-image.svg`;
  return `<!doctype html>
<html lang="${SITE.lang}">
<head>
<meta charset="utf-8">${pagePath === '/' ? '\n<meta name="msvalidate.01" content="3F3A2BFC1FA1ACE91A81E2952DF2CA97" />' : ''}
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="keywords" content="${esc(keywords)}">
<link rel="canonical" href="${canonical}">
<meta name="robots" content="index,follow,max-image-preview:large">
<meta name="googlebot" content="index,follow,max-image-preview:large">
<meta name="bingbot" content="index,follow,max-image-preview:large">
<meta name="theme-color" content="#14201c">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(SITE.name)}">
<meta property="og:locale" content="zh_CN">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${ogImage}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${ogImage}">
<link rel="alternate" hreflang="zh-CN" href="${canonical}">
<link rel="alternate" hreflang="x-default" href="${canonical}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/styles.css">
${(jsonld ?? []).map(ldScript).join('\n')}
<script data-analytics="baidu-tongji">
var _hmt = _hmt || [];
(function() {
  var hm = document.createElement("script");
  hm.src = "https://hm.baidu.com/hm.js?eb76271c887971c9180773581cfcdc00";
  var s = document.getElementsByTagName("script")[0];
  s.parentNode.insertBefore(hm, s);
})();
</script>
</head>
<body>
<a class="skip" href="#main">跳到正文</a>
<header class="masthead">
  <div class="wrap masthead-inner">
    <a class="brand" href="/">
      <span class="brand-mark" aria-hidden="true">¥</span>
      <span class="brand-text"><strong>${esc(SITE.name)}</strong><small>${esc(SITE.latin)}</small></span>
    </a>
    ${navHtml(navKey)}
  </div>
</header>
${crumbs ? breadcrumbHtml(crumbs) : ''}
<main id="main">
${main}
</main>
<footer class="footer">
  <div class="wrap">
    <div class="footer-inner">
      <div>
        <h2>关于</h2>
        <p>${esc(SITE.name)}把 ChatGPT、Claude、Gemini 的官方订阅标价按地区摊开，统一折成人民币。不卖订阅、不做代购，只公开价格与方法。</p>
        <p>价格数据来自 ${esc(SITE.sourceLabel)}；与 OpenAI、Anthropic、Google 无隶属关系。</p>
      </div>
      <div>
        <h2>目录</h2>
        <ul>
          <li><a href="/chatgpt/">ChatGPT 订阅价格</a></li>
          <li><a href="/claude/">Claude 订阅价格</a></li>
          <li><a href="/gemini/">Gemini 订阅价格</a></li>
          <li><a href="/cheapest/">最便宜的地区</a></li>
          <li><a href="/plan/">国内编程套餐对比</a></li>
          <li><a href="/method/">数据方法</a></li>
          ${COUNTRIES.map((c) => `<li><a href="/country/${c.slug}/">${esc(countryAnchor(c))}</a></li>`).join('\n          ')}
          ${COMBO_KEYS.map((k) => `<li><a href="/country/${COUNTRIES.find((c) => c.code === k.split(':')[0]).slug}/${k.split(':')[1]}/">${esc(COUNTRY_PRODUCT_COPY[k].title.split(' 2026')[0])}</a></li>`).join('\n          ')}
        </ul>
      </div>
      <div>
        <h2>数据</h2>
        <ul>
          <li>价格验证：${dataDate}</li>
          <li>汇率日期：${GLOBAL.fxDate}</li>
          <li>覆盖：${GLOBAL.planCount} 个套餐 / ${GLOBAL.countryCount} 个地区</li>
          <li><a href="${SITE.hvoyai}">hvoyai · 官方订阅实时比价</a></li>
        </ul>
      </div>
    </div>
    <div class="footer-bottom">
      <span>${esc(SITE.name)} · ${esc(SITE.latin)}</span>
      <span>${esc(SITE.buildNote)}</span>
    </div>
  </div>
</footer>
</body>
</html>
`;
}

function writePage(pagePath, html) {
  const dir = pagePath === '/' ? DIST : path.join(DIST, pagePath);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), html, 'utf8');
}

/* ===================================================================== */
/* PAGE BUILDERS                                                          */
/* ===================================================================== */

/* ---------- home ---------- */

function buildHome() {
  const plus = planByKey('chatgpt', 'plus-monthly');
  const geminiPlus = planByKey('gemini', 'ai-plus');
  const claudePro = planByKey('claude', 'pro-monthly');
  const claudeFamilyGap = Math.max(...plansOf('claude').map((p) => p.spanPct)).toFixed(0);
  const maxGapPlan = PLANS.reduce((a, b) => (b.spanPct > a.spanPct ? b : a));

  const vars = {
    ...GLOBAL,
    plusLow: money(plus.low.cny),
    plusUS: money(plus.usCny),
    plusLowCountry: plus.low.country.zh,
    plusSave: `${Math.abs(savingsPct(plus.low, plus.usCny)).toFixed(0)}%`,
    geminiLow: money(geminiPlus.low.cny),
    geminiLowCountry: geminiPlus.low.country.zh,
    maxGapMultiple: (maxGapPlan.high.cny / maxGapPlan.low.cny).toFixed(1),
    maxGapPlan: maxGapPlan.nameZh,
    maxGapLowCountry: maxGapPlan.low.country.zh,
    maxGapLow: money(maxGapPlan.low.cny),
    maxGapHighCountry: maxGapPlan.high.country.zh,
    maxGapHigh: money(maxGapPlan.high.cny),
    claudeGap: claudePro.spanPct.toFixed(0),
    claudeFamilyGap,
    claudeLow: money(claudePro.low.cny),
    claudeLowCountry: claudePro.low.country.zh,
    claudeHigh: money(claudePro.high.cny),
    claudeHighCountry: claudePro.high.country.zh,
    indexCoverage: SITE.minPlansForIndex,
    countryPages: COUNTRIES.length,
    countryNames: [...COUNTRIES]
      .sort((a, b) => EVIDENCE.countries[b.code].impressions - EVIDENCE.countries[a.code].impressions)
      .map((c) => c.name)
      .join('、'),
    sellerCount: CODING.sellers.length,
  };

  const heroList = PRODUCTS.map((cfg) => {
    const plans = plansOf(cfg.key);
    const low = plans.reduce((a, b) => (b.low.cny < a.low.cny ? b : a));
    return `<li>
      <div class="p-row"><span class="p-name">${esc(low.nameZh)}</span><span class="p-price">${money(low.low.cny)}<em>/月</em></span></div>
      <div class="p-sub">最低：<b>${esc(low.low.country.zh)}</b> · 美国 ${money(low.usCny)}</div>
    </li>`;
  }).join('');

  const cards = PRODUCTS.map((cfg) => {
    const plans = plansOf(cfg.key);
    const low = plans.reduce((a, b) => (b.low.cny < a.low.cny ? b : a));
    const high = plans.reduce((a, b) => (b.high.cny > a.high.cny ? b : a));
    return `<a class="pcard" href="/${cfg.key}/">
      <span class="kicker">${esc(cfg.kicker)}</span>
      <h3>${esc(cfg.name)}</h3>
      <div class="big">${money(low.low.cny)}<small>/月起</small></div>
      <div class="sub">${esc(low.nameZh)} · ${esc(low.low.country.zh)} · 美国 ${money(low.usCny)}</div>
      <div class="pull">${plans.length} 档，最高 ${esc(high.nameZh)} ${money(high.high.cny)}。各品类的低价地区并不重合，分开看。</div>
      <div class="arrow">看 ${esc(cfg.name)} 全部地区 →</div>
    </a>`;
  }).join('');

  const rows = [];
  for (const cfg of PRODUCTS) {
    for (const plan of plansOf(cfg.key)) {
      rows.push([
        { html: `<span class="tag">${esc(cfg.name)}</span>`, cls: 'tag-cell' },
        { html: `<span class="name"><a href="${plan.path}">${esc(plan.nameZh)}</a></span>`, cls: 'name' },
        { html: money(plan.usCny), cls: 'num' },
        { html: money(plan.low.cny), cls: 'num' },
        { html: `${esc(plan.low.country.zh)} <span class="code">${esc(plan.low.code)}</span>` },
        { html: deltaHtml(savingsPct(plan.low, plan.usCny)), cls: 'num' },
      ]);
    }
  }

  const top = indexedCountries.slice(0, HOME.indexTopN);
  const indexRows = top.map((s, i) => [
    { html: String(i + 1), cls: 'rank' },
    { html: `${esc(countryName(s.code))} <span class="code">${esc(s.code)}</span>` },
    { html: s.index.toFixed(0), cls: 'num' },
    { html: `${s.count} 档`, cls: 'num' },
    { html: `<a href="${s.best.plan.path}">${esc(s.best.plan.nameZh)}</a> ${money(s.best.cny)}` },
  ]);

  const main = `<div class="wrap">
<section class="hero">
  <div>
    <p class="eyebrow">${esc(HOME.eyebrow)}</p>
    <h1>${fill(HOME.h1, vars)}</h1>
    <div class="answer-first"><p class="lede">${fill(HOME.lede, vars)}</p></div>
  </div>
  <aside class="hero-side">
    <div class="pulse">
      <div class="pulse-head">${esc(HOME.heroListTitle)}</div>
      <ul>${heroList}</ul>
      <div class="pulse-foot"><span>更新 ${GLOBAL.updatedDate}</span><span>${GLOBAL.comboCount} 个地区-套餐组合</span></div>
    </div>
  </aside>
</section>

<div class="stat-strip">
  <div class="stat"><b>${GLOBAL.planCount}</b><span>官方套餐</span></div>
  <div class="stat"><b>${GLOBAL.countryCount}</b><span>有报价的地区（并集）</span></div>
  <div class="stat"><b>${GLOBAL.comboCount}</b><span>地区 × 套餐组合</span></div>
  <div class="stat"><b>${GLOBAL.pointCount.toLocaleString('en-US')}</b><span>条渠道报价（含内购）</span></div>
</div>

<section class="section">
  <div class="section-head"><span class="num">00</span><h2>先看三个数字</h2><span class="meta">美国价 = 基准</span></div>
  <div class="facts">
    ${HOME.conclusions
      .map(
        (c) => `<div class="fact"><b>${fill(c.v, vars)}</b><span>${esc(c.k)}</span><p style="margin:6px 0 0;font-size:12.5px;color:#4b5145">${fill(c.d, vars)}</p></div>`
      )
      .join('')}
  </div>
</section>

<section class="section">
  <div class="section-head"><span class="num">${HOME.sections.productsNum}</span><h2>${esc(HOME.sections.productsTitle)}</h2></div>
  <p class="section-intro">${esc(HOME.sections.productsIntro)}</p>
  <div class="card-grid">${cards}</div>
</section>

<section class="section">
  <div class="section-head"><span class="num">${HOME.sections.tableNum}</span><h2>${fill(HOME.sections.tableTitle, vars)}</h2><span class="meta">人民币 / 月</span></div>
  <p class="section-intro">${fill(HOME.sections.tableIntro, vars)}</p>
  ${table(['品类', '套餐', '美国价', '全球最低', '最低地区', '相对美国'], rows, '12 个官方套餐的全球最低价')}
</section>

<section class="section">
  <div class="section-head"><span class="num">${HOME.sections.indexNum}</span><h2>${esc(HOME.sections.indexTitle)}</h2><span class="meta">美国 = 100</span></div>
  <p class="section-intro">${fill(HOME.sections.indexIntro, vars)}</p>
  ${table(['#', '地区', '价格指数', '覆盖套餐', '最划算的套餐'], indexRows, '地区价格指数前八名')}
  <p><a href="/cheapest/">查看 ${GLOBAL.indexedCount} 个地区的完整价格指数 →</a></p>
</section>

<section class="section">
  <div class="section-head"><span class="num">${HOME.sections.countryNum}</span><h2>${fill(HOME.sections.countryTitle, vars)}</h2><span class="meta">美国 = 100</span></div>
  <p class="section-intro">${esc(fill(HOME.sections.countryIntro, vars))}</p>
  <div class="rel-grid">${countryCards()}</div>
</section>

<section class="section">
  <div class="section-head"><span class="num">${HOME.sections.methodNum}</span><h2>${esc(HOME.sections.methodTitle)}</h2></div>
  <div class="prose">
    <p>每个套餐在每个地区先取官网直购与应用内购中的较低价，再把当地货币按数据源当日汇率折成人民币。数据源给出的含税终价优先于不含税标价；税率未知的地区不做估算。全部 ${GLOBAL.pointCount.toLocaleString('en-US')} 条渠道报价、${GLOBAL.comboCount} 个地区-套餐组合，每天重建一次。</p>
    <p>价格是官方订阅的公开标价，不含 API 按量计费，也不含任何中转平台的服务费。完整口径、端点与已知限制在<a href="/method/">方法页</a>。</p>
  </div>
</section>

<section class="section">
  <div class="section-head"><span class="num">${HOME.sections.codingNum}</span><h2>${esc(fill(HOME.sections.codingTitle, vars))}</h2><span class="meta">人民币 / 月</span></div>
  <p class="section-intro">${esc(HOME.sections.codingIntro)}</p>
  <div class="rel-grid">${codingCards()}</div>
</section>

<section class="section">
  <div class="section-head"><span class="num">07</span><h2>常见问题</h2></div>
  ${faqHtml(HOME.faq, vars)}
</section>

<div class="cta">
  <p><b>想要实时价格与逐站对比？</b>hvoyai 的官方订阅页按产品汇总当期标价，本站是它的每日静态快照。订阅之外，也可以按 token 买 API——看全部模型的报价榜。</p>
  <a href="${SITE.hvoyai}">打开 hvoyai 官方订阅价格 →</a>
  <a href="${SITE.hvoyaiLeaderboard}">看全部模型的 API 报价榜 →</a>
</div>
</div>`;

  const jsonld = [
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: SITE.name,
      url: SITE.origin + '/',
      inLanguage: SITE.lang,
      dateModified: GLOBAL.updatedDate,
      description: stripTags(fill(HOME.description, vars)),
    },
    pageLd({
      type: 'WebPage',
      name: fill(HOME.title, vars),
      path: '/',
      description: stripTags(fill(HOME.description, vars)),
    }),
    itemListLd(
      `${GLOBAL.planCount} 个官方套餐的全球最低价`,
      PLANS.map((plan) => ({
        name: `${plan.productName} ${plan.nameZh}`,
        description: `美国价 ${money(plan.usCny)}，全球最低 ${money(plan.low.cny)}（${plan.low.country.zh}）`,
        url: plan.path,
      })),
      '/'
    ),
    faqLd(HOME.faq, vars),
  ];

  return {
    path: '/',
    html: layout({
      pagePath: '/',
      title: fill(HOME.title, vars),
      description: fill(HOME.description, vars),
      keywords: HOME.keywords,
      navKey: 'home',
      crumbs: null,
      jsonld,
      main,
    }),
  };
}

/* ---------- product ---------- */

function buildProduct(cfg) {
  const view = PRODUCT_VIEW.get(cfg.key);
  const plans = view.plans;
  const vars = productVars(cfg.key);
  const plus = planByKey('chatgpt', 'plus-monthly');
  const pro200 = planByKey('chatgpt', 'pro-200');
  const go = planByKey('chatgpt', 'go-monthly');
  const claudePro = planByKey('claude', 'pro-monthly');
  const max5 = planByKey('claude', 'max-5x-monthly');
  const max20 = planByKey('claude', 'max-20x-monthly');
  const gPlus = planByKey('gemini', 'ai-plus');
  const gPro = planByKey('gemini', 'ai-pro');
  const gUltra = planByKey('gemini', 'ai-ultra');
  const gUltra100 = planByKey('gemini', 'web-v1-ai-ultra-100');
  const pro100 = planByKey('chatgpt', 'pro-100');
  const pro500 = planByKey('chatgpt', 'pro-500');
  const pct = (row, base) => (base ? `${Math.abs((row.cny / base - 1) * 100).toFixed(0)}%` : '—');

  Object.assign(vars, {
    usPlus: money(cfg.key === 'gemini' ? gPlus.usCny : plus.usCny),
    plusLow: money(plus.low.cny),
    plusLowCountry: plus.low.country.zh,
    plusLowLocal: plus.low.local,
    plusSavePct: pct(plus.low, plus.usCny),
    pro100LowCountry: pro100.low.country.zh,
    pro500LowCountry: pro500.low.country.zh,
    proLowPair: pro100.low.country.zh === pro500.low.country.zh
      ? pro100.low.country.zh
      : `${pro100.low.country.zh}与${pro500.low.country.zh}`,
    pro500HighCountry: pro500.high.country.zh,
    pro200Low: money(pro200.low.cny),
    pro200High: money(pro200.high.cny),
    pro200HighCountry: pro200.high.country.zh,
    pro200Gap: pro200.spanPct.toFixed(0),
    plusGap: plus.spanPct.toFixed(0),
    goLow: money(go.low.cny),
    goLowCountry: go.low.country.zh,
    goSavePct: pct(go.low, go.usCny),
    usPro: money(claudePro.usCny),
    claudeGap: claudePro.spanPct.toFixed(0),
    claudeHigh: money(claudePro.high.cny),
    claudeHighCountry: claudePro.high.country.zh,
    maxLowCountry: max20.low.country.zh,
    max20Low: money(max20.low.cny),
    max5Low: money(max5.low.cny),
    geminiGap: gUltra.spanPct.toFixed(0),
    ultraHigh: money(gUltra.high.cny),
    ultraHighCountry: gUltra.high.country.zh,
    ultraGap: (gUltra.high.cny / gUltra.low.cny).toFixed(1),
    ultra100LowCountry: gUltra100.low.country.zh,
    proLow: money(gPro.low.cny),
    gPlusCount: gPlus.countryCount,
    gUltra100Count: gUltra100.countryCount,
    gOtherCount: gPro.countryCount,
  });

  const facts = [
    { b: money(plans.reduce((a, b) => (b.low.cny < a.low.cny ? b : a)).low.cny), s: `最低套餐 · ${plans.reduce((a, b) => (b.low.cny < a.low.cny ? b : a)).nameZh}` },
    { b: `${money(plans[0].usCny)}–${money(plans.at(-1).usCny)}`, s: '美国价区间' },
    { b: money(plans.reduce((a, b) => (b.high.cny > a.high.cny ? b : a)).high.cny), s: `最高套餐 · ${plans.reduce((a, b) => (b.high.cny > a.high.cny ? b : a)).nameZh}` },
  ];

  const rows = plans.map((plan, i) => [
    { html: String(i + 1), cls: 'rank' },
    { html: `<a href="${plan.path}"><strong>${esc(plan.nameZh)}</strong></a>`, cls: 'name' },
    { html: money(plan.usCny), cls: 'num' },
    { html: money(plan.low.cny), cls: 'num' },
    { html: `${esc(plan.low.country.zh)} <span class="code">${esc(plan.low.code)}</span>` },
    { html: money(plan.high.cny), cls: 'num' },
    { html: `${esc(plan.high.country.zh)} <span class="code">${esc(plan.high.code)}</span>` },
    { html: `${plan.spanPct.toFixed(0)}%`, cls: 'num' },
  ]);

  const planCards = plans
    .map(
      (plan) => `<a class="rel" href="${plan.path}"><span>${esc(plan.nameEn)}</span><strong>${esc(plan.nameZh)} · ${money(plan.low.cny)} 起</strong></a>`
    )
    .join('');

  const main = `<div class="wrap">
<header class="page-head">
  <p class="eyebrow">${esc(cfg.kicker)} · ${GLOBAL.updatedDate}</p>
  <h1>${fill(cfg.h1, vars)}</h1>
  <div class="answer-first"><p class="lede">${fill(cfg.lede, vars)}</p>
  <div class="meta-line"><span>套餐 <b>${plans.length}</b></span><span>地区 <b>${vars.countryCount}</b></span><span>价格验证 <b>${GLOBAL.updatedDate}</b></span></div></div>
</header>

${funnelCta(cfg.key)}

<div class="facts">
  ${facts.map((f) => `<div class="fact"><b>${f.b}</b><span>${esc(f.s)}</span></div>`).join('')}
</div>

<div class="prose">
  ${cfg.intro.map((p) => `<p>${fill(p, vars)}</p>`).join('\n')}
</div>

<section class="section" style="padding-top:8px">
  <div class="section-head"><span class="num">01</span><h2>各套餐：最低价、最高价与价差</h2><span class="meta">人民币 / 月</span></div>
  ${table(['#', '套餐', '美国价', '全球最低', '最低地区', '全球最高', '最高地区', '价差'], rows, `${cfg.name} 各套餐价格区间`)}
</section>

<section class="section">
  <div class="section-head"><span class="num">02</span><h2>逐档细看</h2></div>
  <div class="rel-grid">${planCards}</div>
</section>

<section class="section">
  <div class="section-head"><span class="num">03</span><h2>价格规律</h2></div>
  <div class="prose">
    ${cfg.analysis.map((a) => `<h3>${esc(a.h)}</h3><p>${fill(a.p, vars)}</p>`).join('\n')}
  </div>
</section>

<section class="section">
  <div class="section-head"><span class="num">04</span><h2>按国家看 ${esc(cfg.name)} 价格</h2></div>
  <div class="rel-grid">${countryCards(cfg.key)}</div>
</section>

<section class="section">
  <div class="section-head"><span class="num">05</span><h2>常见问题</h2></div>
  ${faqHtml(cfg.faq, vars)}
</section>

<div class="cta">
  <p><b>${esc(cfg.name)} 的实时官方价格</b>在 hvoyai 的官方订阅页按产品汇总；本站是每日生成的静态快照。按 token 计费的 API 单价另看模型报价榜。</p>
  <a href="${SITE.hvoyaiPlans(cfg.key)}">在 hvoyai 查看 ${esc(cfg.name)} 订阅价格 →</a>
  ${boardLinks(cfg.key, '或看')}
</div>
</div>`;

  const crumbs = [
    { label: '总览', href: '/' },
    { label: cfg.name, href: `/${cfg.slug}/` },
  ];

  return {
    path: `/${cfg.slug}/`,
    html: layout({
      pagePath: `/${cfg.slug}/`,
      title: fill(cfg.title, vars),
      description: fill(cfg.description, vars),
      keywords: cfg.keywords,
      navKey: cfg.navKey,
      crumbs,
      jsonld: [
        pageLd({
          type: 'CollectionPage',
          name: fill(cfg.title, vars),
          path: `/${cfg.slug}/`,
          description: stripTags(fill(cfg.description, vars)),
          extra: { numberOfItems: plans.length },
        }),
        breadcrumbLd(crumbs),
        itemListLd(
          `${cfg.name} 各套餐价格区间`,
          plans.map((plan) => ({
            name: `${plan.nameZh}`,
            description: `美国价 ${money(plan.usCny)}，全球最低 ${money(plan.low.cny)}（${plan.low.country.zh}）`,
            url: plan.path,
          })),
          `/${cfg.slug}/`
        ),
        faqLd(cfg.faq, vars),
      ],
      main,
    }),
  };
}

/* ---------- plan ---------- */

function buildPlan(plan) {
  const cfg = PRODUCTS.find((p) => p.key === plan.productKey);
  const copy = PLAN_COPY[`${plan.productKey}:${plan.planKey}`];
  if (!copy) throw new Error(`missing PLAN_COPY for ${plan.productKey}:${plan.planKey}`);

  const vars = {
    ...GLOBAL,
    productName: cfg.name,
    planName: plan.nameZh,
    planNameEn: plan.nameEn,
    countryCount: plan.countryCount,
    lowCountry: plan.low.country.zh,
    lowLocal: plan.low.local,
    lowPrice: money(plan.low.cny),
    highCountry: plan.high.country.zh,
    highLocal: plan.high.local,
    highPrice: money(plan.high.cny),
    usPrice: plan.usCny ? money(plan.usCny) : '—',
    spanPct: plan.spanPct.toFixed(0),
    absGap: planetMoney(Math.abs(plan.high.cny - plan.low.cny)),
    belowUs: plan.belowUs,
    lowSave: plan.usCny ? `${Math.abs(savingsPct(plan.low, plan.usCny)).toFixed(0)}%` : '—',
    lowPct: plan.usCny ? ((plan.low.cny / plan.usCny) * 100).toFixed(0) : '—',
    highMarkup: plan.usCny ? `${Math.abs(savingsPct(plan.high, plan.usCny)).toFixed(0)}%` : '—',
    annualGap: plan.usCny ? planetMoney(Math.abs(plan.usCny - plan.low.cny) * 12) : '—',
  };

  const ladderRows = plan.sorted.slice(0, 10);
  const maxPrice = ladderRows.at(-1).cny;
  const ladder = `<ol class="ladder">${ladderRows
    .map(
      (row, i) => `<li>
    <span class="l-rank">${String(i + 1).padStart(2, '0')}</span>
    <span class="l-name">${esc(row.country.zh)} <span class="code">${esc(row.code)}</span></span>
    <span class="l-bar"><i style="width:${((row.cny / maxPrice) * 100).toFixed(1)}%"></i></span>
    <span class="l-price">${money(row.cny)}</span>
  </li>`
    )
    .join('')}</ol>`;

  const rows = plan.sorted.map((row, i) => [
    { html: String(i + 1), cls: 'rank' },
    { html: `${countryLabel(row.code)} <span class="code">${esc(row.code)}</span>` },
    { html: esc(row.local), cls: 'num' },
    { html: `<span title="按 ${GLOBAL.fxDate} 汇率折算">${money(row.cny)}</span>`, cls: 'num' },
    { html: deltaHtml(savingsPct(row, plan.usCny)), cls: 'num' },
  ]);

  const siblings = plansOf(plan.productKey)
    .filter((p) => p.planKey !== plan.planKey)
    .map((p) => `<a class="rel" href="${p.path}"><span>${esc(p.nameEn)}</span><strong>${esc(p.nameZh)} · ${money(p.low.cny)} 起</strong></a>`)
    .join('');

  const faq = [
    {
      q: `${plan.nameZh} 在哪个地区最便宜？`,
      a: `${plan.low.country.zh}：${plan.low.local}，折合 ${money(plan.low.cny)}/月，在 ${plan.countryCount} 个地区中${plan.rankOf.get(plan.low.code) === 1 ? '最低' : `排第 ${plan.rankOf.get(plan.low.code)} 低`}。美国同档 ${vars.usPrice}。`,
    },
    {
      q: `${plan.nameZh} 的人民币价格含税吗？`,
      a: '数据源能识别含税终价时采用含税金额；无法识别的地区按当地标价折算，不做税率估算。跨境订阅时，实际结账金额可能另加当地税费。',
    },
    {
      q: `可以按最低价地区订阅 ${plan.nameZh} 吗？`,
      a: '多数官方订阅要求当地的支付方式或账单地址，跨区购买可能违反服务条款。本站只做标价对比，不提供代购，也不建议为价差承担账号风险。',
    },
    {
      q: '价格多久更新一次？',
      a: `每天重建。当前价格验证时间为 ${GLOBAL.updatedDate}，汇率折算日期为 ${GLOBAL.fxDate}。`,
    },
  ];

  const main = `<div class="wrap">
<header class="page-head">
  <p class="eyebrow">${esc(cfg.name)} · ${esc(plan.nameEn)} · ${GLOBAL.updatedDate}</p>
  <h1>${esc(plan.nameZh)} 价格：全球 ${plan.countryCount} 个地区对比</h1>
  <div class="answer-first"><p class="lede">${fill(copy.blurb, vars)}</p>
  <div class="meta-line"><span>美国价 <b>${vars.usPrice}</b></span><span>报价地区 <b>${plan.countryCount}</b></span><span>价格验证 <b>${GLOBAL.updatedDate}</b></span></div></div>
</header>

${funnelCta(plan.productKey)}

<div class="facts four">
  <div class="fact"><b>${money(plan.low.cny)}</b><span>全球最低 · ${esc(plan.low.country.zh)}</span></div>
  <div class="fact"><b>${vars.usPrice}</b><span>美国价</span></div>
  <div class="fact"><b>${money(plan.high.cny)}</b><span>全球最高 · ${esc(plan.high.country.zh)}</span></div>
  <div class="fact"><b>${plan.spanPct.toFixed(0)}%</b><span>最低到最高的价差</span></div>
</div>

<section class="section" style="padding-top:8px">
  <div class="section-head"><span class="num">01</span><h2>最便宜的十个地区</h2><span class="meta">人民币 / 月</span></div>
  ${ladder}
</section>

<section class="section">
  <div class="section-head"><span class="num">02</span><h2>全部 ${plan.countryCount} 个地区</h2><span class="meta">按人民币升序</span></div>
  ${table(['#', '地区', '当地标价', '折合人民币/月', '相对美国'], rows, `${plan.nameZh} 在 ${plan.countryCount} 个地区的价格`)}
  <p class="section-intro">“当地标价”是数据源给出的本地货币金额；“折合人民币”按 ${GLOBAL.fxDate} 的汇率计算。两者都保留，方便核对。</p>
</section>

<section class="section">
  <div class="section-head"><span class="num">03</span><h2>怎么读这张表</h2></div>
  <div class="prose">
    <p>${fill(copy.note, vars)}</p>
    <div class="callout"><p><b>口径：</b>同一地区、同一套餐，官网直购与应用内购取较低价；人民币按数据源汇率折算；含税终价优先。美国价作为基准列。</p></div>
    <p>不同地区的标价含税情况不同：美国标价通常不含销售税，欧洲、日本通常含税。所以“折合人民币”适合横向看趋势，不等于你在结账页看到的最终金额。实际支付还取决于账单地址、支付方式与当期汇率。</p>
  </div>
</section>

<section class="section">
  <div class="section-head"><span class="num">04</span><h2>常见问题</h2></div>
  ${faqHtml(faq, vars)}
</section>

<section class="section">
  <div class="section-head"><span class="num">05</span><h2>${esc(cfg.name)} 的其他套餐</h2></div>
  <div class="rel-grid">${siblings}</div>
</section>

<div class="cta">
  <p><b>${esc(plan.nameZh)} 的实时官方价</b>以 hvoyai 官方订阅页为准；本站每天把当期价格固化成静态页面。按 token 计费的 API 单价另看模型报价榜。</p>
  <a href="${SITE.hvoyaiPlans(plan.productKey)}">在 hvoyai 查看 ${esc(cfg.name)} 订阅价格 →</a>
  ${boardLinks(plan.productKey, '或看')}
</div>
</div>`;

  const crumbs = [
    { label: '总览', href: '/' },
    { label: cfg.name, href: `/${cfg.slug}/` },
    { label: plan.nameZh, href: plan.path },
  ];

  const title = `${plan.nameZh} 价格 2026：全球 ${plan.countryCount} 个地区最低价（人民币）`;
  const description = `${plan.nameZh}（${cfg.name}）在美国 ${vars.usPrice}/月，全球最低在${plan.low.country.zh} ${money(plan.low.cny)}，最高在${plan.high.country.zh} ${money(plan.high.cny)}。${plan.countryCount} 个地区逐条对比，每日更新。`;

  return {
    path: plan.path,
    html: layout({
      pagePath: plan.path,
      title,
      description,
      keywords: `${plan.nameZh.toLowerCase()}价格,${cfg.name.toLowerCase()}价格,${plan.nameZh} 各地区价格,${plan.nameZh} 多少钱,${cfg.name.toLowerCase()}订阅价格`,
      navKey: cfg.navKey,
      crumbs,
      jsonld: [
        pageLd({
          type: 'WebPage',
          name: title,
          path: plan.path,
          description,
        }),
        breadcrumbLd(crumbs),
        datasetLd({
          name: `${plan.nameZh} 各地区价格`,
          path: plan.path,
          description: `${plan.nameZh} 在 ${plan.countryCount} 个地区的本地月费与人民币折算，最低 ${money(plan.low.cny)}（${plan.low.country.zh}），最高 ${money(plan.high.cny)}（${plan.high.country.zh}）。`,
          spatialCoverage: { '@type': 'Place', name: `${plan.countryCount} 个地区` },
        }),
        itemListLd(
          `${plan.nameZh} 各地区价格（按人民币升序）`,
          plan.sorted.map((row) => ({
            name: `${plan.nameZh} · ${row.country.zh}`,
            description: `${row.local}（折合 ${money(row.cny)}/月）`,
            url: plan.path,
          })),
          plan.path
        ),
        faqLd(faq, vars),
      ],
      main,
    }),
  };
}

function planetMoney(n) {
  return `¥${fmtNum(n, 2)}`;
}

/* ---------- country ---------- */

const COUNTRY_PLAN_VARS = {
  chatgptGo: ['chatgpt', 'go-monthly'],
  chatgptPlus: ['chatgpt', 'plus-monthly'],
  chatgptPro100: ['chatgpt', 'pro-100'],
  chatgptPro200: ['chatgpt', 'pro-200'],
  chatgptPro500: ['chatgpt', 'pro-500'],
  claudePro: ['claude', 'pro-monthly'],
  claudeMax5: ['claude', 'max-5x-monthly'],
  claudeMax20: ['claude', 'max-20x-monthly'],
  geminiPlus: ['gemini', 'ai-plus'],
  geminiPro: ['gemini', 'ai-pro'],
  geminiUltra: ['gemini', 'ai-ultra'],
  geminiUltra100: ['gemini', 'web-v1-ai-ultra-100'],
};

const countryPath = (c) => `/country/${c.slug}/`;
const comboPath = (c, productKey) => `/country/${c.slug}/${productKey}/`;
/* query-shaped anchor text = the title up to the year */
const countryAnchor = (c) => c.title.split(' 2026')[0];
const idxOf = (row, plan) => (plan.usCny ? (row.cny / plan.usCny) * 100 : null);

/* every raw channel quote for one country × plan, cheapest first */
function channelQuotes(code, plan) {
  const data = PRODUCT_VIEW.get(plan.productKey).data;
  return data.items
    .filter((i) => i.countryCode === code && i.planKey === plan.planKey && i.status === 'available')
    .map((item) => ({
      channel: item.channelSlug,
      local: fmtLocal(item),
      basisLocal: `${item.currencyCode} ${Number(item.finalPriceAmount ?? item.priceAmount).toLocaleString('en-US', { maximumFractionDigits: 2 })}`,
      exTax: item.taxTreatment === 'included' && Number.isFinite(item.finalPriceAmount) && item.finalPriceAmount < item.priceAmount - 0.005,
      tax: item.taxTreatment,
      currency: item.currencyCode,
      amount: Number(item.priceAmount),
      cny: Number.isFinite(item.finalMonthlyCny) ? item.finalMonthlyCny : item.priceAmountCny,
    }))
    .filter((q) => Number.isFinite(q.cny))
    .sort((a, b) => a.cny - b.cny || a.channel.localeCompare(b.channel));
}

const CHANNEL_ZH = { web_direct: '官网', app_store: 'App Store' };
const TAX_ZH = { included: '标价含税', excluded: '标价不含税', unknown: '未标明' };

function countryVars(country) {
  const vars = { ...GLOBAL, countryName: country.name, regionCode: country.code };
  const raw = { rank: {}, idx: {}, total: {}, currency: {}, lowCode: {}, appStoreUsdDearer: {} };
  for (const [prefix, [product, planKey]] of Object.entries(COUNTRY_PLAN_VARS)) {
    const plan = planByKey(product, planKey);
    const row = plan.rows.get(country.code);
    const rank = plan.rankOf.get(country.code);
    vars[prefix] = row ? money(row.cny) : '无报价';
    vars[`${prefix}Local`] = row ? row.local : '无报价';
    vars[`${prefix}US`] = plan.usCny ? money(plan.usCny) : '—';
    vars[`${prefix}Rank`] = row ? rank : '—';
    vars[`${prefix}RankWord`] = row ? rankWord(rank, plan.countryCount) : '无报价';
    vars[`${prefix}Delta`] = row && plan.usCny ? `${Math.abs(savingsPct(row, plan.usCny)).toFixed(0)}%` : '—';
    vars[`${prefix}Idx`] = row && plan.usCny ? idxOf(row, plan).toFixed(0) : '—';
    if (row) {
      raw.rank[prefix] = rank;
      raw.idx[prefix] = idxOf(row, plan);
      raw.total[prefix] = plan.countryCount;
      raw.currency[prefix] = row.currency;
    }
    raw.lowCode[prefix] = plan.low.code;
  }
  for (const cfg of PRODUCTS) {
    const pairs = plansOf(cfg.key).map((plan) => {
      const q = channelQuotes(country.code, plan);
      return { web: q.find((x) => x.channel === 'web_direct'), app: q.find((x) => x.channel === 'app_store') };
    }).filter((p) => p.web && p.app);
    raw.appStoreUsdDearer[cfg.key] = pairs.length > 0 && pairs.every((p) => p.app.currency === 'USD' && p.app.cny > p.web.cny);
  }
  const stat = countryStats.get(country.code);
  const indexPos = indexedCountries.findIndex((s) => s.code === country.code);
  vars.index = stat?.index ? stat.index.toFixed(0) : '—';
  vars.indexRank = indexPos >= 0 ? indexPos + 1 : '—';
  vars.indexTotal = indexedCountries.length;
  raw.index = stat?.index ?? null;
  vars.countryPlanCount = stat?.count ?? 0;
  vars.planHere = PLANS.filter((p) => p.rows.has(country.code)).length;
  vars.countryCount = planByKey('chatgpt', 'plus-monthly').countryCount;
  for (const [claim, test] of country.claims ?? []) {
    if (!test(raw)) throw new Error(`country ${country.code}: copy claim no longer true in the data: "${claim}" — update COUNTRIES copy`);
  }
  return vars;
}

function countryFunnel(productKeys, lead) {
  return `<div class="cta funnel">
  <p>${lead}</p>
  ${productKeys
    .map((k) => `<a href="${SITE.hvoyaiPlans(k)}">在 hvoyai 查看 ${esc(PRODUCTS.find((p) => p.key === k).name)} 官方订阅实时价 →</a>`)
    .join('\n  ')}
</div>`;
}

function buildCountry(country) {
  const vars = countryVars(country);
  const pagePath = countryPath(country);

  const rows = [];
  for (const cfg of PRODUCTS) {
    for (const plan of plansOf(cfg.key)) {
      const row = plan.rows.get(country.code);
      if (!row) continue;
      rows.push({
        plan,
        cfg,
        row,
        cells: [
          { html: `<span class="tag">${esc(cfg.name)}</span>` },
          { html: `<a href="${plan.path}">${esc(plan.nameZh)}</a>`, cls: 'name' },
          { html: esc(row.local), cls: 'num' },
          { html: money(row.cny), cls: 'num' },
          { html: money(plan.usCny), cls: 'num' },
          { html: idxOf(row, plan).toFixed(0), cls: 'num' },
          { html: `${plan.rankOf.get(country.code)}/${plan.countryCount}`, cls: 'num' },
        ],
      });
    }
  }

  const combos = COMBO_KEYS.filter((k) => k.startsWith(`${country.code}:`)).map((k) => {
    const productKey = k.split(':')[1];
    return { productKey, path: comboPath(country, productKey), copy: COUNTRY_PRODUCT_COPY[k] };
  });
  const faq = [...country.faq, ...COUNTRY_FAQ_COMMON];

  const main = `<div class="wrap">
<header class="page-head">
  <p class="eyebrow">国家 · ${esc(country.code)} · ${GLOBAL.updatedDate}</p>
  <h1>${esc(fill(country.h1, vars))}</h1>
  <div class="answer-first"><p class="lede">${fill(country.lede, vars)}</p>
  <div class="meta-line"><span>有报价的套餐 <b>${vars.planHere}</b></span><span>价格指数 <b>${vars.index}（美国=100）</b></span><span>价格验证 <b>${GLOBAL.updatedDate}</b></span></div></div>
</header>

${countryFunnel(['chatgpt', 'claude', 'gemini'], `<b>${esc(country.name)}的实时价格</b>以 hvoyai 官方订阅页为准；本页是 ${GLOBAL.updatedDate} 的静态快照，每天重建。`)}

<div class="facts">
  <div class="fact"><b>${vars.chatgptPlus}</b><span>ChatGPT Plus · ${esc(vars.chatgptPlusRankWord)}</span></div>
  <div class="fact"><b>${vars.claudePro}</b><span>Claude Pro · ${esc(vars.claudeProRankWord)}</span></div>
  <div class="fact"><b>${vars.geminiPlus}</b><span>Gemini AI Plus · ${esc(vars.geminiPlusRankWord)}</span></div>
</div>

<section class="section" style="padding-top:8px">
  <div class="section-head"><span class="num">01</span><h2>${esc(country.name)}的全部 ${vars.planHere} 档价格</h2><span class="meta">人民币 / 月 · 美国 = 100</span></div>
  ${table(['品类', '套餐', '当地标价', '人民币/月', '美国价', '相对美国指数', '当地排名'], rows.map((r) => r.cells), `${country.name} ChatGPT、Claude、Gemini 各套餐的原币标价、人民币折算与相对美国指数`)}
  <p class="section-intro">“相对美国指数”= ${esc(country.name)}折合价 ÷ 美国同档折合价 × 100，低于 100 即比美国便宜。“当地排名”是该套餐在全部有报价地区里按人民币从低到高的名次。同一套餐取官网与 App Store 中折合更低的一个；人民币按 ${GLOBAL.fxDate} 汇率折算。</p>
</section>

<section class="section">
  <div class="section-head"><span class="num">02</span><h2>逐家看</h2></div>
  <div class="prose">
    ${country.sections.map((s) => `<h3>${esc(s.h)}</h3><p>${fill(s.p, vars)}</p>`).join('\n')}
  </div>
</section>
${combos.length ? `
<section class="section">
  <div class="section-head"><span class="num">03</span><h2>分渠道细看</h2></div>
  <div class="rel-grid">${combos
    .map((c) => `<a class="rel" href="${c.path}"><span>${esc(country.code)} · ${esc(PRODUCTS.find((p) => p.key === c.productKey).name)}</span><strong>${esc(c.copy.title.split(' 2026')[0])}：官网与 App Store 逐档对比</strong></a>`)
    .join('')}</div>
</section>
` : ''}
<section class="section">
  <div class="section-head"><span class="num">${combos.length ? '04' : '03'}</span><h2>常见问题</h2></div>
  ${faqHtml(faq, vars)}
</section>

<section class="section">
  <div class="section-head"><span class="num">${combos.length ? '05' : '04'}</span><h2>其他国家与低价区</h2></div>
  <div class="rel-grid">${COUNTRIES.filter((c) => c.code !== country.code)
    .map((c) => `<a class="rel" href="${countryPath(c)}"><span>${esc(c.code)}</span><strong>${esc(countryAnchor(c))}</strong></a>`)
    .join('')}<a class="rel" href="/cheapest/"><span>INDEX</span><strong>低价区排名与全部地区价格指数</strong></a></div>
</section>

<div class="cta">
  <p><b>想看三家各自的全部地区？</b>产品页列出每一档在所有地区的最低与最高价。订阅之外，也可以按 token 买 API——看 hvoyai 的模型报价榜。</p>
  ${PRODUCTS.map((p) => `<a href="/${p.slug}/">${esc(p.name)} 订阅价格（全部地区）→</a>`).join('\n  ')}
  <a href="${SITE.hvoyaiLeaderboard}">看全部模型的 API 报价榜 →</a>
</div>
</div>`;

  const crumbs = [
    { label: '总览', href: '/' },
    { label: countryAnchor(country), href: pagePath },
  ];
  const title = fill(country.title, vars);
  const description = fill(country.description, vars);

  return {
    path: pagePath,
    html: layout({
      pagePath,
      title,
      description,
      keywords: country.keywords,
      navKey: 'regions',
      crumbs,
      jsonld: [
        pageLd({ type: 'WebPage', name: title, path: pagePath, description: stripTags(description) }),
        breadcrumbLd(crumbs),
        datasetLd({
          name: `${country.name} ChatGPT、Claude、Gemini 订阅价格`,
          path: pagePath,
          description: `${country.name}的 AI 官方订阅价格：${rows.length} 个套餐的原币标价、人民币折算与相对美国指数。`,
          spatialCoverage: { '@type': 'Country', name: country.name, identifier: country.code },
          variableMeasured: [
            { '@type': 'PropertyValue', name: '本地货币月费' },
            { '@type': 'PropertyValue', name: '人民币折算月费' },
            { '@type': 'PropertyValue', name: '相对美国指数（美国 = 100）' },
          ],
        }),
        itemListLd(
          `${country.name}各套餐价格`,
          rows.map((r) => ({
            name: `${r.cfg.name} ${r.plan.nameZh}`,
            description: `${r.row.local}，折合 ${money(r.row.cny)}/月，相对美国指数 ${idxOf(r.row, r.plan).toFixed(0)}`,
            url: r.plan.path,
          })),
          pagePath
        ),
        faqLd(faq, vars),
      ],
      main,
    }),
  };
}

/* ---------- product × country ---------- */

function buildCountryProduct(country, productKey) {
  const copy = COUNTRY_PRODUCT_COPY[`${country.code}:${productKey}`];
  const cfg = PRODUCTS.find((p) => p.key === productKey);
  const pagePath = comboPath(country, productKey);
  const plans = plansOf(productKey).filter((p) => p.rows.has(country.code));

  const perPlan = plans.map((plan) => {
    const quotes = channelQuotes(country.code, plan);
    return {
      plan,
      quotes,
      web: quotes.find((q) => q.channel === 'web_direct'),
      app: quotes.find((q) => q.channel === 'app_store'),
      best: plan.rows.get(country.code),
      rank: plan.rankOf.get(country.code),
    };
  });

  const vars = { ...GLOBAL, countryName: country.name, productName: cfg.name };
  const key = (plan) => ({ 'go-monthly': 'go', 'plus-monthly': 'plus', 'pro-100': 'pro100', 'pro-200': 'pro200', 'pro-500': 'pro500' }[plan.planKey] ?? plan.slug.replace(/-/g, ''));
  for (const p of perPlan) {
    const k = key(p.plan);
    vars[`${k}Web`] = p.web ? money(p.web.cny) : '无报价';
    vars[`${k}WebLocal`] = p.web ? p.web.local : '无报价';
    vars[`${k}App`] = p.app ? money(p.app.cny) : '无报价';
    vars[`${k}AppLocal`] = p.app ? p.app.local : '无报价';
    vars[`${k}US`] = money(p.plan.usCny);
    vars[`${k}RankWord`] = rankWord(p.rank, p.plan.countryCount);
  }
  const webCheaper = perPlan.filter((p) => p.web && p.app && p.web.cny < p.app.cny);
  vars.cheaperChannelNote =
    webCheaper.length === perPlan.length
      ? `${perPlan.length} 档都是官网折合更低，App Store 每档都更贵。`
      : `${webCheaper.length} 档官网折合更低，其余 ${perPlan.length - webCheaper.length} 档 App Store 更低或只有一个渠道。`;

  /* claims hard-written in the copy */
  const pros = perPlan.filter((p) => /^pro-/.test(p.plan.planKey));
  const plus = perPlan.find((p) => p.plan.planKey === 'plus-monthly');
  const checks = [
    ['Pro 三档 App Store 都比官网贵', pros.length === 3 && pros.every((p) => p.web && p.app && p.app.cny > p.web.cny)],
    ['Plus 的 App Store 标价更低但折合更高', plus?.web && plus?.app && plus.app.currency === plus.web.currency && plus.app.amount < plus.web.amount && plus.app.cny > plus.web.cny],
    ['Plus 官网价标明含税并给出不含税金额', plus?.web?.exTax === true],
  ];
  for (const [claim, okay] of checks) {
    if (!okay) throw new Error(`${pagePath}: copy claim no longer true in the data: "${claim}" — update COUNTRY_PRODUCT_COPY`);
  }

  const rows = [];
  for (const p of perPlan) {
    for (const q of p.quotes) {
      rows.push([
        { html: `<a href="${p.plan.path}">${esc(p.plan.nameZh)}</a>`, cls: 'name' },
        { html: esc(CHANNEL_ZH[q.channel] ?? q.channel) },
        { html: esc(q.local), cls: 'num' },
        { html: esc(q.exTax ? `${q.basisLocal}（不含税）` : q.basisLocal), cls: 'num' },
        { html: money(q.cny), cls: 'num' },
        { html: esc(TAX_ZH[q.tax] ?? q.tax) },
        { html: q === p.quotes[0] ? '<b>取这个</b>' : '—' },
      ]);
    }
  }

  const summaryRows = perPlan.map((p) => [
    { html: `<a href="${p.plan.path}">${esc(p.plan.nameZh)}</a>`, cls: 'name' },
    { html: money(p.best.cny), cls: 'num' },
    { html: money(p.plan.usCny), cls: 'num' },
    { html: idxOf(p.best, p.plan).toFixed(0), cls: 'num' },
    { html: `${p.rank}/${p.plan.countryCount}`, cls: 'num' },
    { html: `${esc(p.plan.low.country.zh)} ${money(p.plan.low.cny)}` },
  ]);

  const faq = [...copy.faq, ...COUNTRY_FAQ_COMMON];
  const title = fill(copy.title, vars);
  const description = fill(copy.description, vars);

  const main = `<div class="wrap">
<header class="page-head">
  <p class="eyebrow">国家 × 产品 · ${esc(country.code)} · ${esc(cfg.name)} · ${GLOBAL.updatedDate}</p>
  <h1>${esc(fill(copy.h1, vars))}</h1>
  <div class="answer-first"><p class="lede">${fill(copy.lede, vars)}</p>
  <div class="meta-line"><span>套餐 <b>${perPlan.length}</b></span><span>渠道报价 <b>${rows.length}</b></span><span>价格验证 <b>${GLOBAL.updatedDate}</b></span></div></div>
</header>

${funnelCta(productKey)}

<section class="section" style="padding-top:8px">
  <div class="section-head"><span class="num">01</span><h2>五档 × 两个渠道</h2><span class="meta">人民币 / 月</span></div>
  ${table(['套餐', '渠道', '标价', '数据源计价金额', '折合人民币/月', '含税情况', '本站取价'], rows, `${country.name} ${cfg.name} 各套餐的官网与 App Store 报价`)}
  <p class="section-intro">“数据源计价金额”是 hvoyai 接口用于折算的金额：官网价标明含税、且接口给出了不含税金额时（表中注“不含税”），按不含税金额折算；其余报价按标价折算。所以两个渠道的人民币不能只看标价比较。每档取折合更低的一个渠道，人民币按 ${GLOBAL.fxDate} 汇率。</p>
</section>

<section class="section">
  <div class="section-head"><span class="num">02</span><h2>和美国、和全球最低比</h2><span class="meta">美国 = 100</span></div>
  ${table(['套餐', `${esc(country.name)}最低`, '美国价', '相对美国指数', '全球排名', '全球最低地区'], summaryRows, `${country.name} ${cfg.name} 各套餐与美国价、全球最低价的对比`)}
</section>

<section class="section">
  <div class="section-head"><span class="num">03</span><h2>常见问题</h2></div>
  ${faqHtml(faq, vars)}
</section>

<section class="section">
  <div class="section-head"><span class="num">04</span><h2>相关页面</h2></div>
  <div class="rel-grid"><a class="rel" href="${countryPath(country)}"><span>${esc(country.code)}</span><strong>${esc(countryAnchor(country))}（三家全部套餐）</strong></a><a class="rel" href="/${cfg.slug}/"><span>${esc(cfg.name)}</span><strong>${esc(cfg.name)} 订阅价格（全部地区）</strong></a><a class="rel" href="/cheapest/"><span>INDEX</span><strong>低价区排名与全部地区价格指数</strong></a></div>
</section>

<div class="cta">
  <p><b>${esc(country.name)} ${esc(cfg.name)} 的实时官方价</b>以 hvoyai 官方订阅页为准；本页每天把当期价格固化成静态页面。按 token 计费的 API 单价另看模型报价榜。</p>
  <a href="${SITE.hvoyaiPlans(productKey)}">在 hvoyai 查看 ${esc(cfg.name)} 订阅价格 →</a>
  ${boardLinks(productKey, '或看')}
</div>
</div>`;

  const crumbs = [
    { label: '总览', href: '/' },
    { label: countryAnchor(country), href: countryPath(country) },
    { label: copy.title.split(' 2026')[0], href: pagePath },
  ];

  return {
    path: pagePath,
    extraMoney: perPlan.flatMap((p) => p.quotes.map((q) => q.cny)),
    html: layout({
      pagePath,
      title,
      description,
      keywords: copy.keywords,
      navKey: 'regions',
      crumbs,
      jsonld: [
        pageLd({ type: 'WebPage', name: title, path: pagePath, description: stripTags(description) }),
        breadcrumbLd(crumbs),
        datasetLd({
          name: `${country.name} ${cfg.name} 官网与 App Store 报价`,
          path: pagePath,
          description: `${country.name} ${cfg.name} ${perPlan.length} 个套餐、${rows.length} 条渠道报价的标价、计价金额与人民币折算。`,
          spatialCoverage: { '@type': 'Country', name: country.name, identifier: country.code },
          variableMeasured: [
            { '@type': 'PropertyValue', name: '本地货币标价' },
            { '@type': 'PropertyValue', name: '数据源计价金额' },
            { '@type': 'PropertyValue', name: '人民币折算月费' },
            { '@type': 'PropertyValue', name: '渠道（官网 / App Store）' },
          ],
        }),
        itemListLd(
          `${country.name} ${cfg.name} 各套餐价格`,
          perPlan.map((p) => ({
            name: `${cfg.name} ${p.plan.nameZh} · ${country.name}`,
            description: `最低 ${money(p.best.cny)}/月（${CHANNEL_ZH[p.quotes[0].channel]}），${rankWord(p.rank, p.plan.countryCount)}`,
            url: p.plan.path,
          })),
          pagePath
        ),
        faqLd(faq, vars),
      ],
      main,
    }),
  };
}

/* ---------- redirect stubs for moved URLs ---------- */

function buildRedirect({ from, to }) {
  const target = SITE.origin + to;
  return `<!doctype html>
<html lang="${SITE.lang}">
<head>
<meta charset="utf-8">
<title>页面已迁移 — ${esc(SITE.name)}</title>
<meta name="robots" content="noindex,follow">
<link rel="canonical" href="${target}">
<meta http-equiv="refresh" content="0; url=${to}">
</head>
<body>
<p>本页已迁移到 <a href="${to}">${esc(target)}</a>。</p>
</body>
</html>
`;
}

/* ---------- cheapest ---------- */

function buildCheapest() {
  const top = indexedCountries[0];
  const bottom = indexedCountries.at(-1);
  const median = indexedCountries[Math.floor(indexedCountries.length / 2)];
  const vars = {
    ...GLOBAL,
    minPlans: SITE.minPlansForIndex,
    indexTop1: countryName(top.code),
    indexTop1Value: top.index.toFixed(0),
    indexBottom1: countryName(bottom.code),
    indexBottom1Value: bottom.index.toFixed(0),
  };

  const perPlan = [];
  for (const cfg of PRODUCTS) {
    for (const plan of plansOf(cfg.key)) {
      perPlan.push([
        { html: `<span class="tag">${esc(cfg.name)}</span>` },
        { html: `<a href="${plan.path}">${esc(plan.nameZh)}</a>`, cls: 'name' },
        { html: `${esc(plan.low.country.zh)} <span class="code">${esc(plan.low.code)}</span>` },
        { html: money(plan.low.cny), cls: 'num' },
        { html: money(plan.usCny), cls: 'num' },
        { html: deltaHtml(savingsPct(plan.low, plan.usCny)), cls: 'num' },
        { html: `${esc(plan.high.country.zh)} ${money(plan.high.cny)}` },
        { html: `${plan.spanPct.toFixed(0)}%`, cls: 'num' },
      ]);
    }
  }

  const indexRows = indexedCountries.map((s, i) => [
    { html: String(i + 1), cls: 'rank' },
    { html: `${countryLabel(s.code)} <span class="code">${esc(s.code)}</span>` },
    { html: s.index.toFixed(0), cls: 'num' },
    { html: `${s.count} 档`, cls: 'num' },
    { html: `<a href="${s.best.plan.path}">${esc(s.best.plan.nameZh)}</a> ${money(s.best.cny)}` },
  ]);

  /* 低价区: every plan, sorted by its lowest CNY price, with the N cheapest regions */
  const zoneN = CHEAPEST.zoneTopN;
  const zoneRows = [...PLANS]
    .sort((a, b) => a.low.cny - b.low.cny || a.path.localeCompare(b.path))
    .map((plan) => [
      { html: `<span class="tag">${esc(plan.productName)}</span>` },
      { html: `<a href="${plan.path}">${esc(plan.nameZh)}</a>`, cls: 'name' },
      ...plan.sorted.slice(0, zoneN).map((row) => ({ html: `${countryLabel(row.code)} ${money(row.cny)}` })),
      { html: money(plan.usCny), cls: 'num' },
    ]);
  const zoneHeaders = ['品类', '套餐', ...Array.from({ length: zoneN }, (_, i) => `低价区 ${i + 1}`), '美国价'];

  const tally = new Map();
  for (const plan of PLANS) {
    tally.set(plan.low.code, (tally.get(plan.low.code) ?? 0) + 1);
  }
  const tallySorted = [...tally.entries()].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]);
  const tallyText = tallySorted
    .map(([code, n]) => `<li><b>${esc(countryName(code))}（${esc(code)}）</b>：${n} 个套餐的全球最低价</li>`)
    .join('');

  const main = `<div class="wrap">
<header class="page-head">
  <p class="eyebrow">PRICE INDEX · ${GLOBAL.updatedDate}</p>
  <h1>${esc(CHEAPEST.h1)}</h1>
  <div class="answer-first"><p class="lede">${fill(CHEAPEST.lede, vars)}</p>
  <div class="meta-line"><span>可比地区 <b>${GLOBAL.indexedCount}</b></span><span>基准 <b>美国 = 100</b></span><span>价格验证 <b>${GLOBAL.updatedDate}</b></span></div></div>
</header>

<div class="facts">
  <div class="fact"><b>${top.index.toFixed(0)}</b><span>最低指数 · ${esc(countryName(top.code))}</span></div>
  <div class="fact"><b>${median.index.toFixed(0)}</b><span>中位指数 · ${esc(countryName(median.code))}</span></div>
  <div class="fact"><b>${bottom.index.toFixed(0)}</b><span>最高指数 · ${esc(countryName(bottom.code))}</span></div>
</div>

<section class="section" style="padding-top:8px">
  <div class="section-head"><span class="num">01</span><h2>每个套餐的最低地区</h2><span class="meta">人民币 / 月</span></div>
  ${table(['品类', '套餐', '最低地区', '最低价', '美国价', '相对美国', '最高地区/价', '价差'], perPlan, '每个套餐的全球最低价')}
</section>

<section class="section">
  <div class="section-head"><span class="num">02</span><h2>低价区一览：${GLOBAL.planCount} 个套餐按人民币排序</h2><span class="meta">每档前 ${zoneN} 个低价区</span></div>
  <p class="section-intro">“GPT 低价区”要看具体哪一档：下表把全部 ${GLOBAL.planCount} 个套餐按全球最低折合价从低到高排，每档列出折合价最低的前 ${zoneN} 名。有单独国家页的地区可以点进去看当地全部套餐。</p>
  ${table(zoneHeaders, zoneRows, `全部 ${GLOBAL.planCount} 个套餐的低价区（按最低人民币价排序）`)}
</section>

<section class="section">
  <div class="section-head"><span class="num">03</span><h2>完整价格指数：${GLOBAL.indexedCount} 个地区</h2><span class="meta">美国 = 100，越低越便宜</span></div>
  ${table(['#', '地区', '价格指数', '覆盖套餐', '最划算的套餐'], indexRows, '全球地区价格指数排名')}
</section>

<section class="section">
  <div class="section-head"><span class="num">04</span><h2>反复出现的低价地区</h2></div>
  <div class="prose">
    <p>把 12 个套餐各自的最低地区数一遍，重复出现的地区比单次上榜更值得注意：</p>
    <ul>${tallyText}</ul>
    <p>这些地区并非统一低价：ChatGPT 的低价盘偏东南亚与拉美，Claude 偏巴基斯坦与新西兰，Gemini 偏玻利维亚、土耳其与印度。所谓“最便宜的地区”，要看你买哪一档。</p>
  </div>
</section>

<section class="section">
  <div class="section-head"><span class="num">05</span><h2>按国家看</h2></div>
  <div class="rel-grid">${countryCards()}</div>
</section>

<section class="section">
  <div class="section-head"><span class="num">06</span><h2>常见问题</h2></div>
  ${faqHtml(CHEAPEST.faq, vars)}
</section>

<div class="cta">
  <p><b>只看某一个套餐？</b>每个套餐页都有全部地区的逐条价格与排名，比指数更直接。想看按 token 计费的实际 API 单价，去 hvoyai 的模型报价榜。</p>
  <a href="/chatgpt/plus/">从 ChatGPT Plus 开始 →</a>
  <a href="${SITE.hvoyaiLeaderboard}">看全部模型的 API 报价榜 →</a>
</div>
</div>`;

  const crumbs = [{ label: '总览', href: '/' }, { label: '最便宜的地区', href: CHEAPEST.path }];

  return {
    path: CHEAPEST.path,
    html: layout({
      pagePath: CHEAPEST.path,
      title: fill(CHEAPEST.title, vars),
      description: fill(CHEAPEST.description, vars),
      keywords: CHEAPEST.keywords,
      navKey: 'cheapest',
      crumbs,
      jsonld: [
        pageLd({
          type: 'CollectionPage',
          name: fill(CHEAPEST.title, vars),
          path: CHEAPEST.path,
          description: stripTags(fill(CHEAPEST.description, vars)),
          extra: { numberOfItems: indexedCountries.length },
        }),
        breadcrumbLd(crumbs),
        itemListLd(
          '全球地区价格指数排名（美国 = 100）',
          indexedCountries.map((s) => ({
            name: `${countryName(s.code)}（${s.code}）`,
            description: `价格指数 ${s.index.toFixed(0)}，可比套餐 ${s.count} 个`,
          })),
          CHEAPEST.path
        ),
        faqLd(CHEAPEST.faq, vars),
      ],
      main,
    }),
  };
}

/* ---------- method ---------- */

function buildMethod() {
  const vars = { ...GLOBAL };
  const main = `<div class="wrap">
<header class="page-head">
  <p class="eyebrow">METHOD · ${GLOBAL.updatedDate}</p>
  <h1>${esc(METHOD.h1)}</h1>
  <div class="answer-first"><p class="lede">${fill(METHOD.lede, vars)}</p>
  <div class="meta-line"><span>套餐 <b>${GLOBAL.planCount}</b></span><span>地区 <b>${GLOBAL.countryCount}</b></span><span>汇率日期 <b>${GLOBAL.fxDate}</b></span></div></div>
</header>

<div class="prose">
  <h2>数据来源</h2>
  <p>价格来自 hvoyai 的官方订阅价格接口（official-ai-plans，version 2），覆盖三个产品：ChatGPT（5 个套餐）、Claude（3 个套餐）、Gemini（4 个套餐）。每次同步取得三份 JSON，包含每个套餐在每个地区的本地货币标价、含税/不含税金额、汇率与价格核验时间。</p>
  <p>本站在构建时把这些数据烘焙进静态 HTML；页面不在浏览器里请求任何数据，也不依赖客户端脚本。每天一次同步、重建、发布。</p>

  <h2>取价规则</h2>
  <ul>
    <li>每个“套餐 × 地区”取官网直购（web_direct）与应用内购（app_store）中的较低价；两者的差额通常来自应用商店抽成与本地定价。</li>
    <li>只统计状态为 available 的报价；无报价的地区留空，不用估算值补齐。</li>
    <li>人民币金额优先采用数据源的含税终价（finalMonthlyCny）；能识别含税金额时采用含税口径，税率未知时按标价计，不做估算。</li>
    <li>汇率采用数据源给出的 fxRateToCny，汇率日期为 ${GLOBAL.fxDate}。汇率每天变化，跨日对比请以当天页面为准。</li>
  </ul>

  <h2>价格指数</h2>
  <p>对每个地区、每个有报价的套餐，用当地折合人民币价除以该套餐的美国价，再取平均并乘以 100。美国 = 100；低于 100 表示整体比美国便宜。只统计至少 ${SITE.minPlansForIndex} 个套餐有报价的地区（当前 ${GLOBAL.indexedCount} 个），样本不足的地区不排名。</p>

  <h2>已知限制</h2>
  <ul>
    <li>含税口径并不完全统一：美国标价通常不含销售税，欧洲与日本通常含税。横向比较适合看趋势，不等于结账页金额。</li>
    <li>本地标价与汇率都可能调整；数据源的核验时间与汇率日期分别标在页脚，页面生成时间不作为价格时间。</li>
    <li>部分套餐只覆盖 70 个地区（Gemini AI Plus、AI Ultra 100），覆盖数少于其他套餐，指数计算会因此少一个样本。</li>
    <li>本站只对比官方订阅标价，不评估功能额度、模型版本、账号风控或支付可行性。</li>
  </ul>

  <h2>更新与纠错</h2>
  <p>每天 03:10 UTC 左右同步并重建。若某个地区的价格与官方页面不一致，通常是数据源尚未更新或含税口径不同；以官方结账页为准。数据源本身每天重新核验一次，页面底部的“价格验证”字段是核验日期。</p>

  <h2>与厂商的关系</h2>
  <p>本站与 OpenAI、Anthropic、Google 均无隶属关系，不销售订阅、不提供代购。品牌名称仅用于指代对应的产品。价格数据经 hvoyai 授权使用；实时价格与中转站对比见 <a href="${SITE.hvoyai}">hvoyai</a>。</p>
</div>

<div class="cta">
  <p><b>想核对某一条报价？</b>每个套餐页都同时列出当地货币金额与人民币折算，方便逐条对照。想知道同一模型按 token 计价的实际 API 单价，看 hvoyai 的模型报价榜。</p>
  <a href="/cheapest/">看全部地区价格指数 →</a>
  <a href="${SITE.hvoyaiLeaderboard}">看全部模型的 API 报价榜 →</a>
</div>
</div>`;

  const crumbs = [{ label: '总览', href: '/' }, { label: '数据方法', href: METHOD.path }];

  return {
    path: METHOD.path,
    html: layout({
      pagePath: METHOD.path,
      title: METHOD.title,
      description: fill(METHOD.description, vars),
      keywords: METHOD.keywords,
      navKey: 'method',
      crumbs,
      jsonld: [
        pageLd({
          type: 'WebPage',
          name: METHOD.title,
          path: METHOD.path,
          description: stripTags(fill(METHOD.description, vars)),
        }),
        breadcrumbLd(crumbs),
        datasetLd({
          name: 'AI 官方订阅价格数据集',
          path: METHOD.path,
          description: `ChatGPT、Claude、Gemini 共 ${GLOBAL.planCount} 个官方套餐在 ${GLOBAL.countryCount} 个地区的月费、渠道报价与人民币折算，含取价与汇率口径说明。`,
          spatialCoverage: { '@type': 'Place', name: `${GLOBAL.countryCount} 个地区` },
          variableMeasured: [
            { '@type': 'PropertyValue', name: '本地货币月费' },
            { '@type': 'PropertyValue', name: '人民币折算月费' },
            { '@type': 'PropertyValue', name: '汇率' },
            { '@type': 'PropertyValue', name: '渠道（官网直购 / 应用内购）' },
          ],
        }),
      ],
      main,
    }),
  };
}

/* ===================================================================== */
/* CODING PLANS — 国内编程套餐                                            */
/* ===================================================================== */

import { loadCodingPlans, loadRelayMedians, quotaLine, monthlyCny, firstMonthCny, tokenQuotas, monthlyTokenQuota, perMillion, planversusUrl, isEstimated, PERIODS, STATUS_LABEL, HV } from './coding-plans.mjs';

const CODING = loadCodingPlans(path.join(ROOT, 'reference'));
const RELAY = loadRelayMedians(path.join(ROOT, 'reference'));

/** ¥49 / ¥49.90 / ¥0 — trailing zeros only when the price has them. */
const cnyText = (amount) => {
  const n = Number(amount);
  const decimals = Math.abs(n - Math.round(n)) > 0.001 ? 2 : 0;
  return `¥${n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: 2 })}`;
};

/** ¥1.18 / ¥0.0123 — unit prices need more precision than plan prices. */
const unitText = (v) => (v >= 1 ? `¥${v.toFixed(2)}` : `¥${v.toFixed(4).replace(/0+$/, '')}`);

/** One price row as text. First-month prices say 首月; unpublished prices say 未公开. */
const priceText = (x) => {
  const period = PERIODS[x.period] ?? x.period;
  if (x.kind === 'free' || x.amount === 0) return `${x.currency === 'CNY' ? '¥0' : `${x.currency} 0`}/${period}`;
  if (x.kind === 'contact' || x.kind === 'unknown' || x.amount == null) return `${x.currency} 未公开/${period}`;
  const amount = x.currency === 'CNY' ? cnyText(x.amount) : `${x.currency} ${numPlain(x.amount)}`;
  const list = x.listAmount != null && x.listAmount !== x.amount ? `（标价 ${x.currency === 'CNY' ? cnyText(x.listAmount) : `${x.currency} ${numPlain(x.listAmount)}`}）` : '';
  return `${amount}/${period}${list}`;
};
const numPlain = (v) => Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 });

/** The plan's headline price: recurring month, else first month labelled 首月, else 未公开. */
const headlineText = (plan) => {
  const month = monthlyCny(plan);
  if (month != null) return cnyText(month);
  const first = firstMonthCny(plan);
  if (first != null) return `${cnyText(first)}/首月`;
  return '未公开';
};

/** Short quota summary: one line per window, estimates carrying 估算. */
const quotaSummary = (plan) => (plan.includedQuota.length ? plan.includedQuota.map(quotaLine).join('；') : '未公布额度');

/**
 * The derived per-million line. Uses the monthly token quota when the plan
 * publishes one, priced at the recurring monthly price. Returns null when
 * either is missing — never a guessed figure. The 估算 label is baked into
 * the string whenever the quota is an estimate.
 */
const perMillionText = (plan) => {
  const quota = monthlyTokenQuota(plan);
  const price = monthlyCny(plan);
  const pm = perMillion(price, quota);
  if (!pm) return null;
  return `每百万 token 约 ${unitText(pm.value)}${pm.estimated ? '（估算）' : ''}`;
};

/** Models a plan covers that the relay leaderboard actually prices. */
const relayModelsFor = (plan) => (plan.models ?? [])
  .filter((m) => m.catalogSlug && RELAY.bySlug[m.catalogSlug])
  .map((m) => ({ name: m.name, slug: m.catalogSlug, ...RELAY.bySlug[m.catalogSlug] }));

/** Median of the covered models' relay medians — the plan-vs-relay yardstick. */
const relayMedianOf = (plan) => {
  const models = relayModelsFor(plan);
  if (!models.length) return null;
  const s = models.map((m) => m.median).sort((a, b) => a - b);
  const mid = s.length >> 1;
  return { value: s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2, models };
};

const sellerByKey = (key) => CODING.sellers.find((s) => s.key === key);
const sellerPath = (s) => `/plan/${s.key.replace(/_/g, '-')}/`;
const sellerCalcPath = (s) => `${sellerPath(s)}calc/`;

/** "Kimi Coding Plan 价格：Andante ¥49 / Moderato ¥99 / …，额度和模型" */
function sellerTitle(seller) {
  const priced = seller.plans.filter((p) => monthlyCny(p) != null);
  const shown = (priced.length ? priced : seller.plans).slice(0, 3);
  const parts = shown.map((p) => `${p.planName} ${headlineText(p)}`).join(' / ');
  const more = seller.plans.length > shown.length ? ` 等 ${seller.plans.length} 档` : '';
  return `${seller.query}：${parts}${more}，额度和模型`;
}

function sellerDescription(seller) {
  const priced = seller.plans.filter((p) => monthlyCny(p) != null);
  const low = priced.reduce((a, b) => (monthlyCny(b) < monthlyCny(a) ? b : a), priced[0]);
  const range = priced.length ? `，月费从 ${cnyText(monthlyCny(low))} 起` : '';
  return `${seller.query}：${seller.plans.length} 个在售档位${range}。每个档位列出价格、计费周期、额度（含 5 小时/周/月窗口）、覆盖模型与核验日期。数据核验日期 ${CODING.generatedAt}。`;
}

/** Seller cards for the index and the home page. */
function codingCards() {
  return CODING.sellers.map((s) => {
    const priced = s.plans.filter((p) => monthlyCny(p) != null);
    const low = priced.length ? Math.min(...priced.map(monthlyCny)) : null;
    return `<a class="rel" href="${sellerPath(s)}"><span>${esc(s.short)} · ${s.plans.length} 档${low != null ? ` · ${esc(cnyText(low))} 起` : ''}</span><strong>${esc(s.query)}</strong></a>`;
  }).join('');
}

const CODING_FAQ = [
  {
    q: '这些价格是官方标价吗？',
    a: `是厂商公开发布的套餐标价，由 hvoyai 汇总，最近一次核验日期见每个档位。本站不卖套餐，价格以厂商下单页为准。`,
  },
  {
    q: '额度旁边的“估算”是什么意思？',
    a: '数据里有两类额度：厂商公布的（official）和由公布额度换算出来的（derived）。换算出来的一律标注“估算”，包括“每百万 token 约 ¥X”这一行。没有标注的数字是厂商原样公布的。',
  },
  {
    q: '“首月”价格是每月的价格吗？',
    a: '不是。标注“首月”的价格只适用于第一个月，之后按“月”那一行的价格计。只标了首月、没有月度价的档位，页面写“未公开”而不是把首月价当成月费。',
  },
  {
    q: '为什么有的厂商没有出现？',
    a: '只收录个人可购买、且标价为人民币的档位。企业版（按席位、需联系销售）不在这里；停售的档位也不在。海外厂商的美元套餐见各家订阅价格页。',
  },
];

/** hvoyai coding-plan CTA. `seller` null links the hub. */
function codingFunnel(seller, lead) {
  const href = seller ? SITE.hvoyaiCodingSeller(seller.key) : SITE.hvoyaiCodingPlans;
  const label = seller ? `看 ${seller.short} 在 hvoyai 的编程套餐页` : '看 hvoyai 的编程套餐汇总';
  return `<div class="cta funnel">
  <p>${lead}</p>
  <a href="${href}">${esc(label)} →</a>
</div>`;
}

/* ---------- /plan/ index ---------- */

function buildCodingIndex() {
  const pagePath = '/plan/';
  const priced = CODING.consumer.filter((p) => monthlyCny(p) > 0);
  const low = priced.reduce((a, b) => (monthlyCny(b) < monthlyCny(a) ? b : a));
  const withToken = CODING.consumer.filter((p) => perMillionText(p)).length;
  const title = `Coding Plan 对比 2026：${CODING.sellers.length} 家国内编程套餐与 Token Plan 价格`;
  const description = `国内 ${CODING.sellers.length} 家厂商、${CODING.consumer.length} 个在售编程套餐与 token 套餐的价格对比：月费、额度（5 小时/周/月窗口）、覆盖模型与每百万 token 成本。付费档位最低月费 ${cnyText(monthlyCny(low))}（${sellerByKey(low.sellerKey).short} ${low.planName}）。数据核验日期 ${CODING.generatedAt}。`;

  const rows = [];
  for (const seller of CODING.sellers) {
    for (const plan of seller.plans) {
      const pm = perMillionText(plan);
      rows.push([
        { html: `<a href="${sellerPath(seller)}">${esc(seller.short)}</a>` },
        { html: esc(plan.planName), cls: 'name' },
        { html: esc(headlineText(plan)), cls: 'num' },
        { html: esc(STATUS_LABEL[plan.status]) },
        { html: esc(quotaSummary(plan)) },
        { html: esc(pm ?? '—'), cls: 'num' },
      ]);
    }
  }

  const vars = {};
  const main = `<div class="wrap">
<header class="page-head">
  <p class="eyebrow">CODING PLAN · ${esc(CODING.generatedAt)}</p>
  <h1>Coding Plan 对比：${CODING.sellers.length} 家国内编程套餐与 Token Plan</h1>
  <div class="answer-first"><p class="lede">${esc(CODING.sellers.length)} 家国内厂商共 ${esc(String(CODING.consumer.length))} 个在售编程套餐与 token 套餐，标价均为人民币。付费档位里月费最低的是${esc(sellerByKey(low.sellerKey).short)}的 ${esc(low.planName)}，${esc(cnyText(monthlyCny(low)))}/月。其中 ${withToken} 个档位公布了月度 token 额度，可以折成每百万 token 的成本；折算值凡来自估算额度的，一律标注“估算”。数据核验日期 ${esc(CODING.generatedAt)}。</p>
  <div class="meta-line"><span>厂商 <b>${CODING.sellers.length}</b></span><span>在售档位 <b>${CODING.consumer.length}</b></span><span>数据核验 <b>${esc(CODING.generatedAt)}</b></span></div></div>
</header>

${codingFunnel(null, '<b>想看实时额度与下单入口？</b>hvoyai 按厂商汇总编程套餐的当期额度与价格，本页是它的静态快照。')}

<div class="facts">
  <div class="fact"><b>${CODING.sellers.length}</b><span>家国内厂商</span></div>
  <div class="fact"><b>${CODING.consumer.length}</b><span>个在售档位</span></div>
  <div class="fact"><b>${esc(cnyText(monthlyCny(low)))}</b><span>最低付费月费 · ${esc(sellerByKey(low.sellerKey).short)} ${esc(low.planName)}</span></div>
</div>

<section class="section" style="padding-top:8px">
  <div class="section-head"><span class="num">01</span><h2>按厂商看</h2></div>
  <p class="section-intro">每家一页，列出全部在售档位的价格、额度与覆盖模型；每家另有一页计算器，按你的月用量估算每百万 token 成本，并和按量报价对比。</p>
  <div class="rel-grid">${codingCards()}</div>
</section>

<section class="section">
  <div class="section-head"><span class="num">02</span><h2>全部 ${CODING.consumer.length} 个档位</h2><span class="meta">人民币</span></div>
  ${table(['厂商', '档位', '月费', '状态', '额度', '每百万 token'], rows, `国内 ${CODING.sellers.length} 家编程套餐与 token 套餐的价格、额度与每百万 token 成本`)}
  <p class="section-intro">“月费”取厂商公布的月度价；只公布了首月价的档位，这里标注“首月”，不把它当成每月的价格。额度一栏带“估算”的数字由公布额度换算而来，不是厂商直接公布的。</p>
</section>

<section class="section">
  <div class="section-head"><span class="num">03</span><h2>这些数字怎么读</h2></div>
  <div class="prose">
    <h3>价格</h3>
    <p>每个档位只展示数据里实际公布的价格。金额为空的写“未公开”，不估算。免费档位写 ¥0，和没公布价格是两回事。标注“首月”的价格只在第一个月有效，续费价格看“月”那一行。</p>
    <h3>额度</h3>
    <p>额度带着它的窗口一起写：每 5 小时、每周或每月。窗口不同的数字不能直接比较。数据标注为 derived 或 estimated 的额度，每处都带“估算”二字。</p>
    <h3>每百万 token</h3>
    <p>有月度 token 额度的档位，用月费除以额度再乘以一百万，得到“每百万 token 约 ¥X”。额度本身是估算的，这一行也标注“估算”。没有 token 额度的档位不计算这一行。</p>
    <p>完整口径在<a href="/method/">方法页</a>。</p>
  </div>
</section>

<section class="section">
  <div class="section-head"><span class="num">04</span><h2>常见问题</h2></div>
  ${faqHtml(CODING_FAQ, vars)}
</section>
</div>`;

  const crumbs = [{ label: '总览', href: '/' }, { label: 'Coding Plan 对比', href: pagePath }];
  return {
    path: pagePath,
    html: layout({
      pagePath,
      title,
      description,
      keywords: 'coding plan 对比,token plan 对比,编程套餐,kimi coding plan,token plan价格',
      navKey: 'plan',
      crumbs,
      dataDate: CODING.generatedAt,
      jsonld: [
        pageLd({ type: 'WebPage', name: title, path: pagePath, description, date: CODING.generatedAt }),
        breadcrumbLd(crumbs),
        itemListLd('国内编程套餐与 token 套餐', CODING.sellers.map((s) => ({ name: s.query, url: sellerPath(s) })), pagePath),
        faqLd(CODING_FAQ, vars),
      ],
      main,
    }),
  };
}

/* ---------- /plan/<seller>/ ---------- */

function buildCodingSeller(seller) {
  const pagePath = sellerPath(seller);
  const title = sellerTitle(seller);
  const description = sellerDescription(seller);

  const cards = seller.plans.map((plan) => {
    const month = monthlyCny(plan);
    const first = firstMonthCny(plan);
    const pm = perMillionText(plan);
    const prices = plan.prices
      .filter((x) => x.currency === 'CNY')
      .map((x) => `<li>${esc(priceText(x))}</li>`)
      .join('');
    const quotas = plan.includedQuota.length
      ? plan.includedQuota.map((q) => `<li>${esc(quotaLine(q))}</li>`).join('')
      : '<li>未公布额度</li>';
    const models = plan.modelsCovered.length ? plan.modelsCovered.map(esc).join('、') : '未公布';
    const firstLine = first != null && first !== month
      ? `<p class="section-intro">首月 ${esc(cnyText(first))}，之后按月度价计。首月价不是每月的价格。</p>`
      : '';
    return `<article class="plan-card" data-plan="${esc(plan.ref)}">
  <h3>${esc(plan.planName)} <span class="tag">${esc(STATUS_LABEL[plan.status])}</span></h3>
  <p class="price-line"><b>${month != null ? esc(cnyText(month)) : '未公开'}</b><span>${month != null ? '/月' : '月度价'}</span></p>
  ${firstLine}
  ${pm ? `<p class="section-intro">${esc(pm)}，按月费与每月 token 额度折算。</p>` : ''}
  <h4>价格</h4>
  <ul>${prices}</ul>
  <h4>额度</h4>
  <ul>${quotas}</ul>
  <h4>覆盖模型</h4>
  <p>${models}</p>
  <p class="section-intro">核验日期 ${esc(plan.lastVerifiedAt)}。
    <a href="${SITE.hvoyaiCodingSeller(seller.key)}">在 hvoyai 看${esc(seller.short)}的编程套餐</a> ·
    <a href="${planversusUrl(plan)}">英文对照：${esc(plan.planName)}</a></p>
</article>`;
  }).join('\n');

  const priced = seller.plans.filter((p) => monthlyCny(p) != null);
  const low = priced.length ? priced.reduce((a, b) => (monthlyCny(b) < monthlyCny(a) ? b : a)) : null;
  const leadAnswer = low
    ? `${esc(seller.query)}：${seller.plans.length} 个在售档位，月费从 ${esc(cnyText(monthlyCny(low)))}（${esc(low.planName)}）起。${seller.plans.map((p) => `${esc(p.planName)} ${esc(headlineText(p))}`).join('、')}。额度带窗口标注，凡是换算得出的数字都标“估算”。数据核验日期 ${esc(CODING.generatedAt)}。`
    : `${esc(seller.query)}：${seller.plans.length} 个在售档位，月度价未公布。数据核验日期 ${esc(CODING.generatedAt)}。`;

  const faq = [
    {
      q: `${seller.short}的编程套餐一个月多少钱？`,
      a: low
        ? `${seller.plans.filter((p) => monthlyCny(p) != null).map((p) => `${p.planName} ${cnyText(monthlyCny(p))}/月`).join('，')}。${seller.plans.some((p) => firstMonthCny(p) != null) ? '部分档位另有首月价，只在第一个月有效。' : ''}价格以厂商下单页为准。`
        : `${seller.short}的在售档位没有公布月度价。`,
    },
    ...CODING_FAQ.slice(1, 3),
  ];

  const main = `<div class="wrap">
<header class="page-head">
  <p class="eyebrow">${esc(seller.short.toUpperCase())} · ${esc(CODING.generatedAt)}</p>
  <h1>${esc(title)}</h1>
  <div class="answer-first"><p class="lede">${leadAnswer}</p>
  <div class="meta-line"><span>在售档位 <b>${seller.plans.length}</b></span><span>数据核验 <b>${esc(CODING.generatedAt)}</b></span></div></div>
</header>

${codingFunnel(seller, `<b>${esc(seller.short)}的实时额度与下单入口</b>在 hvoyai；本页是 ${esc(CODING.generatedAt)} 的静态快照。`)}

<section class="section" style="padding-top:8px">
  <div class="section-head"><span class="num">01</span><h2>${seller.plans.length} 个档位</h2><span class="meta">人民币</span></div>
  <p class="section-intro">${esc(seller.blurb)}企业版与停售档位不在此列。</p>
  <div class="plan-grid">${cards}</div>
</section>

<section class="section">
  <div class="section-head"><span class="num">02</span><h2>按用量算每百万 token</h2></div>
  <div class="prose">
    <p>上面的“每百万 token”按月费除以每月 token 额度计算，只在档位公布了月度 token 额度时给出。想按自己的月用量估算，用<a href="${sellerCalcPath(seller)}">${esc(seller.short)}的用量计算器</a>：选一个档位、填月用量，它给出套餐的每百万 token 成本，以及同样用量在中转站按量计费要多少钱。</p>
  </div>
</section>

<section class="section">
  <div class="section-head"><span class="num">03</span><h2>其他厂商</h2></div>
  <div class="rel-grid">${CODING.sellers.filter((s) => s.key !== seller.key).slice(0, 8).map((s) => `<a class="rel" href="${sellerPath(s)}"><span>${esc(s.short)}</span><strong>${esc(s.query)}</strong></a>`).join('')}<a class="rel" href="/plan/"><span>ALL</span><strong>Coding Plan 对比：全部 ${CODING.sellers.length} 家</strong></a></div>
</section>

<section class="section">
  <div class="section-head"><span class="num">04</span><h2>常见问题</h2></div>
  ${faqHtml(faq, {})}
</section>
</div>`;

  const crumbs = [
    { label: '总览', href: '/' },
    { label: 'Coding Plan 对比', href: '/plan/' },
    { label: seller.short, href: pagePath },
  ];
  return {
    path: pagePath,
    html: layout({
      pagePath,
      title,
      description,
      keywords: `${seller.query},${seller.short} 编程套餐,${seller.short} token plan`,
      navKey: 'plan',
      crumbs,
      dataDate: CODING.generatedAt,
      jsonld: [
        pageLd({ type: 'WebPage', name: title, path: pagePath, description, date: CODING.generatedAt }),
        breadcrumbLd(crumbs),
        itemListLd(
          `${seller.short}的在售档位`,
          seller.plans.map((p) => ({ name: `${seller.short} ${p.planName}`, description: `${headlineText(p)}，${STATUS_LABEL[p.status]}，核验 ${p.lastVerifiedAt}` })),
          pagePath
        ),
        faqLd(faq, {}),
      ],
      main,
    }),
  };
}

/* ---------- /plan/<seller>/calc/ ---------- */

function buildCodingCalc(seller) {
  const pagePath = sellerCalcPath(seller);
  const title = `${seller.short}编程套餐计算器：按月用量算每百万 token 成本`;
  const description = `选一个${seller.short}的在售档位，填入每月 token 用量，算出套餐的每百万 token 成本，并和中转站按量报价的中位数对比。假设固定并逐条标注，不随用量变化。数据核验日期 ${CODING.generatedAt}。`;

  const planBlocks = seller.plans.map((plan) => {
    const month = monthlyCny(plan);
    const quotas = tokenQuotas(plan);
    const relay = relayMedianOf(plan);
    const lines = [];
    lines.push(`<li>月度价：${month != null ? `${esc(cnyText(month))}/月` : '未公开'}${firstMonthCny(plan) != null ? `；另有首月价 ${esc(cnyText(firstMonthCny(plan)))}，只在第一个月有效，不参与下面的计算` : ''}</li>`);
    if (quotas.length) {
      const monthly = quotas.find((q) => q.window === 'month');
      for (const q of quotas) lines.push(`<li>${esc(quotaLine(q))}</li>`);
      if (monthly) {
        const pm = perMillion(month, monthly);
        if (pm) lines.push(`<li>按月度价与每月额度折合每百万 token ${esc(unitText(pm.value))}${pm.estimated ? '（估算）' : ''}</li>`);
      } else {
        lines.push('<li>没有每月 token 额度，其他窗口的额度不折算成每百万 token 成本</li>');
      }
    } else {
      lines.push('<li>没有公布 token 额度，无法折算每百万 token 成本</li>');
    }
    if (relay) {
      lines.push(`<li>覆盖模型里有 ${relay.models.length} 个能在中转站报价榜上对上：${relay.models.map((m) => `${esc(m.name)} 中位 ${esc(unitText(m.median))}/百万 token（${m.n} 家报价）`).join('，')}。这些中位数的中位数是 ${esc(unitText(relay.value))}/百万 token</li>`);
    } else {
      lines.push('<li>覆盖的模型在中转站报价榜上没有可对照的报价，不给出套餐与中转的对比</li>');
    }
    return `<h3>${esc(plan.planName)} <span class="tag">${esc(STATUS_LABEL[plan.status])}</span></h3>\n<ul>${lines.join('\n')}</ul>`;
  }).join('\n');

  const comparable = seller.plans.filter((p) => monthlyCny(p) != null && monthlyTokenQuota(p) && relayMedianOf(p));
  const example = comparable[0] ?? null;
  const exampleQuota = example ? monthlyTokenQuota(example) : null;
  const examplePm = example ? perMillion(monthlyCny(example), exampleQuota) : null;
  const exampleRelay = example ? relayMedianOf(example) : null;
  const exampleAnswer = example
    ? `以${esc(example.planName)}为例：${esc(cnyText(monthlyCny(example)))}/月，每月 token 额度 ${esc(quotaLine(exampleQuota).replace('（估算）', ''))}${examplePm.estimated ? '（估算）' : ''}，折合每百万 token ${esc(unitText(examplePm.value))}${examplePm.estimated ? '（估算）' : ''}。同样的模型走中转站按量计费，报价中位数是 ${esc(unitText(exampleRelay.value))}/百万 token，按这个额度用量计算约 ${esc(cnyText(Math.round(exampleRelay.value * exampleQuota.min / 1_000_000)))}/月。`
    : `${esc(seller.short)}共 ${seller.plans.length} 个在售档位，没有一个同时具备月度价、月度 token 额度与可对照的中转报价，所以这一页只列出已知的数字，不给出对比结论。`;

  const faq = [
    {
      q: '这个计算器的假设是什么？',
      a: `三个固定假设：用量按每月 token 计，输入与输出各占一半；中转站价格取报价榜里该模型全部报价的中位数，测量窗口 ${RELAY.window ? `${RELAY.window.from.slice(0, 10)} 至 ${RELAY.window.to.slice(0, 10)}` : '见报价榜'}；套餐成本按月度价除以每月 token 额度。三个都写在这一页上，不随你填的用量改变。`,
    },
    {
      q: '为什么有的档位算不出每百万 token？',
      a: '没有公布 token 额度，或没有公布月度价的档位，不计算这一行。缺数据就空着，不用估算值补。',
    },
    {
      q: '中转站报价和套餐价能直接比吗？',
      a: '不能直接比。套餐是固定月费加额度上限，中转是按量计费没有上限。这里只在同一用量上对比两者的钱，不比较功能、速度或稳定性。',
    },
  ];

  const main = `<div class="wrap">
<header class="page-head">
  <p class="eyebrow">CALC · ${esc(seller.short.toUpperCase())} · ${esc(CODING.generatedAt)}</p>
  <h1>${esc(seller.short)}编程套餐：按用量算每百万 token</h1>
  <div class="answer-first"><p class="lede">${exampleAnswer}数据核验日期 ${esc(CODING.generatedAt)}。</p>
  <div class="meta-line"><span>档位 <b>${seller.plans.length}</b></span><span>可对比 <b>${comparable.length}</b></span><span>数据核验 <b>${esc(CODING.generatedAt)}</b></span></div></div>
</header>

${codingFunnel(seller, `<b>价格与额度以 hvoyai 的${esc(seller.short)}编程套餐页为准</b>，本页只做静态折算。`)}

<section class="section" style="padding-top:8px">
  <div class="section-head"><span class="num">01</span><h2>固定假设</h2></div>
  <div class="prose">
    <ul>
      <li>用量以每月 token 计，输入与输出各占一半。这个比例是假设，不是测量。</li>
      <li>中转站价格取 hvoyai 模型报价榜中该模型全部报价的中位数（人民币 / 百万 token），测量窗口 ${esc(RELAY.window ? `${RELAY.window.from.slice(0, 10)} 至 ${RELAY.window.to.slice(0, 10)}` : '见报价榜')}。没有报价的模型不参与对比。</li>
      <li>套餐的每百万 token 成本 = 月度价 ÷ 每月 token 额度 × 1,000,000。只用月度价，不用首月价。额度标注为估算的，结果也标注“估算”。</li>
    </ul>
  </div>
</section>

<section class="section">
  <div class="section-head"><span class="num">02</span><h2>各档位的折算</h2></div>
  <div class="prose">${planBlocks}</div>
</section>

<section class="section">
  <div class="section-head"><span class="num">03</span><h2>怎么用你自己的用量</h2></div>
  <div class="prose">
    <p>上面的折算用的是档位自带的额度。换成你自己的月用量只需要一步：月用量（百万 token）× 中转站中位数 = 按量计费的月成本，再和套餐月费比。用量减半，按量成本也减半；套餐月费不变。</p>
    <p>返回<a href="${sellerPath(seller)}">${esc(seller.query)}</a>看每个档位的完整额度与覆盖模型，或看<a href="/plan/">全部 ${CODING.sellers.length} 家的对比</a>。</p>
  </div>
</section>

<section class="section">
  <div class="section-head"><span class="num">04</span><h2>常见问题</h2></div>
  ${faqHtml(faq, {})}
</section>
</div>`;

  const crumbs = [
    { label: '总览', href: '/' },
    { label: 'Coding Plan 对比', href: '/plan/' },
    { label: seller.short, href: sellerPath(seller) },
    { label: '用量计算器', href: pagePath },
  ];
  return {
    path: pagePath,
    html: layout({
      pagePath,
      title,
      description,
      keywords: `${seller.short} 编程套餐 计算器,${seller.short} 每百万 token`,
      navKey: 'plan',
      crumbs,
      dataDate: CODING.generatedAt,
      jsonld: [
        pageLd({ type: 'WebPage', name: title, path: pagePath, description, date: CODING.generatedAt }),
        breadcrumbLd(crumbs),
        faqLd(faq, {}),
      ],
      main,
    }),
  };
}

function copyAssets() {
  const assets = path.join(ROOT, 'scripts', 'assets');
  for (const file of ['styles.css', 'favicon.svg', 'og-image.svg']) {
    fs.copyFileSync(path.join(assets, file), path.join(DIST, file));
  }
}

function buildSitemap(pages) {
  const urls = pages
    .map((p) => `  <url><loc>${SITE.origin}${p.path}</loc><lastmod>${p.date}</lastmod><changefreq>daily</changefreq></url>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
}

function buildRobots() {
  const aiBots = ['GPTBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended', 'CCBot'];
  const groups = [
    'User-agent: *\nAllow: /',
    ...aiBots.map((bot) => `User-agent: ${bot}\nAllow: /`),
  ].join('\n\n');
  return `${groups}\n\nSitemap: ${SITE.origin}/sitemap.xml\n`;
}

function buildLlms(pages) {
  const plus = planByKey('chatgpt', 'plus-monthly');
  const geminiPlus = planByKey('gemini', 'ai-plus');
  const claudePro = planByKey('claude', 'pro-monthly');
  const lowest = PLANS.reduce((a, b) => (b.low.cny < a.low.cny ? b : a));
  const mainLinks = [
    ['总览', '/', `${GLOBAL.planCount} 个套餐、${GLOBAL.countryCount} 个地区的价格对比`],
    ['ChatGPT 订阅价格', '/chatgpt/', '五个档位的各区域价格'],
    ['Claude 订阅价格', '/claude/', 'Pro、Max 5x、Max 20x'],
    ['Gemini 订阅价格', '/gemini/', 'AI Plus、AI Pro、AI Ultra 100/200'],
    ['哪个地区最便宜', CHEAPEST.path, '地区价格指数排名（美国 = 100）'],
    ['Coding Plan 对比', '/plan/', `${CODING.sellers.length} 家国内编程套餐与 token 套餐的价格对比`],
    ['数据方法', METHOD.path, '取价、汇率与已知限制'],
  ];
  const planLinks = PLANS.map((plan) => [`${plan.productName} ${plan.nameZh}`, plan.path, `全球最低 ${money(plan.low.cny)}（${plan.low.country.zh}）`]);
  const regionLinks = [
    ...COUNTRIES.map((c) => [countryAnchor(c), countryPath(c), `${c.name}全部套餐的原币价与人民币折算，价格指数 ${countryStats.get(c.code)?.index ? countryStats.get(c.code).index.toFixed(0) : '—'}（美国 = 100）`]),
    ...COMBO_KEYS.map((k) => {
      const c = COUNTRIES.find((x) => x.code === k.split(':')[0]);
      return [COUNTRY_PRODUCT_COPY[k].title.split(' 2026')[0], comboPath(c, k.split(':')[1]), '官网与 App Store 逐档报价'];
    }),
  ];
  const codingLinks = CODING.sellers.flatMap((s) => [
    [s.query, sellerPath(s), `${s.plans.length} 个在售档位`],
    [`${s.short}用量计算器`, sellerCalcPath(s), '按月用量折算每百万 token 成本'],
  ]);
  const fmt = (links) => links.map(([label, href, note]) => `- [${label}](${SITE.origin}${href}) — ${note}`).join('\n');

  return `# ${SITE.name} — ${SITE.latin}

> 中文的官方 AI 订阅价格图。ChatGPT、Claude、Gemini 共 ${GLOBAL.planCount} 个官方套餐在 ${GLOBAL.countryCount} 个地区的本地标价与人民币折算，每日重建，完全静态。

## 关键事实

- 覆盖 ${GLOBAL.planCount} 个官方套餐、${GLOBAL.countryCount} 个地区、${GLOBAL.comboCount} 个套餐-地区组合、${GLOBAL.pointCount.toLocaleString('en-US')} 条渠道报价。
- 价格核验日期 ${GLOBAL.updatedDate}；汇率日期 ${GLOBAL.fxDate}。
- ChatGPT Plus 全球最低 ${money(plus.low.cny)}/月（${plus.low.country.zh}），美国 ${money(plus.usCny)}/月。
- Claude Pro 全球最低 ${money(claudePro.low.cny)}/月（${claudePro.low.country.zh}），美国 ${money(claudePro.usCny)}/月。
- Gemini AI Plus 全球最低 ${money(geminiPlus.low.cny)}/月（${geminiPlus.low.country.zh}），美国 ${money(geminiPlus.usCny)}/月。
- 全部套餐里最便宜的月费是 ${money(lowest.low.cny)}（${lowest.productName} ${lowest.nameZh}，${lowest.low.country.zh}）。
- 每个套餐在每个地区取官网直购与应用内购中的较低价，按数据源当日汇率折成人民币。
- 数据来源：hvoyai 官方订阅价格接口（${SITE.hvoyai}）。

## 主要页面

${fmt(mainLinks)}

## 全部套餐

${fmt(planLinks)}

## 按国家

${fmt(regionLinks)}

## 国内编程套餐

${CODING.sellers.length} 家国内厂商、${CODING.consumer.length} 个在售编程套餐与 token 套餐，标价人民币。额度标注“估算”的由公布额度换算而来；“首月”价格只在第一个月有效。数据核验日期 ${CODING.generatedAt}。

${fmt(codingLinks)}

## 说明

本页面对应 ${pages.length} 个静态 HTML 页面，站点地图见 ${SITE.origin}/sitemap.xml。价格与地区数量每日随数据更新。
`;
}

function main() {
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(DIST, { recursive: true });

  const pages = [];
  const add = (page, date = GLOBAL.updatedDate) => {
    pages.push({ ...page, date });
    writePage(page.path, page.html);
  };
  add(buildHome());

  for (const cfg of PRODUCTS) add(buildProduct(cfg));
  for (const plan of PLANS) add(buildPlan(plan));
  for (const country of COUNTRIES) add(buildCountry(country));
  for (const k of COMBO_KEYS) add(buildCountryProduct(COUNTRIES.find((c) => c.code === k.split(':')[0]), k.split(':')[1]));

  /* moved URLs: noindex stubs, not pages (kept out of sitemap and llms.txt) */
  for (const r of REDIRECTS) writePage(r.from, buildRedirect(r));

  add(buildCheapest());
  add(buildMethod());
  add(buildCodingIndex(), CODING.generatedAt);
  for (const seller of CODING.sellers) {
    add(buildCodingSeller(seller), CODING.generatedAt);
    add(buildCodingCalc(seller), CODING.generatedAt);
  }

  copyAssets();
  fs.writeFileSync(path.join(DIST, 'sitemap.xml'), buildSitemap(pages), 'utf8');
  fs.writeFileSync(path.join(DIST, 'robots.txt'), buildRobots(), 'utf8');
  fs.writeFileSync(path.join(DIST, 'llms.txt'), buildLlms(pages), 'utf8');
  fs.writeFileSync(path.join(DIST, '.nojekyll'), '', 'utf8');

  const size = pages.reduce((n, p) => n + Buffer.byteLength(p.html), 0);
  console.log(`built ${pages.length} pages, ${(size / 1024 / 1024).toFixed(2)} MB HTML`);
  console.log(`data: ${GLOBAL.planCount} plans, ${GLOBAL.countryCount} countries, ${GLOBAL.comboCount} plan-country rows, updated ${GLOBAL.updatedDate}`);
  for (const p of pages) console.log(`  ${p.path}`);
}

main();
