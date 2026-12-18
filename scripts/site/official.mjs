import assert from 'node:assert/strict';

export const endpoint = 'https://www.hvoyai.com/__provider-price/official-ai-plans?version=2';
export const localDay = (timestamp) =>
  new Date(Date.parse(timestamp) + 8 * 3600000).toISOString().slice(0, 10);
const positive = (n) => Number.isFinite(n) && n > 0;
const key = /^[a-z0-9][a-z0-9-]*$/;

// A plan key is only unique within a product. A billing-period change is a new series.
export function officialSnapshot(feed) {
  assert(feed.ok && feed.enabled && feed.version === 2 && feed.productKey === '', '需要完整 v2 产品目录');
  const captured = new Date(feed.generatedAt).toISOString();
  const products = new Map(feed.products.map((p) => [p.productKey, p.name.zh]));
  const regions = new Map(feed.regions.map((r) => [r.countryCode, r.countryName]));
  const channels = new Set(feed.channels.map((c) => c.channelSlug));
  const plans = new Map();
  for (const p of feed.plans) {
    assert(products.get(p.productKey) && key.test(p.productKey) && key.test(p.planKey) && p.planName.zh);
    assert(['monthly', 'annual', 'weekly'].includes(p.billingPeriod), `未知周期 ${p.billingPeriod}`);
    assert(!plans.has(p.planId));
    plans.set(p.planId, {
      id: `${p.productKey}/${p.planKey}/${p.billingPeriod}`,
      brand: p.productKey,
      product: products.get(p.productKey),
      name: p.planName.zh,
      period: p.billingPeriod,
    });
  }
  assert(plans.size && new Set([...plans.values()].map((p) => p.brand)).size === products.size);
  const seen = new Set();
  const references = new Map();
  for (const x of feed.items) {
    if (x.currencyCode !== 'USD' || !x.fxValid || x.isStale || x.status !== 'available') continue;
    const k = `${x.channelSlug}/${x.fxDate}`;
    assert(
      positive(x.fxRateToCny) && (!references.has(k) || references.get(k) === x.fxRateToCny),
      `美元汇率冲突 ${k}`,
    );
    references.set(k, x.fxRateToCny);
  }
  const quotes = feed.items.map((x) => {
    const plan = plans.get(x.planId);
    assert(plan && plan.id === `${x.productKey}/${x.planKey}/${x.billingPeriod}`, '套餐与报价不匹配');
    const code = x.countryCode,
      channel = x.channelSlug;
    assert(
      regions.has(code) &&
        /^[A-Z]{2}$/.test(code) &&
        channels.has(channel) &&
        /^[a-z][a-z0-9_-]*$/.test(channel),
    );
    seen.add(plan.id);
    const weekly = plan.period === 'weekly';
    const valid =
      x.status === 'available' && x.priceKind === 'exact' && x.isStale === false && x.fxValid === true;
    // Weekly offers have no monthly equivalent. Only use their actual per-week sticker.
    const usable = valid && (weekly || x.eligibleForLowestPrice === true);
    const months = plan.period === 'annual' ? 12 : 1;
    const net = weekly ? x.priceAmount : x.finalPriceAmount;
    const reference = references.get(`${channel}/${x.fxDate}`);
    const usdRate = usable && reference ? x.fxRateToCny / reference : null;
    const price = weekly ? x.priceAmountCny : x.finalMonthlyCny;
    if (usable) {
      assert(
        positive(price) && positive(x.priceAmount) && positive(x.priceAmountCny) && positive(x.fxRateToCny),
      );
      assert(/^[A-Z]{3}$/.test(x.currencyCode) && x.fxDate && Number.isFinite(Date.parse(x.verifiedAt)));
      assert(Math.abs(x.priceAmount * x.fxRateToCny - x.priceAmountCny) < 0.01, '标价与汇率不一致');
      assert(
        positive(net) && Math.abs((net * x.fxRateToCny) / months - price) < 0.01,
        '当地比价金额与周期不一致',
      );
    }
    return {
      net: net ?? null,
      kind: x.priceKind,
      usdRate,
      usd: usdRate ? (net * usdRate) / months : null,
      plan: plan.id,
      code,
      channel,
      currency: x.currencyCode,
      amount: x.priceAmount,
      stickerCny: x.priceAmountCny,
      fx: x.fxRateToCny,
      fxDate: x.fxDate,
      tax: x.taxTreatment,
      verified: x.verifiedAt,
      status: x.status,
      stale: Number(x.isStale),
      fxValid: Number(x.fxValid),
      eligible: Number(x.eligibleForLowestPrice),
      price: usable ? price : null,
    };
  });
  assert(seen.size === plans.size && quotes.some((q) => q.code === 'US' && q.price), '缺少套餐或美区价格');
  return {
    captured,
    day: localDay(captured),
    plans: [...plans.values()],
    quotes,
    regions: [...regions].map(([code, name]) => ({ code, zh: name.zh, en: name.en })),
  };
}

const geometricMean = (a) => Math.exp(a.reduce((sum, n) => sum + Math.log(n), 0) / a.length);
export function compareMarkets(snapshot, minimum = 70) {
  const plans = new Map(snapshot.plans.map((p) => [p.id, { ...p, best: new Map() }]));
  for (const q of snapshot.quotes) {
    if (q.usd == null) continue;
    const { best } = plans.get(q.plan);
    const previous = best.get(q.code);
    if (!previous || q.usd < previous.usd || (q.usd === previous.usd && q.channel === 'web_direct'))
      best.set(q.code, q);
  }
  for (const p of plans.values()) {
    p.low = [...p.best.values()].sort((a, b) => a.usd - b.usd || a.code.localeCompare(b.code))[0];
    p.us = p.best.get('US');
  }
  const basket = [...plans.values()].filter((p) => p.period === 'monthly' && p.us && p.best.size >= minimum);
  const markets = snapshot.regions
    .map((r) => {
      const ratios = new Map();
      let count = 0,
        cheaper = 0;
      for (const p of basket) {
        const q = p.best.get(r.code);
        if (!q) continue;
        if (!ratios.has(p.brand)) ratios.set(p.brand, []);
        ratios.get(p.brand).push(q.usd / p.us.usd);
        count++;
        if (q.usd < p.us.usd) cheaper++;
      }
      const index =
        count && count === basket.length ? geometricMean([...ratios.values()].map(geometricMean)) : null;
      return { ...r, count, cheaper, index };
    })
    .sort((a, b) => (a.index ?? Infinity) - (b.index ?? Infinity) || a.code.localeCompare(b.code));
  return { plans: [...plans.values()], basket, markets };
}
