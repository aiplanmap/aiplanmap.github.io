/**
 * 国内编程套餐 rules for 订阅价图, shared by the generator and the verifier.
 *
 *   import { loadCodingPlans, loadRelayMedians } from './coding-plans.mjs';
 *
 * coding-plans.json (hvoyai/awesome-ai-api, schemaVersion 1) lists 125 plans
 * from 25 sellers. This module turns it into the figures the Chinese
 * "国内编程套餐" section is allowed to show, and nothing else:
 *
 *   - audienceType "enterprise" plans are excluded. They are not
 *     consumer-buyable and have no query evidence (ADDENDUM-CODING.md).
 *   - discontinued plans are excluded. limited and sold_out stay, with the
 *     status shown as-is.
 *   - a price with amount null (kind contact/unknown) renders "未公开".
 *     kind "free" or amount 0 renders ¥0. A missing price is never guessed.
 *   - period "first_month" is a first-month price and must be labelled 首月
 *     wherever it is rendered. It is never presented as the recurring price.
 *   - includedQuota entries with origin "derived" or estimated true are
 *     estimates. Every rendering of one carries the word 估算, including the
 *     derived "每百万 token 约 ¥X" line. An estimate never appears unlabelled.
 *   - a plan with an empty includedQuota publishes no quota. That is not a
 *     quota of zero.
 *
 * The generator and the verifier both import this module, so a figure the
 * verifier cannot recompute cannot be rendered.
 */

import fs from 'node:fs';
import path from 'node:path';

export const HV = 'https://www.hvoyai.com';
export const PLANVERSUS = 'https://planversus.github.io';

/** Sellers with consumer-buyable CNY plans, in display order. */
export const SELLER_ORDER = [
  'kimi', 'tencent', 'huawei', 'volcengine_ark', 'baidu_qianfan', 'zhipu',
  'aliyun_bailian', 'minimax', 'stepfun', 'xiaomi_mimo', 'mobilecloud',
  'jdcloud', 'sensetime', 'iflytek', 'youyun', 'unicom', 'taotoken', 'mthreads',
];

/**
 * Display copy per seller. `query` is the query-shaped title lead; `short` is
 * the nav label; `blurb` is one sentence of context. Nothing here is a number.
 */
export const SELLERS = {
  kimi: { query: 'Kimi Coding Plan 价格', short: 'Kimi', blurb: '月之暗面 Kimi 的编程套餐，四档以速度命名。' },
  tencent: { query: 'Tencent Token Plan 价格', short: '腾讯云', blurb: '腾讯云的编程套餐与两套 Token 套餐。' },
  huawei: { query: '华为云 Token Plan 价格', short: '华为云', blurb: '华为云的个人 Token 套餐，四档按月计。' },
  volcengine_ark: { query: 'Volcengine Ark Coding Plan 价格', short: '火山方舟', blurb: '火山引擎方舟的编程套餐与 Token 套餐。' },
  baidu_qianfan: { query: 'Baidu Qianfan Token Plan 价格', short: '百度千帆', blurb: '百度智能云千帆的个人 Token 套餐，四档按月计。' },
  zhipu: { query: '智谱 Coding Plan 价格', short: '智谱', blurb: '智谱的个人编程套餐（国内版），三档按月计。' },
  aliyun_bailian: { query: '阿里云百炼 Coding Plan 价格', short: '阿里云百炼', blurb: '阿里云百炼的编程套餐与个人 Token 套餐。' },
  minimax: { query: 'MiniMax Token Plan 价格', short: 'MiniMax', blurb: 'MiniMax 的 Token 套餐与 M 套餐。' },
  stepfun: { query: '阶跃星辰 Coding Plan 价格', short: '阶跃星辰', blurb: '阶跃星辰的 Flash 编程套餐与加量包。' },
  xiaomi_mimo: { query: '小米 MiMo Token Plan 价格', short: '小米 MiMo', blurb: '小米 MiMo 的 Token 套餐，四档按月计。' },
  mobilecloud: { query: '移动云 Coding Plan 价格', short: '移动云', blurb: '中国移动云的编程套餐，两档按月计。' },
  jdcloud: { query: '京东云 Coding Plan 价格', short: '京东云', blurb: '京东云的编程套餐，两档按月计。' },
  sensetime: { query: '商汤 Token Plan 价格', short: '商汤', blurb: '商汤 SenseNova 的免费体验套餐。' },
  iflytek: { query: '科大讯飞 Coding Plan 价格', short: '科大讯飞', blurb: '科大讯飞星辰的编程套餐。' },
  youyun: { query: '优云 Coding Plan 价格', short: '优云', blurb: '优云 CompShare 的编程套餐，六档按月计。' },
  unicom: { query: '联通云 Token Plan 价格', short: '联通云', blurb: '联通云的个人 Token 套餐，三档按月计。' },
  taotoken: { query: 'TaoToken Coding Plan 价格', short: 'TaoToken', blurb: 'TaoToken 的编程套餐与加量包。' },
  mthreads: { query: '摩尔线程 Coding Plan 价格', short: '摩尔线程', blurb: '摩尔线程的免费试用套餐。' },
};

