import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { origin } from './layout.mjs';

// Compare with what visitors see, not just the older snapshot in git.
function dates(text) {
  const prefix = 'window.planMap=';
  assert(text.startsWith(prefix) && text.trimEnd().endsWith(';'), 'Invalid catalog');
  const { plans, codingDate, relayDate } = JSON.parse(text.trimEnd().slice(prefix.length, -1));
  const result = { coding: codingDate, relay: relayDate };
  for (const brand of ['chatgpt', 'gemini', 'claude']) {
    const quotes = plans.filter(p => !p.seller && p.brand === brand).flatMap(p => p.quotes);
    for (const key of ['date', 'fx']) result[`${brand}.${key}`] = quotes.map(q => q[key]).sort().at(-1);
  }
  return result;
}

const response = await fetch(`${origin}/assets/catalog.js?check=${Date.now()}`, { signal: AbortSignal.timeout(20000) });
assert(response.ok, `Live catalog HTTP ${response.status}`);
const live = dates(await response.text());
const next = dates(await readFile(new URL('../../assets/catalog.js', import.meta.url), 'utf8'));
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
for (const [key, date] of Object.entries(next)) {
  for (const value of [date, live[key]]) assert(/^\d{4}-\d\d-\d\d$/.test(value) && Number.isFinite(Date.parse(value)), `Invalid ${key} date`);
  assert(date >= live[key] && date <= today, `${key}: refusing ${date}, live ${live[key]}, today ${today}`);
  // Verification times use UTC; FX rates can pause over a weekend.
  const allowedDays = key.endsWith('.fx') ? 4 : key.endsWith('.date') ? 2 : 1;
  if (Date.parse(today) - Date.parse(date) > allowedDays * 86400000) console.warn(`::warning::${key} is stale: ${date}`);
}
console.log('Verified catalog dates', next);
