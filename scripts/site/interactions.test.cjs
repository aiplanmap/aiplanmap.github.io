// Optional DOM smoke test (jsdom 26, no network access or browser required).
const { JSDOM } = require('jsdom');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const read = (file) => fs.readFileSync(path.join(__dirname, '../..', file), 'utf8');
const catalog = read('assets/catalog.js'),
  app = read('assets/site.js');
function load(route, local = false) {
  const url = new URL(route, local ? 'file:///tmp/planmap/' : 'https://aiplanmap.github.io/');
  const file = new URL(route, 'https://aiplanmap.github.io/').pathname + 'index.html';
  const { window } = new JSDOM(read(file), { url: url.href, runScripts: 'outside-only' });
  const d = window.document,
    $ = (s) => d.querySelector(s);
  Object.defineProperty(d, 'currentScript', { value: $('script[src$="site.js"]') });
  window.eval(catalog);
  window.eval(app);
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
  change('#term', 'Gemini Pro', 'input');
  assert.match($('#matches a').href, /gemini\/ai-pro\/index.html/);
  change('#term', '菲律宾', 'input');
  assert.match($('#matches a').href, /country\/ph\/index.html/);
  change('#term', '华为云', 'input');
  assert.match($('#matches a').href, /plan\/huawei\/token-plan-/);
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
  assert.match($('tr[data-price]:not([hidden])').textContent, /114.75/);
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
  assert.match(compare.$('#comparison').textContent, /104.15/);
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
console.log('DOM checks passed: local links, search, filters, prices, comparisons and cost calculator.');