export const WINDOWS = [['rolling_5h', '每 5 小时'], ['week', '每周'], ['month', '每月']];
export const UNITS = { request: '次请求', token: 'token', credit: '额度' };
export const PERIODS = { month: '月', first_month: '首月', quarter: '季', year: '年' };
export const STATUS_LABEL = { on_sale: '在售', limited: '限量', sold_out: '售罄' };
export const LIVE_STATUS = ['on_sale', 'limited', 'sold_out'];

/** A quota row is an estimate when the feed says so. Both flags count. */
export const isEstimated = (q) => q.origin === 'derived' || q.estimated === true;

const num = (v) => Number(v).toLocaleString('en-US');

/** "15M" / "48M–97M" / "不限". Callers label estimates themselves. */
export const quotaAmount = (q) => {
  if (q.kind === 'unlimited') return '不限';
  const fmt = (v) => (q.unit === 'token' && v >= 1_000_000 ? `${num(Math.round(v / 1_000_000))}M` : num(v));
  if (q.kind === 'range' && q.max != null) return `${fmt(q.min)}–${fmt(q.max)}`;
  return fmt(q.min);
};

/** "每 5 小时" / "每周" / "每月". */
export const windowLabel = (q) => WINDOWS.find(([k]) => k === q.window)?.[1] ?? q.window;

/**
 * One quota row as a short line. Estimated rows end with "（估算）", so the
 * word 估算 is part of the line itself and survives any rendering of it.
 */
export const quotaLine = (q) => {
  const unit = q.kind === 'unlimited' ? '' : ` ${UNITS[q.unit] ?? q.unit}`;
  return `${quotaAmount(q)}${unit} ${windowLabel(q)}${isEstimated(q) ? '（估算）' : ''}`;
};

/**
 * The recurring monthly price: the exact CNY "month" row, or null when the
 * plan publishes none. Free (0) comes back as 0, which renders ¥0 — a missing
 * price and a free plan are different things.
 */
export const monthlyCny = (plan) => {
  const row = plan.prices.find((x) => x.period === 'month' && x.currency === 'CNY' && (x.kind === 'exact' || x.kind === 'free'));
  if (!row) return null;
  return row.kind === 'free' ? 0 : row.amount;
};

/** The first-month CNY price, or null. Always a separate figure from monthlyCny. */
export const firstMonthCny = (plan) => {
  const row = plan.prices.find((x) => x.period === 'first_month' && x.currency === 'CNY' && x.kind === 'exact' && x.amount != null);
  return row ? row.amount : null;
};

/**
 * Token quotas the per-million line may use: exact, finite, token unit.
 * Estimated entries stay flagged so the line can be labelled.
 */
export const tokenQuotas = (plan) => plan.includedQuota.filter(
  (q) => q.unit === 'token' && q.kind === 'exact' && Number.isFinite(q.min) && q.min > 0,
);

/**
 * "每百万 token 约 ¥X" from a token quota and a price. Returns null unless
 * both are finite and positive — a missing price or a missing quota never
 * becomes a number. `estimated` is true whenever the quota is an estimate, and
 * the caller must then print 估算 next to the figure.
 */
