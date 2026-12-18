(() => {
  'use strict';
  const { plans, regions } = window.marketPrices;
  const byId = new Map(plans.map((p) => [p.id, p]));
  const form = document.querySelector('#compare, #ranking');
  const comparing = form.id === 'compare';
  const country = form.elements.country;
  const copy = form.querySelector('[data-copy]');
  const more = document.getElementById('more-ranks');
  const result = document.getElementById(comparing ? 'comparison' : 'ranking-result');
  const slots = [...form.querySelectorAll('.picker')].map((node) => ({
    product: node.querySelector('[name=product]'),
    item: node.querySelector('[name=item]'),
  }));
  const local = location.protocol === 'file:';
  const base = new URL('../', document.currentScript.src);
  const cycle = { monthly: '月付', annual: '年付', weekly: '周付' };
  const unit = (p) => (p.period === 'weekly' ? '周' : '月');
  const money = (n) =>
    '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const channel = (q) => ({ web_direct: '官网直购', app_store: 'App Store' })[q[2]] || q[2];
  const amount = (q) => q[3] + ' ' + q[4].toLocaleString('en-US', { maximumFractionDigits: 4 });
  const usPrice = (p) => p.quotes.find((q) => q[0] === 'US')?.[1];
  const diff = (usd, us) => {
    if (!us) return '—';
    const delta = (usd / us - 1) * 100;
    return Math.abs(delta) < 0.05 ? '持平' : `${delta < 0 ? '低' : '高'} ${Math.abs(delta).toFixed(1)}%`;
  };
  const node = (tag, text, cls) => {
    const el = document.createElement(tag);
    if (text != null) el.textContent = text;
    if (cls) el.className = cls;
    return el;
  };
  function link(path, text) {
    const a = node('a', text);
    a.href = new URL(path.slice(1) + (local ? 'index.html' : ''), base).href;
    return a;
  }
  const place = (code) => link('/country/' + code.toLowerCase() + '/', regions[code]);
  const planLink = (p) => link(p.path, p.title);
  const price = (p, q) => {
    const span = node('span', null, 'rate');
    span.append(node('b', money(q[1])), ` / ${unit(p)}`);
    return span;
  };
  function table(className, headers) {
    const grid = node('table', null, className);
    const head = grid.createTHead().insertRow();
    for (const label of headers) {
      const th = node('th');
      th.scope = 'col';
      th.append(label);
      head.append(th);
    }
    return grid;
  }
  function row(body, label, values) {
    const tr = body.insertRow();
    const th = node('th');
    th.scope = 'row';
    th.append(label);
    tr.append(th);
    for (const v of values) tr.insertCell().append(v ?? '—');
    return tr;
  }
  function compare(selected) {
    if (selected.length < 2) {
      result.append(node('p', '再选一个套餐即可对比。'));
      return;
    }
    const code = country.value;
    const choices = selected.map((p) => ({ p, q: code ? p.quotes.find((q) => q[0] === code) : p.quotes[0] }));
    const grid = table('side-by-side', ['对比项', ...selected.map(planLink)]);
    grid.style.setProperty('--columns', String(selected.length));
    const body = grid.createTBody();
    const line = (name, fn) =>
      row(
        body,
        name,
        choices.map(({ p, q }) => fn(p, q)),
      );
    line(code ? '当地美元价' : '全球最低价', (p, q) => (q ? price(p, q) : '暂无报价'));
    line('计费周期', (p) => (p.period === 'annual' ? '年付 · 折合月均' : cycle[p.period]));
    line('报价地区', (_, q) => (q ? place(q[0]) : null));
    line('购买渠道', (_, q) => (q ? channel(q) : null));
    line('当地标价', (p, q) => (q ? amount(q) + (p.period === 'annual' ? ' / 年' : '') : null));
    line('美区价格', (p) => (usPrice(p) ? money(usPrice(p)) + ' / ' + unit(p) : null));
    line('较美区', (p, q) => (q ? diff(q[1], usPrice(p)) : null));
    const sameUnit = new Set(selected.map(unit)).size === 1;
    const amounts = choices.map((x) => x.q?.[1]);
    let note;
    if (!sameUnit) note = '周价和月均价单位不同，不计算差价。';
    else if (amounts.includes(undefined)) note = '部分套餐在该地区暂无报价，不计算差价。';
    else {
      const delta = Math.max(...amounts) - Math.min(...amounts);
      note = delta < 0.005 ? '所选套餐价格相同。' : `最高与最低每${unit(selected[0])}相差 ${money(delta)}`;
    }
    const summary = node('div', null, 'result-heading');
    summary.append(node('h2', code ? `${regions[code]} · 价格对比` : '全球最低价对比'), node('span', note));
    result.append(summary, grid);
  }
  let expanded = false;
  function rank(p) {
    const { quotes } = p;
    const head = node('div', null, 'result-heading');
    const heading = node('h2');
    heading.append(planLink(p), ` · ${cycle[p.period]}`);
    const us = usPrice(p);
    head.append(
      heading,
      node('span', `${quotes.length} 个地区 · ${us ? `美国 ${money(us)} / ${unit(p)}` : '暂无美区报价'}`),
    );
    result.append(head);
    const grid = table('rank-list', [
      '排名',
      '国家和地区',
      p.period === 'weekly' ? '美元周价' : '美元月均价',
      '当地标价' + (p.period === 'annual' ? ' / 年' : ''),
      '渠道',
      '较美区',
    ]);
    const body = grid.createTBody();
    let rank = 0;
    for (const [i, q] of quotes.slice(0, expanded ? quotes.length : 10).entries()) {
      if (!i || quotes[i - 1][1] !== q[1]) rank = i + 1;
      const region = place(q[0]);
      region.prepend(String.fromCodePoint(...[...q[0]].map((c) => 127397 + c.charCodeAt(0))) + ' ');
      const tr = row(body, String(rank).padStart(2, '0'), [
        region,
        price(p, q),
        amount(q),
        channel(q),
        diff(q[1], us),
      ]);
      tr.cells[1].append(node('small', channel(q), 'narrow'));
      tr.cells[2].append(node('small', amount(q) + (p.period === 'annual' ? ' / 年' : ''), 'narrow'));
    }
    if (quotes.length) result.append(grid);
    else result.append(node('p', '暂无有效报价。'));
    more.hidden = quotes.length <= 10;
    more.textContent = expanded ? '收起至前 10 个地区' : `展开全部 ${quotes.length} 个地区 ↓`;
    more.setAttribute('aria-expanded', String(expanded));
  }
  function render() {
    const selected = slots.map((s) => byId.get(s.item.value)).filter(Boolean);
    for (const { product, item } of slots) {
      for (const opt of item.options)
        opt.disabled = opt.value !== item.value && selected.includes(byId.get(opt.value));
      for (const opt of product.options)
        opt.disabled =
          !!opt.value &&
          opt.value !== product.value &&
          !plans.some((p) => p.brand === opt.value && !selected.includes(p));
    }
    const params = new URLSearchParams();
    if (comparing) {
      params.set('kind', 'global');
      params.set('plans', selected.map((p) => p.id).join(','));
      if (country.value) params.set('region', country.value);
    } else params.set('plan', selected[0].id);
    if (!local) history.replaceState(null, '', '?' + params);
    copy.dataset.url = `https://aiplanmap.github.io/${comparing ? 'compare' : 'cheapest'}/?${params}`;
    copy.disabled = comparing && selected.length < 2;
    result.replaceChildren();
    if (comparing) compare(selected);
    else rank(selected[0]);
  }
  function fill(slot, preferred) {
    const used = slots.filter((s) => s !== slot).map((s) => s.item.value);
    const group = plans.filter((p) => p.brand === slot.product.value);
    slot.item.replaceChildren(...group.map((p) => new Option(`${p.name} · ${cycle[p.period]}`, p.id)));
    slot.item.disabled = !group.length;
    const choice = group.find((p) => p.id === preferred) || group.find((p) => !used.includes(p.id));
    if (choice) slot.item.value = choice.id;
    else {
      slot.item.prepend(new Option(group.length ? '该产品套餐已选完' : '未添加', ''));
      slot.item.value = '';
    }
  }
  function init(params) {
    const ids = (params.get(comparing ? 'plans' : 'plan') || '').split(',');
    const requested = [...new Set(ids.map((id) => byId.get(id)).filter(Boolean))];
    const defaults = ['chatgpt-plus-monthly', 'claude-pro-monthly', 'gemini-ai-pro']
      .map((id) => byId.get(id))
      .filter(Boolean);
    const choices = [...new Set([...requested, ...defaults, ...plans])];
    if (requested.length === 1 && unit(requested[0]) === '周') {
      const other = plans.find((p) => unit(p) === '周' && p !== requested[0]);
      if (other) choices[1] = other;
    }
    if (country) country.value = Object.hasOwn(regions, params.get('region')) ? params.get('region') : '';
    slots.forEach((s) => s.item.replaceChildren());
    slots.forEach((s, i) => {
      const p = i === 2 ? requested[i] : choices[i];
      s.product.value = p?.brand || '';
      fill(s, p?.id);
    });
    expanded = false;
    render();
  }
  form.onsubmit = (event) => event.preventDefault();
  form.onchange = (event) => {
    const slot = slots.find((s) => s.product === event.target);
    if (slot) fill(slot);
    expanded = false;
    render();
  };
  form.onreset = (event) => {
    event.preventDefault();
    init(new URLSearchParams());
  };
  if (more)
    more.onclick = () => {
      expanded = !expanded;
      render();
    };
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(copy.dataset.url);
      const toast = document.getElementById('message');
      toast.textContent = '链接已复制';
      toast.hidden = false;
      setTimeout(() => (toast.hidden = true), 2200);
    } catch {
      window.prompt('复制链接', copy.dataset.url);
    }
  };
  init(new URLSearchParams(location.search));
})();
