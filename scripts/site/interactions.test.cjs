// Optional DOM smoke test (jsdom 26, no network access or browser required).
const { JSDOM } = require('jsdom');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const read = (file) => fs.readFileSync(path.join(__dirname, '../..', file), 'utf8');
const catalog = read('assets/catalog.js'),
  app = read('assets/site.js');
const { plans } = JSON.parse(catalog.slice('window.planMap='.length, -2));
const plusPH = plans.find((p) => p.id === 'chatgpt-plus-monthly').quotes.filter((q) => q.code === 'PH');
function load(route, local = false) {
  const url = new URL(route, local ? 'file:///tmp/planmap/' : 'https://aiplanmap.github.io/');
  const file = new URL(route, 'https://aiplanmap.github.io/').pathname + 'index.html';
  const { window } = new JSDOM(read(file), { url: url.href, runScripts: 'outside-only' });
  const d = window.document,
    $ = (s) => d.querySelector(s);
  Object.defineProperty(d, 'currentScript', { value: $('script[src$="site.js"]') });
  window.eval(catalog);
  window.eval(app);
  if ($('script[src$="atlas.js"]')) window.eval(read('assets/atlas.js'));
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
  const { $, visible, change } = load('/plan/');
  assert.equal(visible(), 71);
  change('[data-filter=seller]', '华为云');
  assert.equal(visible(), 4);
  change('[data-filter=budget]', '50');
  assert.equal(visible(), 0);
  assert(!$('.empty').hidden);
  $('[data-reset]').click();
  assert.equal(visible(), 71);
  change('[data-filter=model]', 'GLM-5.1');
  assert(visible() > 0 && visible() < 71);
  change('[data-sort]', 'asc');
  assert(Number($('tbody tr').dataset.price) === 0);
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
  const { $, change, visible } = load('/regions/');
  change('[data-region-search]', 'JP', 'input');
  assert.equal(visible(), 1);
  change('[data-filter=regionplan]', '2');
  assert.equal($('#JP').querySelectorAll('td:not([hidden])').length, 1);
}
{
  const { $ } = load('/subscriptions/');
  $('[data-pick="chatgpt-plus-monthly"]').click();
  $('[data-pick="gemini-ai-pro"]').click();
  const target = $('#selection a').href;
  assert.match(target, /compare\/\?plans=chatgpt-plus-monthly,gemini-ai-pro/);
  const compare = load(target);
  compare.change('[name=country]', 'PH');
  const lowest = Math.min(...plusPH.map((q) => q.price));
  assert(compare.$('#comparison').textContent.includes(`¥${lowest.toFixed(2)}`));
  assert.match(compare.window.location.search, /region=PH/);
  compare.change('[name=kind]', 'coding');
  assert(compare.$('[name=country]').parentElement.hidden);
  assert.equal(compare.$('#comparison table'), null);
}
{
  const { $ } = load('/compare/?plans=baidu-qianfan-token-plan-mini,huawei-token-plan-lite');
  for (const text of ['4.90', '9.90', '估算', '华为云']) assert($('#comparison').textContent.includes(text));
  assert.equal($('[name=kind]').value, 'coding');
}
{
  const { $, change } = load('/calculator/?plan=huawei-token-plan-lite');
  assert.match($('output').textContent, /5.9000/);
  change('[name=custom]', '2', 'input');
  assert.match($('output').textContent, /20.00/);
  change('[name=usage]', '100', 'input');
  assert.match($('output').textContent, /超过/);
  change('[name=usage]', '0', 'input');
  assert.match($('output').textContent, /大于零/);
  change('[name=plan]', 'volcengine-ark-token-plan-small', 'input');
  change('[name=usage]', '1', 'input');
  assert.match($('output').textContent, /API 月支出/);
  assert($('[name=custom]').disabled);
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
console.log('DOM checks passed: local links, search, filters, prices, comparisons and cost calculator.');
