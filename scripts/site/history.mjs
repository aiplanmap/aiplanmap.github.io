import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { compareMarkets, localDay } from './official.mjs';

export const schema = fs.readFileSync(new URL('d1.sql', import.meta.url), 'utf8');
const literal = (v) => {
  if (v === null) return 'NULL';
  if (Number.isFinite(v)) return String(v);
  assert(typeof v === 'string' && !v.includes('\0'), '无效的 SQL 值');
  return `'${v.replaceAll("'", "''")}'`;
};
// Wrangler file imports are atomic. Keep every individual statement under D1's 100 KB limit.
function* insert(table, rows, suffix = '') {
  let values = [],
    bytes = 0;
  const sql = () => `INSERT INTO ${table} VALUES ${values.join(',')}${suffix};`;
  for (const row of rows) {
    const value = `(${row.map(literal).join(',')})`;
    const size = Buffer.byteLength(value) + 1;
    assert(size < 90000);
    if (bytes + size > 90000) {
      yield sql();
      values = [];
      bytes = 0;
    }
    values.push(value);
    bytes += size;
  }
  if (values.length) yield sql();
}
const key = (r) => `${r.plan}:${r.code}:${r.channel}`;
const state = (q) => [
  q.plan,
  q.code,
  q.channel,
  q.currency ?? null,
  q.amount ?? null,
  q.net ?? null,
  q.tax ?? null,
  q.status,
  q.kind ?? null,
  q.stale,
  q.eligible,
  q.usable,
  q.fx_valid,
];
const group = (q) => `${q.channel}/${q.currency}`;
function rateRows(day, quotes) {
  const rates = [],
    exceptions = [];
  for (const items of Map.groupBy(
    quotes.filter((q) => q.usd !== null),
    group,
  ).values()) {
    const days = [...Map.groupBy(items, (q) => q.fxDate)].sort(
      ([a, x], [b, y]) => y.length - x.length || b.localeCompare(a),
    );
    for (const [date, entries] of days) {
      const q = entries[0];
      assert(
        entries.every((e) => e.usdRate === q.usdRate),
        `同一汇率日出现冲突 ${group(q)} ${date}`,
      );
      const main = date === days[0][0];
      rates.push([day, q.channel, q.currency, date, q.usdRate, Number(main)]);
      if (!main) for (const e of entries) exceptions.push([day, e.plan, e.code, e.channel, date]);
    }
  }
  return { rates, exceptions };
}