export const perMillion = (cny, quota) => {
  if (!(Number.isFinite(cny) && cny > 0) || !quota || !(quota.min > 0)) return null;
  return { value: (cny / quota.min) * 1_000_000, estimated: isEstimated(quota) };
};

/** The monthly token quota, when the plan publishes exactly one window of it. */
export const monthlyTokenQuota = (plan) => tokenQuotas(plan).find((q) => q.window === 'month') ?? null;

/**
 * English planversus page for one plan. Site 7 slugs the plan as
 * "<sellerKey> <productKey> <planKey>" with underscores turned into hyphens,
 * and every live plan in the feed has a page there.
 */
export const planversusUrl = (plan) => `${PLANVERSUS}/coding/${plan.slug}/`;

const slugify = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * Read and validate reference/coding-plans.json. Throws on a shape the site
 * cannot render honestly, so a changed feed fails the build instead of
 * publishing a wrong number.
 */
export const loadCodingPlans = (referenceDir) => {
  const raw = JSON.parse(fs.readFileSync(path.join(referenceDir, 'coding-plans.json'), 'utf8'));
  if (raw.schemaVersion !== 1 || !Array.isArray(raw.plans) || !raw.plans.length) throw new Error('coding-plans.json: unexpected shape');
  const plans = [];
  const seen = new Set();
  for (const p of raw.plans) {
    if (!p.ref || seen.has(p.ref)) throw new Error(`coding-plans.json: bad ref ${p.ref}`);
    seen.add(p.ref);
    if (!p.provider || !p.planName || !p.sellerKey || !p.productKey || !p.planKey) throw new Error(`coding-plans.json: ${p.ref} missing identity`);
    if (!Array.isArray(p.prices) || !Array.isArray(p.includedQuota) || !Array.isArray(p.modelsCovered) || !Array.isArray(p.models)) {
      throw new Error(`coding-plans.json: ${p.ref} missing fields`);
    }
    if (!['personal', 'both', 'enterprise'].includes(p.audienceType)) throw new Error(`coding-plans.json: ${p.ref} audience ${p.audienceType}`);
    if (!LIVE_STATUS.includes(p.status) && p.status !== 'discontinued') throw new Error(`coding-plans.json: ${p.ref} status ${p.status}`);
    for (const q of p.includedQuota) {
      if (!WINDOWS.some(([k]) => k === q.window)) throw new Error(`coding-plans.json: ${p.ref} quota window ${q.window}`);
      if (!UNITS[q.unit]) throw new Error(`coding-plans.json: ${p.ref} quota unit ${q.unit}`);
      if (!['exact', 'range', 'unlimited'].includes(q.kind)) throw new Error(`coding-plans.json: ${p.ref} quota kind ${q.kind}`);
      if (!['official', 'derived'].includes(q.origin) || typeof q.estimated !== 'boolean') throw new Error(`coding-plans.json: ${p.ref} quota origin/estimated missing`);
      if (q.kind !== 'unlimited' && !(Number.isFinite(q.min) && q.min >= 0)) throw new Error(`coding-plans.json: ${p.ref} quota without an amount`);
    }
    for (const x of p.prices) {
      if (!PERIODS[x.period]) throw new Error(`coding-plans.json: ${p.ref} price period ${x.period}`);
      if (!['exact', 'free', 'contact', 'unknown'].includes(x.kind)) throw new Error(`coding-plans.json: ${p.ref} price kind ${x.kind}`);
      if (!['CNY', 'USD'].includes(x.currency)) throw new Error(`coding-plans.json: ${p.ref} currency ${x.currency}`);
      if ((x.kind === 'exact' || x.kind === 'free') && !(Number.isFinite(x.amount) && x.amount >= 0)) throw new Error(`coding-plans.json: ${p.ref} price without an amount`);
    }
    const verified = String(p.lastVerifiedAt ?? '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(verified)) throw new Error(`coding-plans.json: ${p.ref} has no verification date`);
    plans.push({
      ref: p.ref,
      slug: slugify(`${p.sellerKey} ${p.productKey} ${p.planKey}`),
      provider: p.provider,
      sellerKey: p.sellerKey,
      sellerName: p.sellerName,
      productKey: p.productKey,
      productName: p.productName,
      productType: p.productType,
      planKey: p.planKey,
      planName: p.planName,
      audienceType: p.audienceType,
      status: p.status,
      statusNote: p.statusNote ?? '',
      region: p.region ?? null,
      prices: p.prices,
      includedQuota: p.includedQuota,
      modelsCovered: p.modelsCovered,
      models: p.models,
      url: p.url,
      sourceUrl: p.sourceUrl ?? null,
      lastVerifiedAt: verified,
    });
  }
  const slugs = new Map();
  for (const p of plans) {
    if (slugs.has(p.slug)) throw new Error(`coding-plans.json: slug collision ${p.slug}`);
    slugs.set(p.slug, p);
  }

  /* consumer-buyable: not enterprise, not discontinued, and carrying a CNY price */
  const consumer = plans.filter((p) => p.audienceType !== 'enterprise' && LIVE_STATUS.includes(p.status) && p.prices.some((x) => x.currency === 'CNY'));
  const sellers = SELLER_ORDER
    .map((key) => ({ key, ...SELLERS[key], plans: consumer.filter((p) => p.sellerKey === key) }))
    .filter((s) => s.plans.length);
  for (const key of new Set(consumer.map((p) => p.sellerKey))) {
    if (!SELLERS[key]) throw new Error(`coding-plans.json: consumer seller ${key} has no display copy`);
  }
  const skipped = {
    enterprise: plans.filter((p) => p.audienceType === 'enterprise').length,
    discontinued: plans.filter((p) => p.status === 'discontinued').length,
    noCny: plans.filter((p) => p.audienceType !== 'enterprise' && LIVE_STATUS.includes(p.status) && !p.prices.some((x) => x.currency === 'CNY')).length,
  };
  return {
    generatedAt: String(raw.generatedAt).slice(0, 10),
    plans,
    byRef: new Map(plans.map((p) => [p.ref, p])),
    consumer,
    sellers,
    skipped,
  };
};

/**
 * Relay medians from model-leaderboards.json: per model, the median of
 * (input + output) / 2 over offers with a price, in CNY per million tokens.
 * Offers without a price are skipped, never estimated. Returns {} when the
 * snapshot is absent, so a missing feed degrades to "no relay figure" instead
 * of a guessed one.
 */
export const loadRelayMedians = (referenceDir) => {
  const file = path.join(referenceDir, 'model-leaderboards.json');
  if (!fs.existsSync(file)) return { generatedAt: null, window: null, bySlug: {} };
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (raw.schemaVersion !== 1 || !raw.models) throw new Error('model-leaderboards.json: unexpected shape');
  const median = (xs) => {
    const s = [...xs].sort((a, b) => a - b);
    const m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  };
  const bySlug = {};
  for (const [slug, model] of Object.entries(raw.models)) {
    const blended = [];
    for (const o of model.offers ?? []) {
      if (!o.price || o.price.currency !== 'CNY' || o.price.perTokens !== 1_000_000) continue;
      if (!Number.isFinite(o.price.input) || !Number.isFinite(o.price.output)) continue;
      blended.push((o.price.input + o.price.output) / 2);
    }
    if (!blended.length) continue;
    bySlug[slug] = { name: model.name, provider: model.provider, n: blended.length, median: median(blended) };
  }
  return {
    generatedAt: String(raw.generatedAt).slice(0, 10),
    window: raw.measurementWindow ?? null,
    bySlug,
  };
};

/**
 * The relay comparison for one plan's covered models: the models that both
 * the plan lists (by catalogSlug) and the leaderboard prices. Empty when
 * nothing overlaps — the page then says so instead of inventing a figure.
 */
export const relayForPlan = (plan, relay) => (plan.models ?? [])
  .filter((m) => m.catalogSlug && relay.bySlug[m.catalogSlug])
  .map((m) => ({ name: m.name, slug: m.catalogSlug, ...relay.bySlug[m.catalogSlug] }));
