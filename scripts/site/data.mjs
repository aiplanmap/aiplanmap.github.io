import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';

const base = 'https://www.hvoyai.com/__provider-price/official-ai-plans?version=2&product=';
const products = ['chatgpt', 'gemini', 'claude'];
const fileName = (k) => `official-plans-${k}.json`;
export async function refresh(snapshot) {
  if (!snapshot) {
    const feeds = await Promise.all(
      products.map(async (product) => {
        const response = await fetch(base + product, { signal: AbortSignal.timeout(30000) });
        if (!response.ok) throw Error(`${product}: ${response.status}`);
        return [product, await response.json()];
      }),
    );
    snapshot = fs.mkdtempSync(path.join(os.tmpdir(), 'planmap-'));
    console.log('快照保存到', snapshot);
    for (const [k, data] of feeds) {
      const folder = path.join(snapshot, k);
      fs.mkdirSync(folder);
      fs.writeFileSync(path.join(folder, fileName(k)), JSON.stringify(data), { flag: 'wx' });
    }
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
  assert(new Set(offers.map((p) => p.id)).size === offers.length);
  return { offers, excluded };
}
