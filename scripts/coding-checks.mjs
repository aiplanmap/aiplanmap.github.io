/**
 * Coding-plan checks for the 订阅价图 verifier (ADDENDUM-CODING.md).
 *
 * Every check recomputes from reference/coding-plans.json through
 * scripts/coding-plans.mjs — the same module the generator imports — and
 * compares against the built HTML. `codingErrors(pages)` returns the failures
 * grouped by gate item, so the negative tests can rerun it on mutated copies.
 *
 *   PLAN-1  page set: one seller page + one calculator per consumer seller,
 *           plus the index; nothing else under /plan/
 *   PLAN-2  every plan card: price, status, quota lines, per-million line and
 *           verification date match a recomputation
 *   PLAN-3  honesty: every estimated quota renders with 估算, every first-month
 *           price renders with 首月, null prices render 未公开, free renders ¥0
 *   PLAN-4  links: seller pages link hvoyai /coding-plans/<sellerKey>/ and the
 *           matching planversus page; the index links hvoyai /coding-plans/;
 *           home links the index and every seller page
 *   PLAN-5  calculators state the fixed assumptions and never price a
 *           first-month figure as the recurring cost
 */

import { loadCodingPlans, loadRelayMedians, quotaLine, monthlyCny, firstMonthCny, monthlyTokenQuota, perMillion, planversusUrl, isEstimated, STATUS_LABEL, HV } from './coding-plans.mjs';

const cnyText = (amount) => {
  const n = Number(amount);
  const decimals = Math.abs(n - Math.round(n)) > 0.001 ? 2 : 0;
  return `¥${n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: 2 })}`;
};
const unitText = (v) => (v >= 1 ? `¥${v.toFixed(2)}` : `¥${v.toFixed(4).replace(/0+$/, '')}`);

