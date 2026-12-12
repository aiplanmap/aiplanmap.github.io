import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

import assert from 'node:assert/strict';
import {
  loadCodingPlans,
  monthlyCny,
  firstMonthCny,
  quotaLine,
  STATUS_LABEL,
  monthlyTokenQuota,
  isEstimated,
  loadRelayMedians,
  relayForPlan,
} from '../coding-plans.mjs';

const base = 'https://www.hvoyai.com/__provider-price/official-ai-plans?version=2&product=';
const codingSource = 'https://raw.githubusercontent.com/hvoyai/awesome-ai-api/main/coding-plans.json';
const products = ['chatgpt', 'gemini', 'claude'];
const sources = Object.fromEntries(products.map((k) => [k, base + k]));
const feeds = {
  ...sources,
  coding: codingSource,
  relay: 'https://raw.githubusercontent.com/hvoyai/awesome-ai-api/main/model-leaderboards.json',
};
const fileName = (k) =>
  k === 'relay'
    ? 'model-leaderboards.json'
    : k === 'coding'
      ? 'coding-plans.json'
      : `official-plans-${k}.json`;
export async function refresh(snapshot, relayDir) {
  if (!snapshot) {
    snapshot = fs.mkdtempSync(path.join(os.tmpdir(), 'planmap-'));
    console.log('公开源快照保存到', snapshot);
    await Promise.all(
      Object.entries(feeds).map(async ([k, url]) => {
        const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
        if (!response.ok) throw Error(`${k}: ${response.status}`);
        const folder = path.join(snapshot, k);
        fs.mkdirSync(folder);
        fs.writeFileSync(path.join(folder, fileName(k)), JSON.stringify(await response.json()), {
          flag: 'wx',
        });
      }),
    );
  }
  const channels = { web_direct: '官网', app_store: 'App Store' };
  const taxes = { excluded: '未含税', included: '含税', unknown: '税费未说明' };
  function safeUrl(url) {
    const parsed = new URL(url);
    assert(parsed.protocol === 'https:' && !parsed.username && !parsed.password);
    return parsed.href;
  }
  const offers = [];
  let excluded = 0;
  for (const key of products) {
    const feed = JSON.parse(fs.readFileSync(path.join(snapshot, key, fileName(key)), 'utf8'));
    assert(feed.ok && feed.productKey === key && feed.plans.length && feed.enabled);
    for (const p of feed.plans) {
      const items = feed.items.filter((x) => x.planKey === p.planKey);
      const quotes = [];
      for (const x of items) {
        if (
          x.status !== 'available' ||
          x.isStale ||
          !x.fxValid ||
          !x.eligibleForLowestPrice ||
          x.billingPeriod !== 'monthly' ||
          x.priceKind !== 'exact'
        ) {
          excluded++;
          continue;
        }
        // The feed's finalMonthlyCny may represent an ex-tax price. Keep the sticker and its conversion together.
        assert(
          x.priceAmount > 0 &&
            x.fxRateToCny > 0 &&
            Number.isFinite(x.priceAmountCny) &&
            Math.abs(x.priceAmount * x.fxRateToCny - x.priceAmountCny) < 0.01,
        );
        assert(channels[x.channelSlug] && taxes[x.taxTreatment]);
        quotes.push({
          code: x.countryCode,
          region: x.countryName.zh,
          en: x.countryName.en,
          channel: channels[x.channelSlug],
          price: x.priceAmountCny,
          local: `${x.currencyCode} ${x.priceAmount.toLocaleString('en-US', { maximumFractionDigits: 4 })}`,
          date: x.verifiedAt.slice(0, 10),
          fx: x.fxDate,
          tax: taxes[x.taxTreatment],
          url: safeUrl(x.purchaseUrl),
        });
      }
      quotes.sort((a, b) => a.price - b.price || a.code.localeCompare(b.code));
      assert(quotes.length && quotes.some((q) => q.code === 'US'), p.planKey);
      offers.push({
        id: key + '-' + p.planKey,
        brand: key,
        name: p.planName.zh,
        slug: p.planKey === 'web-v1-ai-ultra-100' ? 'ai-ultra-100' : p.planKey.replace(/-monthly$/, ''),
        quotes,
      });
    }
  }
  const priority = [
    'chatgpt-plus-monthly',
    'gemini-ai-pro',
    'claude-pro-monthly',
    'chatgpt-pro-100',
    'gemini-ai-ultra',
    'claude-max-5x-monthly',
  ];
  const order = (x) => (priority.includes(x.id) ? priority.indexOf(x.id) : priority.length);
  offers.sort((a, b) => order(a) - order(b));
  const feed = loadCodingPlans(path.join(snapshot, 'coding'));
  const relay = loadRelayMedians(relayDir || path.join(snapshot, 'relay'));
  assert(relay.generatedAt && Object.keys(relay.bySlug).length, '缺少模型报价');
  const types = {
    coding_plan: 'Coding Plan',
    token_plan: 'Token Plan',
    hy_token_plan: 'Hy Token Plan',
    m_plan: 'M Plan',
  };
  const coding = feed.sellers
    .flatMap((s) =>
      s.plans.map((p) => {
        const fee = monthlyCny(p),
          intro = firstMonthCny(p);
        assert(types[p.productKey]);
        const quota = monthlyTokenQuota(p);
        const expiry = p.statusNote.match(/(?:ends on|through) (\d{4}-\d{2}-\d{2})/)?.[1];
        const closed = /New sales stopped|Closed to new purchases/i.test(p.statusNote);
        const status = closed ? '暂停新购' : STATUS_LABEL[p.status];
        return {
          id: p.slug,
          seller: s.short,
          brand: p.sellerKey,
          type: types[p.productKey],
          name: p.planName.replace(/ \(personal\)$/i, ''),
          extra: p.planKey.includes('extra_bundle'),
          status,
          fee,
          intro: intro !== fee && (!expiry || expiry >= feed.generatedAt) ? intro : null,
          limit: quota ? quota.min / 1e6 : null,
          estimated: quota ? isEstimated(quota) : false,
          rates: relayForPlan(p, relay).map((r) => ({ name: r.name, n: r.n, median: r.median })),
          models: p.modelsCovered,
          quotas: p.includedQuota.map(quotaLine),
          date: p.lastVerifiedAt,
          url: safeUrl(p.sourceUrl),
        };
      }),
    )
    .sort((a, b) => b.date.localeCompare(a.date) || a.fee - b.fee);
  assert(coding.length === feed.consumer.length && coding.length);
  assert(new Set([...offers, ...coding].map((p) => p.id)).size === offers.length + coding.length);
  return { offers, coding, excluded, codingDate: feed.generatedAt, relayDate: relay.generatedAt };
}
