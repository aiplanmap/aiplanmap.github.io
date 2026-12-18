// Optional DOM smoke test (jsdom 26, no network access or browser required).
const { JSDOM } = require('jsdom');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const read = (file) => fs.readFileSync(path.join(__dirname, '../..', file), 'utf8');
const catalog = read('assets/catalog.js');
const marketData = read('assets/market-prices.js');
const { plans: usdPlans, regions } = JSON.parse(marketData.slice('window.marketPrices='.length, -2));
const { plans } = JSON.parse(catalog.slice('window.planMap='.length, -2));
const plusPH = plans.find((p) => p.id === 'chatgpt-plus-monthly').quotes.filter((q) => q.code === 'PH');
function load(route, local = false) {
  const url = new URL(route, local ? 'file:///tmp/planmap/' : 'https://aiplanmap.github.io/');
  const file = new URL(route, 'https://aiplanmap.github.io/').pathname + 'index.html';
  const { window } = new JSDOM(read(file), { url: url.href, runScripts: 'outside-only' });
  const d = window.document,
    $ = (s) => d.querySelector(s);
  for (const script of d.querySelectorAll('script[defer][src]')) {
    Object.defineProperty(d, 'currentScript', { value: script, configurable: true });
    window.eval(read('assets/' + path.basename(script.src)));
  }
  const change = (sel, value, event = 'change') => {
    const field = $(sel);
    field.value = value;
    field.dispatchEvent(new window.Event(event, { bubbles: true }));
  };
  const visible = () => d.querySelectorAll('tbody tr:not([hidden])').length;
  return { $, change, visible, window };
}
{
  const { $, change } = load('./', true);
  change('#query', 'ChatGPT Plus', 'input');
  assert.match($('article:not([hidden]) a').href, /planmap\/usd\/chatgpt\/go-monthly\/index.html/);
  assert.equal($('article:not([hidden]) h2').textContent, 'ChatGPT');
  change('#query', 'Cursor', 'input');
  assert.equal($('article:not([hidden]) h2').textContent, 'Cursor');
  change('#country', '菲律宾', 'input');
  assert.match($('[data-search]:not([hidden]) a').href, /country\/ph\/index.html/);
  assert.equal($('#no-country').hidden, true);
  change('#country', 'xyzxyz', 'input');
  assert.equal($('#no-country').hidden, false);
  assert.match($('nav a').href, /planmap\/index.html/);
}
{
  const { $, change, visible } = load('/chatgpt/plus/');
  change('[data-filter=area]', 'PH');
  assert.equal(visible(), 2);
  change('[data-filter=channel]', '官网');
  assert.equal(visible(), 1);
  const official = plusPH.find((q) => q.channel === '官网');
  const row = $('tr[data-price]:not([hidden])');
  assert.equal(Number(row.dataset.price), official.price);
  assert.equal(row.querySelector('.num b').textContent, `¥${official.price.toFixed(2)}`);
}
{
  const { $, change, window } = load('/regions/');
  const places = () => window.document.querySelectorAll('[data-place]:not([hidden])');
  assert.equal(places().length, Object.keys(regions).length);
  for (const term of ['日本', 'Japan', 'JP']) {
    change('[data-region-search]', term, 'input');
    assert.equal(places().length, 1);
    assert.equal(places()[0].pathname, '/country/jp/');
  }
  $('[data-zone-filter="欧洲"]').click();
  assert(!$('#place-empty').hidden);
  change('[data-region-search]', '', 'input');
  assert(places().length > 0 && $('#JP').hidden && !$('#GB').hidden);
  $('[data-zone-filter=""]').click();
  assert(!$('#JP').hidden);
}
{
  const { $, change, visible } = load('/country/ph/');
  change('#local-query', 'ChatGPT Plus', 'input');
  assert.equal(visible(), 1);
  assert.match($('.local-product:not([hidden]) tr[data-period]:not([hidden])').textContent, /PHP/);
  change('#local-period', 'annual');
  assert.equal(visible(), 0);
  change('#local-query', '', 'input');
  assert(visible() > 0);
}
{
  const { $ } = load('/subscriptions/');
  $('[data-pick="chatgpt-plus-monthly"]').click();
  $('[data-pick="gemini-ai-pro"]').click();
  const target = $('#selection a').href;
  assert.match(target, /compare\/\?plans=chatgpt-plus-monthly,gemini-ai-pro/);
  const compare = load(target);
  compare.change('[name=country]', 'PH');
  const q = usdPlans.find((p) => p.id === 'chatgpt-plus-monthly').quotes.find((q) => q[0] === 'PH');
  assert.equal(compare.$('#comparison b').textContent, '$' + q[1].toFixed(2));
  assert.match(compare.$('#comparison').textContent, /Google AI Pro/);
  assert.match(compare.window.location.search, /region=PH/);
  assert.doesNotMatch(compare.$('#comparison').textContent, /¥/);
  compare.change('.picker:nth-child(3) [name=product]', 'kling-ai');
  compare.change('.picker:nth-child(3) [name=item]', 'kling-ai-standard-weekly');
  assert.match(compare.$('#comparison').textContent, /不计算差价/);
  const copy = load(compare.$('[data-copy]').dataset.url);
  assert.equal(copy.$('#comparison').textContent, compare.$('#comparison').textContent);
  compare.$('[type=reset]').click();
  assert.equal(compare.$('[name=country]').value, '');
  assert.equal(compare.$('.picker:nth-child(3) [name=product]').value, '');
}
{
  const { $, change } = load('/compare/?kind=global');
  assert.match($('#comparison').textContent, /ChatGPT Plus/);
  assert.match($('#comparison').textContent, /Claude Pro/);
  change('.picker:nth-child(2) [name=product]', 'chatgpt');
  assert($('.picker:nth-child(2) [value="chatgpt-plus-monthly"]').disabled);
  const sparse = usdPlans.find((p) => p.quotes.length > 0 && !p.quotes.some((q) => q[0] === 'US'));
  if (sparse) {
    const cmp = load(`/compare/?plans=${sparse.id},chatgpt-plus-monthly&region=US`);
    assert.match(cmp.$('#comparison').textContent, /暂无报价/);
    assert.match(cmp.$('#comparison').textContent, /不计算差价/);
  }
}
{
  const { $, change, visible, window } = load('cheapest/', true);
  assert.equal(visible(), 10);
  const plan = usdPlans.find((p) => p.id === 'chatgpt-plus-monthly');
  assert.match($('.rank-list a').href, /country\/[a-z]{2}\/index.html/);
  assert.equal($('.rank-list b').textContent, '$' + plan.quotes[0][1].toFixed(2));
  $('#more-ranks').click();
  assert.equal(visible(), plan.quotes.length);
  assert.equal(
    new Set([...window.document.querySelectorAll('.rank-list a')].map((a) => a.href)).size,
    visible(),
  );
  change('[name=product]', 'suno');
  change('[name=item]', 'suno-pro-annual');
  assert.match($('.rank-list').textContent, /美元月均价/);
  assert.equal(visible(), 10);
  const weekly = load('/cheapest/?plan=kling-ai-standard-weekly');
  assert.match(weekly.$('.rank-list').textContent, /美元周价/);
  assert.match(weekly.$('[data-copy]').dataset.url, /plan=kling-ai-standard-weekly/);
}
for (const brand of ['chatgpt', 'claude']) {
  for (const prefix of ['', '/en']) {
    const { $, change } = load(`${prefix}/${brand}/`);
    const sheet = $('.sortable-prices');
    const headers = sheet.querySelectorAll('thead th');
    function checkOrder(column, direction) {
      assert.equal(sheet.querySelectorAll('[aria-sort]').length, 1);
      assert.equal(headers[column].getAttribute('aria-sort'), direction);
      const prices = Array.from(sheet.querySelectorAll('tbody tr'), (row) => {
        const amount = row.cells[column].querySelector('a');
        return amount ? Number(amount.textContent.slice(1).replaceAll(',', '')) : null;
      });
      const sorted = prices.filter((v) => v !== null).sort((a, b) => a - b);
      if (direction === 'descending') sorted.reverse();
      assert.deepEqual(prices, sorted.concat(Array(prices.length - sorted.length).fill(null)));
    }
    checkOrder(1, 'ascending');
    headers[1].querySelector('button').click();
    checkOrder(1, 'descending');
    for (let i = 2; i < headers.length; i++) {
      headers[i].querySelector('button').click();
      checkOrder(i, 'ascending');
      headers[i].querySelector('button').click();
      checkOrder(i, 'descending');
    }
    change('[data-market]', 'PH');
    headers[1].querySelector('button').click();
    assert.equal(sheet.querySelectorAll('[data-code]:not([hidden])').length, 1);
    assert.equal(sheet.querySelector('[data-code]:not([hidden])').dataset.code, 'PH');
    change('[data-market]', '');
    checkOrder(1, 'ascending');
    assert.equal($('.language').pathname, `${prefix ? '' : '/en'}/${brand}/`);
    change('[name=from]', '20');
    change('[name=to]', '100');
    change('[name=months]', '6', 'input');
    assert.match($('output').textContent, /\$480\.00/);
    change('[name=months]', '0', 'input');
    assert.match($('output').textContent, /120/);
  }
}
{
  const { $, change } = load('/en/chatgpt/plus/');
  change('[data-market]', 'US');
  change('[data-store]', 'App Store');
  assert.match($('tr[data-code]:not([hidden])').textContent, /\$19\.99/);
  change('[data-store]', 'Web');
  assert.match($('tr[data-code]:not([hidden])').textContent, /\$20\.00/);
}
console.log(
  'DOM checks passed: local links, search, filters, prices, USD comparisons, regional lookup and rankings.',
);