const norm = (s) => String(s).replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
const hrefsOf = (html) => new Set([...String(html).matchAll(/<a\b[^>]*href="([^"]+)"/g)].map((m) => m[1]));

const sellerPath = (s) => `/plan/${s.key.replace(/_/g, '-')}/`;
const sellerCalcPath = (s) => `${sellerPath(s)}calc/`;

/** The per-million line exactly as the generator prints it, or null. */
export const perMillionLine = (plan) => {
  const pm = perMillion(monthlyCny(plan), monthlyTokenQuota(plan));
  if (!pm) return null;
  return `每百万 token 约 ${unitText(pm.value)}${pm.estimated ? '（估算）' : ''}`;
};

/**
 * One plan card as it must appear: the plan name, the monthly price (or
 * 未公开), every CNY price row, every quota line, the per-million line.
 * Returns the list of substrings the card's text must contain.
 */
export const cardFacts = (plan) => {
  const facts = [plan.planName, STATUS_LABEL[plan.status], `核验日期 ${plan.lastVerifiedAt}`];
  const month = monthlyCny(plan);
  facts.push(month != null ? `${cnyText(month)}` : '未公开');
  for (const x of plan.prices.filter((p) => p.currency === 'CNY')) {
    if (x.kind === 'free' || x.amount === 0) facts.push('¥0');
    else if (x.kind === 'exact' && x.amount != null) facts.push(cnyText(x.amount));
    else facts.push('未公开');
    if (x.period === 'first_month') facts.push('首月');
  }
  if (plan.includedQuota.length) for (const q of plan.includedQuota) facts.push(quotaLine(q));
  else facts.push('未公布额度');
  const pm = perMillionLine(plan);
  if (pm) facts.push(pm);
  return facts;
};

let CODING = null;
let RELAY = null;
const codingData = (referenceDir) => {
  if (!CODING) {
    CODING = loadCodingPlans(referenceDir);
    RELAY = loadRelayMedians(referenceDir);
  }
  return CODING;
};

/** Expected /plan/ paths, recomputed from the data. */
export const expectedPlanPaths = (referenceDir) => {
  const coding = codingData(referenceDir);
  return ['/plan/', ...coding.sellers.flatMap((s) => [sellerPath(s), sellerCalcPath(s)])];
};

/** The coding feed's own date — coding pages cite this, not the subscription date. */
export const CODING_DATE = (referenceDir) => codingData(referenceDir).generatedAt;

/** The relay leaderboard's date, cited by the calculators. */
export const RELAY_DATE = (referenceDir) => {
  codingData(referenceDir);
  return RELAY.generatedAt;
};

export const codingErrors = (pages, referenceDir) => {
  const coding = codingData(referenceDir);
  const out = { 'PLAN-1': [], 'PLAN-2': [], 'PLAN-3': [], 'PLAN-4': [], 'PLAN-5': [] };
  const expected = expectedPlanPaths(referenceDir);

  for (const p of expected) if (!pages.has(p)) out['PLAN-1'].push(`missing coding page ${p}`);
  for (const p of pages.keys()) {
    if (p.startsWith('/plan/') && !expected.includes(p)) out['PLAN-1'].push(`${p}: coding page without a consumer seller`);
  }

  const index = pages.get('/plan/');
  if (index) {
    const indexText = norm(index);
    if (!/coding plan 对比/i.test(index) || !/token plan 对比/i.test(index)) out['PLAN-1'].push('/plan/: title does not carry coding plan 对比 / token plan 对比');
    for (const seller of coding.sellers) {
      if (!hrefsOf(index).has(sellerPath(seller))) out['PLAN-4'].push(`/plan/: no link to ${sellerPath(seller)}`);
    }
    if (!hrefsOf(index).has(`${HV}/coding-plans/`)) out['PLAN-4'].push('/plan/: no link to hvoyai /coding-plans/');
  }
  const home = pages.get('/');
  if (home) {
    if (!hrefsOf(home).has('/plan/')) out['PLAN-4'].push('/: no link to /plan/');
    for (const seller of coding.sellers) {
      if (!hrefsOf(home).has(sellerPath(seller))) out['PLAN-4'].push(`/: no link to ${sellerPath(seller)}`);
    }
  }

  for (const seller of coding.sellers) {
    const html = pages.get(sellerPath(seller));
    if (!html) continue;
    const text = norm(html);
    const links = hrefsOf(html);
    if (!links.has(`${HV}/coding-plans/${seller.key}/`)) out['PLAN-4'].push(`${sellerPath(seller)}: no hvoyai link for ${seller.key}`);
    if (!links.has(sellerCalcPath(seller))) out['PLAN-4'].push(`${sellerPath(seller)}: no link to its calculator`);
    for (const plan of seller.plans) {
      if (!links.has(planversusUrl(plan))) out['PLAN-4'].push(`${sellerPath(seller)}: no planversus link for ${plan.planName}`);
      for (const fact of cardFacts(plan)) {
        if (!text.includes(fact)) out['PLAN-2'].push(`${sellerPath(seller)}: ${plan.planName} missing "${fact}"`);
      }
    }
    /* honesty: an estimated quota rendered without 估算, and a first-month
       price presented as the recurring price in the card headline */
    const cards = new Map([...html.matchAll(/<article class="plan-card" data-plan="([^"]+)">([\s\S]*?)<\/article>/g)].map((m) => [m[1], norm(m[2])]));
    for (const plan of seller.plans) {
      for (const q of plan.includedQuota.filter(isEstimated)) {
        const bare = quotaLine(q).replace('（估算）', '');
        if (text.includes(bare) && !text.includes(quotaLine(q))) out['PLAN-3'].push(`${sellerPath(seller)}: estimated quota "${bare}" rendered without 估算`);
      }
      const first = firstMonthCny(plan);
      const month = monthlyCny(plan);
      if (first == null || first === month) continue;
      const card = cards.get(plan.ref);
      if (card && !card.includes(`首月 ${cnyText(first)}`)) {
        out['PLAN-3'].push(`${sellerPath(seller)}: ${plan.planName} first-month price ${cnyText(first)} is not labelled 首月 in the plan card`);
      }
    }

    const calc = pages.get(sellerCalcPath(seller));
    if (!calc) continue;
    const calcText = norm(calc);
    if (!calcText.includes('固定假设')) out['PLAN-5'].push(`${sellerCalcPath(seller)}: assumptions not stated`);
    if (!calcText.includes('只用月度价，不用首月价')) out['PLAN-5'].push(`${sellerCalcPath(seller)}: does not state that the first-month price is excluded`);
    if (!calcText.includes('输入与输出各占一半')) out['PLAN-5'].push(`${sellerCalcPath(seller)}: input/output assumption missing`);
    for (const plan of seller.plans) {
      const first = firstMonthCny(plan);
      const month = monthlyCny(plan);
      if (first != null && first !== month && calcText.includes(cnyText(first)) && !calcText.includes(`首月价 ${cnyText(first)}`)) {
        out['PLAN-5'].push(`${sellerCalcPath(seller)}: first-month price ${cnyText(first)} appears without its 首月 label`);
      }
    }
    if (RELAY.generatedAt && !calcText.includes(RELAY.generatedAt)) out['PLAN-5'].push(`${sellerCalcPath(seller)}: relay data date missing`);
  }

  /* index table carries the same per-million lines */
  if (index) {
    const indexText = norm(index);
    for (const plan of coding.consumer) {
      const pm = perMillionLine(plan);
      if (pm && !indexText.includes(pm)) out['PLAN-2'].push(`/plan/: per-million line "${pm}" for ${plan.planName} missing`);
      if (pm && pm.endsWith('（估算）') && indexText.includes(pm.replace('（估算）', '')) && !indexText.includes(pm)) {
        out['PLAN-3'].push(`/plan/: estimated per-million line rendered without 估算`);
      }
    }
  }
  return out;
};
