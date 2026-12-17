import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { guides } from './guides.mjs';
import { pages } from './layout.mjs';

function catalog() {
  const text = readFileSync(new URL('../../assets/catalog.js', import.meta.url), 'utf8');
  return JSON.parse(text.slice('window.planMap='.length, -2)).plans.filter((p) => !p.seller);
}

test('mixed FX days: keep USD stickers, reuse only matching rates, and keep unpriced rows out of comparisons', (t) => {
  t.after(() => pages.clear());
  const offers = catalog();
  const go = offers.find((p) => p.id === 'chatgpt-go-monthly');
  const plus = offers.find((p) => p.id === 'chatgpt-plus-monthly');
  const web = go.quotes.find((q) => q.code === 'US' && q.channel === '官网');
  const fx = '2025-01-01';
  // Only a different plan has a USD sticker on this FX day, and only on the web.
  plus.quotes.push({ ...web, fx, code: 'XZ', en: 'Reference', local: 'USD 20', price: 140 });
  const quote = { ...web, fx, code: 'XY', en: 'Test market', local: 'EUR 4', price: 35 };
  go.quotes.push(quote, { ...quote, channel: 'App Store', local: 'EUR 1', price: 1 });
  // No same-day rate for either channel. Include a real focus market to exercise savings and examples.
  for (const q of plus.quotes.filter((q) => q.code === 'PH')) {
    Object.assign(q, { fx: '2025-01-02', local: 'PHP 11', price: 1 });
  }
  guides({ offers, globalDate: '2026-12-17' });
  const html = (path) => pages.get(path).html;
  const row = (path, code, store) => html(path).split(`<tr data-code="${code}" data-store="${store}">`)[1].split('</tr>')[0];
  assert.match(row('/en/chatgpt/plus/', 'XZ', 'Web'), /\$20\.00/);
  assert.match(row('/en/chatgpt/go/', 'XY', 'Web'), /\$5\.00/);
  assert.match(row('/en/chatgpt/go/', 'XY', 'App Store'), /EUR 1.*USD unavailable/);
  assert.match(row('/en/chatgpt/plus/', 'PH', 'Web'), /PHP 11.*USD unavailable/);
  assert.match(html('/en/regions/'), /<td><a [^>]+>USD unavailable<\/a><small>[^<]+PHP 11/);
  assert.doesNotMatch(html('/en/chatgpt/cheapest/'), /USD unavailable|Philippines<small>\$0\.00/);
  assert.doesNotMatch(html('/en/chatgpt/'), /Web vs App Store: ChatGPT Plus/);
  assert.match(html('/en/country/ph/chatgpt/'), /PHP 11<\/td><td>USD unavailable/);
  assert.match(html('/chatgpt/'), /PHP 11/);
});

test('invalid USD stickers still fail the build', () => {
  const offers = catalog();
  const go = offers.find((p) => p.id === 'chatgpt-go-monthly');
  go.quotes.find((q) => q.code === 'US' && q.channel === '官网').local = 'USD 0';
  assert.throws(() => guides({ offers, globalDate: '2026-12-17' }), /Invalid USD price/);
});
