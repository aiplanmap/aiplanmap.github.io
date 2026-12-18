(() => {
  'use strict';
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
  const buttons = all('[data-pick]');
  if (buttons.length) {
    const ids = new Map(window.planMap.plans.map((p) => [p.id, p]));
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
      else if (list.length >= 3) {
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
  document.documentElement.classList.add('enhanced');
})();
