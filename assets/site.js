(() => {
  'use strict';
  const { plans, regions, featured } = window.planMap;
  const ids = new Map(plans.map((p) => [p.id, p]));
  const $ = (selector, root = document) => root.querySelector(selector);
  const all = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const local = location.protocol === 'file:';
  const base = new URL('../', document.currentScript.src);
  const url = (path) =>
    new URL(path.slice(1).replace(/\/(?=[?#]|$)/, local ? '/index.html' : '/'), base).href;
  if (local)
    for (const a of all('a[href]')) {
      if (a.protocol === 'file:' && a.pathname.endsWith('/')) {
        const target = new URL(a.href);
        target.pathname += 'index.html';
        a.href = target.href;
      }
    }
  function el(tag, text, cls) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  }
  function anchor(path, title) {
    const a = el('a', title);
    a.href = url(path);
    return a;
  }
  function money(n) {
    return Number.isFinite(n) ? `¥${n.toFixed(2)}` : '未公开';
  }
  function notify(message) {
    const toast = $('#message');
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(notify.timer);
    notify.timer = setTimeout(() => (toast.hidden = true), 3500);
  }
  function comparePrice(x, y, descending) {
    if (!x || !y) return Number(!x) - Number(!y);
    return descending ? y - x : x - y;
  }
  for (const block of all('[data-filterable]')) {
    const tbody = $('tbody', block),
      rows = all('tr', tbody),
      sort = $('[data-sort]', block);
    const filters = all('[data-filter]', block);
    function apply() {
      let count = 0;
      for (const row of rows) {
        row.hidden = !filters.every((f) => {
          const k = f.dataset.filter;
          if (!f.value) return true;
          if (k === 'budget') return row.dataset.price !== '' && Number(row.dataset.price) <= Number(f.value);
          if (k === 'model') return JSON.parse(row.dataset.model).includes(f.value);
          return row.dataset[k] === f.value;
        });
        if (!row.hidden) count++;
      }
      const sorted = rows.slice();
      if (sort.value)
        sorted.sort((a, b) => comparePrice(a.dataset.price, b.dataset.price, sort.value === 'desc'));
      tbody.append(...sorted);
      $('.empty', block).hidden = count !== 0;
      $('[role="status"]', block).textContent = `${count} 条`;
    }
    block.addEventListener('change', apply);
    $('[data-reset]', block).onclick = () => {
      for (const f of [...filters, sort]) f.value = '';
      apply();
    };
    apply();
  }
  const english = document.documentElement.lang === 'en';
  for (const block of all('[data-markets]')) {
    const market = $('[data-market]', block),
      store = $('[data-store]', block);
    if (!market) continue;
    const rows = all('tbody tr[data-code]', block);
    const filter = () => {
      let count = 0;
      for (const row of rows) {
        row.hidden = !!(
          (market.value && row.dataset.code !== market.value) ||
          (store?.value && row.dataset.store !== store.value)
        );
        if (!row.hidden) count++;
      }
      $('[role="status"]', block).textContent = english ? `${count} results` : `${count} 条`;
    };
    block.addEventListener('change', filter);
    filter();
  }
  for (const sheet of all('.sortable-prices')) {
    const tbody = $('tbody', sheet),
      rows = all('tr', tbody),
      headers = all('thead th', sheet).slice(1);
    let active = headers[0];
    active.setAttribute('aria-sort', 'ascending');
    for (const th of headers) {
      const button = el('button', th.textContent);
      button.type = 'button';
      button.title = english ? 'Sort by price' : '按价格排序';
      th.replaceChildren(button);
      button.onclick = () => {
        const desc = th.getAttribute('aria-sort') === 'ascending';
        active.removeAttribute('aria-sort');
        active = th;
        th.setAttribute('aria-sort', desc ? 'descending' : 'ascending');
        const price = (row) => row.cells[th.cellIndex].dataset.price;
        const sorted = rows.slice().sort((a, b) => comparePrice(price(a), price(b), desc));
        tbody.append(...sorted);
        sheet.scrollTop = 0;
      };
    }
  }
  for (const form of all('[data-upgrade]')) {
    const from = $('[name=from]', form),
      to = $('[name=to]', form),
      months = $('[name=months]', form);
    to.selectedIndex = 1;
    function estimate() {
      const delta = Number(to.value) - Number(from.value);
      const cost = '$' + Math.abs(delta * months.valueAsNumber).toFixed(2);
      $('output', form).textContent = !months.validity.valid
        ? english
          ? 'Enter 1 to 120 whole months.'
          : '请输入 1 至 120 的整数月数。'
        : english
          ? `${delta < 0 ? 'Savings' : 'Extra cost'} over ${months.value} months: ${cost}`
          : `${months.value} 个月共${delta < 0 ? '节省' : '多付'} ${cost}`;
    }
    form.onsubmit = (event) => event.preventDefault();
    form.oninput = form.onchange = estimate;
    estimate();
  }
  const regionSearch = $('[data-region-search]');
  const normalize = (s) => s.toLowerCase().replace(/[.\s_-]/g, '');
  if (regionSearch) {
    const rows = all('tr[id]');
    function filter() {
      const q = normalize(regionSearch.value);
      for (const row of rows) row.hidden = !normalize(regions[row.id].join(' ') + row.id).includes(q);
      $('[role="status"]', regionSearch.parentElement.parentElement).textContent =
        `${rows.filter((row) => !row.hidden).length} 个地区`;
    }
    const regionPlan = $('[data-filter="regionplan"]');
    regionPlan.onchange = () => {
      const column = Number(regionPlan.value);
      for (const row of all('.matrix tr')) {
        Array.from(row.cells).forEach((cell, i) => (cell.hidden = !!column && i !== 0 && i !== column));
      }
    };
    regionSearch.oninput = filter;
    addEventListener('hashchange', () => {
      regionSearch.value = '';
      filter();
    });
    filter();
  }
  const search = $('#search');
  if (search) {
    const term = $('#term'),
      matches = $('#matches');
    function show() {
      const words = term.value.trim().toLowerCase().split(/\s+/).map(normalize).filter(Boolean);
      matches.replaceChildren();
      matches.hidden = !words.length;
      if (!words.length) return;
      const match = (text) => words.every((w) => normalize(text).includes(w));
      for (const [code, [name, en]] of Object.entries(regions)) {
        if (match(code + ' ' + name + ' ' + en))
          matches.append(
            anchor(
              featured.includes(code) ? `/country/${code.toLowerCase()}/` : `/regions/#${code}`,
              `${name} · 地区查价`,
            ),
          );
      }
      for (const [path, label, aliases] of [
        ['/chatgpt/', 'ChatGPT 套餐价格与权益', 'chatgpt plans subscription pricing 订阅 会员'],
        ['/chatgpt/pro/', 'ChatGPT Pro 三档对比', 'chatgpt pro plans pricing 订阅 套餐'],
        ['/claude/', 'Claude 套餐价格与权益', 'claude plans subscription pricing 订阅 会员'],
        ['/claude/code/', 'Claude Code 订阅与限额', 'claude code plans pricing 套餐'],
        ['/claude/max-20x/', 'Claude Max 20x 更名 Ultra', 'claude max 20x plan'],
      ])
        if (match(label + ' ' + aliases)) matches.append(anchor(path, label));
      for (const p of plans) {
        const alias = p.brand === 'gemini' ? p.name.replace('Google AI', 'Gemini') : '';
        if (match([p.brand, p.title, p.type, alias, ...(p.models || [])].join(' ')))
          matches.append(anchor(p.path, p.title + ' · ' + (p.type || '全球订阅')));
      }
      if (!matches.childElementCount) matches.textContent = '没有匹配结果，请尝试套餐、地区或模型名称。';
    }
    search.onsubmit = (event) => {
      event.preventDefault();
      show();
    };
    term.oninput = show;
    term.onkeydown = (event) => {
      if (event.key === 'Escape') matches.hidden = true;
    };
  }
  const params = new URLSearchParams(location.search);
  const chooser = $('#compare');
  if (chooser) {
    const kind = chooser.elements.kind,
      country = chooser.elements.country;
    const slots = all('[name="item"]', chooser),
      result = $('#comparison');
    const copy = $('[data-copy]', chooser);
    function populate(selected) {
      const domestic = kind.value === 'coding';
      country.parentElement.hidden = domestic;
      const choices = plans.filter((p) => !!p.seller === domestic);
      slots.forEach((slot, i) => {
        slot.replaceChildren(new Option(`选择套餐 ${i + 1}`, ''));
        choices.forEach((p) => slot.add(new Option(p.title + (domestic ? ' · ' + p.type : ''), p.id)));
        if (choices.some((p) => p.id === selected[i])) slot.value = selected[i];
      });
      paint();
    }
    function paint() {
      const selected = slots.map((s) => ids.get(s.value)).filter(Boolean),
        domestic = kind.value === 'coding';
      const code = domestic ? '' : country.value;
      const query = new URLSearchParams();
      query.set('kind', kind.value);
      if (selected.length) query.set('plans', selected.map((p) => p.id).join(','));
      if (code) query.set('region', code);
      if (!local) history.replaceState(null, '', '?' + query);
      copy.dataset.url =
        (local ? 'https://aiplanmap.github.io/compare/' : location.origin + location.pathname) + '?' + query;
      copy.disabled = selected.length < 2;
      for (const s of slots)
        for (const opt of s.options)
          opt.disabled = opt.value !== s.value && selected.includes(ids.get(opt.value));
      result.replaceChildren();
      if (selected.length < 2) {
        result.textContent = '请至少选择两个套餐。';
        return;
      }
      const quote = (p) => p.quotes.find((q) => !code || q.code === code);
      const fields = domestic
        ? [
            ['类型', (p) => p.type + (p.extra ? ' · 加量包' : '')],
            ['月费', (p) => money(p.fee)],
            ['首月价', (p) => (p.intro == null ? '未单列' : money(p.intro))],
            ['供应状态', (p) => p.status],
            ['额度', (p) => p.quotas.join('\n') || '未公开'],
            ['模型', (p) => p.models.join('、') || '未公开'],
            ['上次核验', (p) => p.date],
          ]
        : [
            [code ? '当地月费' : '最低月费', (p) => (quote(p) ? money(quote(p).price) : '无报价')],
            ['地区', (p) => quote(p)?.region],
            ['渠道', (p) => quote(p)?.channel],
            ['当地标价', (p) => quote(p)?.local],
            ['税费', (p) => quote(p)?.tax],
            ['美国月费', (p) => money(p.quotes.find((q) => q.code === 'US').price)],
            ['核验日期', (p) => quote(p)?.date],
          ];
      const sheet = el('div', null, 'sheet matrix'),
        table = el('table'),
        head = table.createTHead().insertRow();
      head.append(el('th', '对比项'));
      for (const p of selected) {
        const th = el('th');
        th.append(anchor(p.path, p.title));
        head.append(th);
      }
      const body = table.createTBody();
      for (const [name, fn] of fields) {
        const tr = body.insertRow();
        tr.append(el('th', name));
        for (const p of selected) tr.append(el('td', fn(p) ?? '—'));
      }
      sheet.append(table);
      result.append(
        sheet,
        el(
          'p',
          domestic
            ? '额度单位和统计窗口不同，请勿直接相加。'
            : code
              ? '各档取所选地区较低报价。'
              : '最低价可能来自不同地区，选择地区可以统一比较。',
        ),
      );
    }
    chooser.onchange = (event) => (event.target === kind ? populate([]) : paint());
    chooser.onreset = (event) => {
      event.preventDefault();
      country.value = '';
      populate([]);
    };
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(copy.dataset.url);
        notify('已复制对比链接');
      } catch {
        window.prompt('复制对比链接', copy.dataset.url);
      }
    };
    const initial = [...new Set((params.get('plans') || '').split(',').filter((id) => ids.has(id)))].slice(
      0,
      3,
    );
    if (params.get('kind') === 'coding' || ids.get(initial[0])?.seller) kind.value = 'coding';
    if (Object.hasOwn(regions, params.get('region'))) country.value = params.get('region');
    populate(initial);
  }
  const buttons = all('[data-pick]');
  if (buttons.length) {
    const tray = $('.tray'),
      selection = $('#selection');
    const storageKey = 'planmap:selection';
    let list = [];
    function restore() {
      try {
        const stored = JSON.parse(sessionStorage.getItem(storageKey));
        if (Array.isArray(stored)) list = stored.filter((id) => ids.has(id)).slice(0, 3);
      } catch {}
      update();
    }
    function update() {
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(list));
      } catch {}
      tray.hidden = !list.length;
      document.body.classList.toggle('selected', !!list.length);
      selection.replaceChildren();
      for (const id of list) {
        const remove = el('button', ids.get(id).title + ' ×');
        remove.onclick = () => toggle(id);
        selection.append(remove);
      }
      if (list.length > 1) selection.append(anchor('/compare/?plans=' + list.join(','), '开始对比 →'));
      else selection.append(el('span', '再选一项'));
      for (const button of buttons) {
        const yes = list.includes(button.dataset.pick);
        button.setAttribute('aria-pressed', String(yes));
        button.textContent = yes ? '已选' : '＋ 对比';
      }
    }
    function toggle(id) {
      if (list.includes(id)) list = list.filter((x) => x !== id);
      else if (list.length && !!ids.get(id).seller !== !!ids.get(list[0]).seller) {
        if (!confirm('订阅与编程套餐计价方式不同。清空已选项并切换类别？')) return;
        list = [id];
      } else if (list.length >= 3) {
        notify('最多同时对比三项，请先移除一项');
        return;
      } else list.push(id);
      update();
    }
    for (const b of buttons) b.onclick = () => toggle(b.dataset.pick);
    restore();
    addEventListener('pageshow', (event) => {
      if (event.persisted) restore();
    });
  }
  const calc = $('[data-calculator]');
  if (calc) {
    const { plan, usage, rate, custom } = calc.elements;
    const output = $('output', calc);
    if (Array.from(plan.options).some((o) => o.value === params.get('plan'))) plan.value = params.get('plan');
    function rates() {
      rate.replaceChildren();
      for (const r of ids.get(plan.value).rates)
        rate.add(new Option(`${r.name} · ${r.n} 条报价`, String(r.median)));
      rate.add(new Option('手动填写单价', ''));
      custom.value = '';
    }
    function calculate() {
      const p = ids.get(plan.value),
        m = usage.valueAsNumber;
      custom.disabled = rate.value !== '';
      if (!usage.validity.valid || !custom.validity.valid) {
        output.textContent = '请检查月用量和单价，月用量必须大于零。';
        return;
      }
      const unit = rate.value ? Number(rate.value) : custom.valueAsNumber;
      const api = Number.isFinite(unit)
        ? `API 月支出 ${money(m * unit)}（每百万 ¥${unit.toFixed(4)}）`
        : '无选定报价，可手动输入 API 单价。';
      const feasibility = !p.limit
        ? '未公布固定月度 Token 额度，用量能否满足需核实。'
        : `${p.estimated ? '估算' : ''}月额度 ${p.limit}M。`;
      const cost =
        p.limit && m > p.limit
          ? '用量超过所列月额度，不计算单套餐单价。'
          : `按此用量摊算，每百万 Token ¥${(p.fee / m).toFixed(4)}。`;
      output.textContent = `${p.title} · 核验时${p.status}（${p.date}）\n月费 ${money(p.fee)}。${feasibility}${cost}\n${api}`;
    }
    calc.onsubmit = (event) => event.preventDefault();
    calc.oninput = (event) => {
      if (event.target === plan) rates();
      calculate();
    };
    rates();
    calculate();
  }
  document.documentElement.classList.add('enhanced');
})();
