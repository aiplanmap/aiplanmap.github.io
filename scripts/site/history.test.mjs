import test from 'node:test';
import assert from 'node:assert/strict';
import { localDatabase } from './archive.mjs';
import { officialSnapshot, compareMarkets } from './official.mjs';
import { schema, prepareDay, exportTrends } from './history.mjs';

const codes = [
  'US',
  'EG',
  ...Array.from({ length: 68 }, (_, i) => 'ABC'[Math.floor(i / 26)] + String.fromCharCode(65 + (i % 26))),
];
const id = 'alpha/pro/monthly';
function sample(generatedAt = '2026-12-17T16:01:00Z', fx = 1) {
  const plans = [
    ['alpha', 'pro'],
    ['alpha', 'max'],
    ['beta', 'pro'],
    ['beta', 'year'],
    ['beta', 'week'],
  ].map(([productKey, planKey], i) => ({
    planId: String(i),
    planName: { zh: planKey },
    productKey,
    planKey,
    billingPeriod: ['monthly', 'monthly', 'monthly', 'annual', 'weekly'][i],
  }));
  const regions = [...codes, 'ZZ'].map((countryCode) => ({
    countryCode,
    countryName: { zh: countryCode, en: countryCode },
  }));
  const items = plans.flatMap((p, i) =>
    codes.map((countryCode) => {
      const priceAmount = countryCode === 'EG' ? [25, 100, 200, 240, 5][i] : 100;
      const fxRateToCny = countryCode === 'EG' ? fx : 1;
      const priceAmountCny = priceAmount * fxRateToCny;
      return {
        ...p,
        countryCode,
        channelSlug: 'web_direct',
        currencyCode: countryCode === 'EG' ? 'EGP' : 'USD',
        priceAmount,
        finalPriceAmount: priceAmount,
        fxRateToCny,
        priceAmountCny,
        finalMonthlyCny: i === 4 ? null : priceAmountCny / (i === 3 ? 12 : 1),
        verifiedAt: generatedAt,
        fxDate: generatedAt.slice(0, 10),
        taxTreatment: 'unknown',
        priceKind: 'exact',
        status: 'available',
        isStale: false,
        fxValid: true,
        eligibleForLowestPrice: i !== 4,
      };
    }),
  );
  items.push({
    ...items[1],
    channelSlug: 'app_store',
    isStale: true,
    priceAmount: 1,
    priceAmountCny: 1,
    finalMonthlyCny: 1,
  });
  return {
    ok: true,
    enabled: true,
    version: 2,
    productKey: '',
    generatedAt,
    regions,
    plans,
    items,
    channels: [{ channelSlug: 'web_direct' }, { channelSlug: 'app_store' }],
    products: ['alpha', 'beta'].map((productKey) => ({ productKey, name: { zh: productKey } })),
  };
}
const snapshot = (...args) => officialSnapshot(sample(...args));

test('equal weight by product; sparse regions, stale prices, annual and weekly offers do not bias ASPI', () => {
  const { basket, markets, plans } = compareMarkets(snapshot());
  assert.equal(basket.length, 3);
  assert.equal(markets.find((m) => m.code === 'EG').index, 1);
  assert.equal(markets.find((m) => m.code === 'ZZ').index, null);
  assert.equal(plans[0].low.usd, 25);
  assert.equal(plans[3].best.get('EG').usd, 20);
  assert.equal(plans[3].low.usd, 100 / 12);
  assert.equal(plans[4].low.usd, 5);
});

function fixture(t) {
  const db = localDatabase();
  t.after(db.close);
  db.importSql(schema);
  const write = async (s) => {
    const batch = await prepareDay(db.query, s);
    if (batch) db.importSql(batch.sql);
    return batch?.stats;
  };
  const prices = () =>
    db
      .query(`SELECT * FROM usd_history WHERE plan='${id}' AND code='EG' ORDER BY day`)
      .map((r) => [r.day, r.amount, r.usd]);
  return { ...db, write, prices };
}

test('USD by FX day/channel, no USD fallback, annual and weekly in their own units', async (t) => {
  const { write, query } = fixture(t);
  const f = sample();
  for (const x of f.items)
    if (x.currencyCode === 'USD') {
      x.fxRateToCny = 5;
      x.priceAmountCny *= 5;
      x.finalMonthlyCny = x.finalMonthlyCny === null ? null : x.finalMonthlyCny * 5;
    }
  f.items[1].finalPriceAmount = 20;
  f.items[1].finalMonthlyCny = 20;
  f.items[2].fxDate = '2026-12-15';
  f.items[2].fxRateToCny = 4;
  f.items[2].priceAmountCny = f.items[2].finalMonthlyCny = 400;
  f.items[71].fxDate = '2026-12-15';
  f.items[f.items.length - 1] = { ...f.items[1], channelSlug: 'app_store' };
  const s = officialSnapshot(f);
  assert.equal(s.quotes.at(-1).usd, null);
  await write(s);
  const rows = query('SELECT * FROM usd_history');
  assert.equal(rows.length, s.quotes.filter((q) => q.usd).length);
  for (const r of rows)
    assert.equal(
      r.usd,
      s.quotes.find((q) => q.plan === r.plan && q.code === r.code && q.channel === r.channel).usd,
    );
  assert.equal(rows.find((r) => r.plan === id && r.code === 'EG').usd, 4);
  assert.equal(rows.find((r) => r.plan === 'alpha/max/monthly' && r.code === 'EG').usd, 25);
});

test('UTC+8, pure FX changes, gaps and same-day correction without new sticker events', async (t) => {
  const { query, write, prices } = fixture(t);
  const first = snapshot();
  assert.equal(first.day, '2026-12-18');
  await write(first);
  assert.equal(await write(first), undefined);
  assert.equal((await write(snapshot('2026-12-18T15:59:00Z', 2))).changes, 0);
  await assert.rejects(write(first), /较旧/);
  const next = snapshot('2026-12-19T16:00:00Z', 3);
  const typo = structuredClone(next);
  typo.captured = '2026-12-19T16:00:00.001Z';
  typo.quotes[1].amount = 26;
  assert.equal((await write(typo)).changes, 1);
  next.captured = '2026-12-19T16:01:00.000Z';
  assert.equal((await write(next)).changes, 0);
  assert.deepEqual(prices(), [
    ['2026-12-18', 25, 50],
    ['2026-12-20', 25, 75],
  ]);
  assert.equal(query('SELECT * FROM price_history').length, first.quotes.length);
  const trends = await exportTrends(query, next);
  assert.deepEqual(
    trends.plans[id].map((x) => x[1]),
    [50, 75],
  );
  assert.equal(trends.countries.ZZ[0][1], null);
});

test('missing quote ends series, returning quote restarts it; stale batches abort', async (t) => {
  const { write, prices, query, importSql } = fixture(t);
  const first = snapshot();
  await write(first);
  const gone = snapshot('2026-12-18T16:00:00Z');
  gone.quotes.splice(1, 1);
  const stale = await prepareDay(query, gone);
  await write(gone);
  assert.throws(() => importSql(stale.sql), /CHECK/);
  const back = snapshot('2026-12-19T16:00:00Z');
  assert.equal((await write(back)).changes, 1);
  assert.deepEqual(prices(), [
    ['2026-12-18', 25, 25],
    ['2026-12-20', 25, 25],
  ]);
  const bad = snapshot('2026-12-20T16:00:00Z');
  bad.quotes.push(bad.quotes[0]);
  await assert.rejects(write(bad), /重复/);
  assert.equal(query('SELECT COUNT(*) n FROM observations')[0].n, 3);
});