export const latestSql = 'SELECT day,captured,quotes,usable FROM observations ORDER BY day DESC LIMIT 1';
// Compare with the last *previous* day so a same-day correction can also undo a change.
export async function prepareDay(query, snapshot) {
  const { day, captured, quotes } = snapshot;
  assert(localDay(captured) === day && new Date(captured).toISOString() === captured);
  const [latest] = await query(latestSql);
  assert(!latest || latest.captured <= captured, '拒绝用较旧的数据覆盖历史');
  if (latest?.captured === captured) return null;
  const usable = quotes.filter((q) => q.usd > 0).length;
  const { basket, markets, plans } = compareMarkets(snapshot);
  assert(basket.length && markets.some((r) => r.code === 'US' && r.index === 1), '没有可用的美元指数样本');
  if (latest)
    assert(quotes.length >= latest.quotes * 0.9 && usable >= latest.usable * 0.9, '报价数骤降，保留上次快照');
  const members = JSON.stringify(basket.map((p) => p.id).sort());
  const version = createHash('sha256')
    .update('usd-v1:' + members)
    .digest('hex')
    .slice(0, 16);
  const prior = latest
    ? await query(`SELECT h.* FROM price_history h JOIN (
    SELECT plan,code,channel,MAX(day) day FROM price_history WHERE day<${literal(day)} GROUP BY plan,code,channel
    ) last USING(plan,code,channel,day) WHERE h.status<>'missing'`)
    : [];
  const before = new Map(prior.map((q) => [key(q), q]));
  const today =
    latest?.day === day ? await query(`SELECT * FROM price_history WHERE day=${literal(day)}`) : [];
  const stored = new Map(today.map((q) => [key(q), q]));
  const changes = [],
    seen = new Set();
  function change(row) {
    const k = row.slice(0, 3).join(':');
    if (!stored.has(k) || JSON.stringify(state(stored.get(k))) !== JSON.stringify(row))
      changes.push([day, ...row]);
    stored.delete(k);
  }
  for (const q of quotes) {
    const k = key(q);
    assert(!seen.has(k), `报价重复 ${k}`);
    seen.add(k);
    const row = state({ ...q, usable: Number(q.usd !== null), fx_valid: q.fxValid });
    if (!before.has(k) || JSON.stringify(state(before.get(k))) !== JSON.stringify(row)) change(row);
    before.delete(k);
  }
  for (const q of before.values())
    change([q.plan, q.code, q.channel, null, null, null, null, 'missing', null, null, null, 0, null]);
  const obsolete = [...stored.values()].map((r) => `(${[r.plan, r.code, r.channel].map(literal).join(',')})`);
  const removals = [];
  for (let i = 0; i < obsolete.length; i += 100)
    removals.push(
      `DELETE FROM price_history WHERE day=${literal(day)} AND (plan,code,channel) IN (VALUES ${obsolete.slice(i, i + 100).join(',')});`,
    );
  const { rates, exceptions } = rateRows(day, quotes);
  const previous = literal(latest?.captured ?? null);
  const statements = [
    // Optimistic concurrency guard: a stale writer must fail before deleting any rows.
    `CREATE TABLE IF NOT EXISTS sync_guard (ok INTEGER CHECK(ok=1));`,
    `INSERT INTO sync_guard SELECT (SELECT MAX(captured) FROM observations) IS ${previous};`,
    'DELETE FROM sync_guard;',
    ...removals,
    ...['exchange_rates', 'fx_exceptions', 'daily_lowest_prices', 'daily_country_index'].map(
      (table) => `DELETE FROM ${table} WHERE day=${literal(day)};`,
    ),
    ...insert(
      'observations',
      [[day, captured, quotes.length, usable, version, members]],
      ' ON CONFLICT(day) DO UPDATE SET captured=excluded.captured,quotes=excluded.quotes,usable=excluded.usable,basket_version=excluded.basket_version,basket=excluded.basket',
    ),
    ...insert(
      'plans',
      plans.map((p) => [p.id, p.brand, p.product, p.name, p.period]),
      ' ON CONFLICT(id) DO UPDATE SET product=excluded.product,name=excluded.name WHERE product<>excluded.product OR name<>excluded.name',
    ),
    ...insert(
      'price_history',
      changes,
      ' ON CONFLICT(day,plan,code,channel) DO UPDATE SET currency=excluded.currency,amount=excluded.amount,net=excluded.net,tax=excluded.tax,status=excluded.status,kind=excluded.kind,stale=excluded.stale,eligible=excluded.eligible,usable=excluded.usable,fx_valid=excluded.fx_valid',
    ),
    ...insert('exchange_rates', rates),
    ...insert('fx_exceptions', exceptions),
    ...insert(
      'daily_lowest_prices',
      plans.map((p) => [
        day,
        p.id,
        p.low?.code ?? null,
        p.low?.channel ?? null,
        p.low?.usd ?? null,
        p.us?.usd ?? null,
        p.us ? 1 - p.low.usd / p.us.usd : null,
      ]),
    ),
    ...insert(
      'daily_country_index',
      markets.map((m, i) => [
        day,
        m.code,
        m.index,
        m.index === null ? null : i + 1,
        m.count,
        m.cheaper,
        version,
      ]),
    ),
  ];
  return {
    sql: statements.join('\n'),
    stats: {
      day,
      usable,
      changes: changes.length,
      rates: rates.length,
      exceptions: exceptions.length,
      plans: plans.length,
      ranked: markets.filter((m) => m.index).length,
    },
  };
}

export async function exportTrends(query, snapshot) {
  const [latest] = await query(latestSql);
  assert.equal(latest?.captured, snapshot.captured, '趋势与当前快照不一致');
  const lows = await query(
    'SELECT day,plan,code,channel,lowest_usd,us_price_usd FROM daily_lowest_prices ORDER BY day',
  );
  const markets = await query(
    'SELECT day,code,coefficient,rank,sample_count,basket_version FROM daily_country_index ORDER BY day',
  );
  const plans = {},
    countries = {};
  for (const r of lows) (plans[r.plan] ??= []).push([r.day, r.lowest_usd, r.code, r.channel, r.us_price_usd]);
  for (const r of markets)
    (countries[r.code] ??= []).push([r.day, r.coefficient, r.rank, r.sample_count, r.basket_version]);
  const current = compareMarkets(snapshot);
  for (const p of current.plans) {
    const last = plans[p.id]?.at(-1);
    assert(
      last?.[0] === snapshot.day && (p.low ? Math.abs(last[1] - p.low.usd) < 1e-8 : last[1] === null),
      p.id,
    );
  }
  for (const r of current.markets) assert.equal(countries[r.code]?.at(-1)[0], snapshot.day);
  return { currency: 'USD', day: snapshot.day, plans, countries };
}
