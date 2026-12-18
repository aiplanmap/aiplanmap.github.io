(() => {
  const $ = (id) => document.getElementById(id);
  const buttons = Array.from(document.querySelectorAll('[data-category-filter]'));
  function filter() {
    const active = buttons.find((b) => b.getAttribute('aria-pressed') === 'true');
    const query = $('query').value.trim().toLowerCase().split(/\s+/);
    for (const card of document.querySelectorAll('article[data-category]')) {
      const text = card.textContent.toLowerCase();
      card.hidden =
        (active !== buttons[0] && active.textContent !== card.dataset.category) ||
        !query.every((word) => text.includes(word));
    }
    $('no-plan').hidden = !!document.querySelector('article:not([hidden])');
  }
  buttons.forEach(
    (btn) =>
      (btn.onclick = () => {
        buttons.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
        filter();
      }),
  );
  if ($('query')) $('query').oninput = filter;
  if ($('country'))
    $('country').oninput = () => {
      for (const row of document.querySelectorAll('[data-search]'))
        row.hidden = !row.dataset.search.toLowerCase().includes($('country').value.trim().toLowerCase());
      $('no-country').hidden = !!document.querySelector('[data-search]:not([hidden])');
    };
  const search = document.querySelector('[data-region-search]');
  if (search) {
    const tabs = [...document.querySelectorAll('[data-zone-filter]')];
    function updatePlaces() {
      const zone = tabs.find((t) => t.getAttribute('aria-pressed') === 'true').dataset.zoneFilter;
      const text = search.value.trim().toLowerCase();
      let total = 0;
      for (const group of document.querySelectorAll('[data-zone]')) {
        let count = 0;
        for (const place of group.querySelectorAll('[data-place]')) {
          place.hidden =
            (!!zone && zone !== group.dataset.zone) || !place.dataset.place.toLowerCase().includes(text);
          if (!place.hidden) count++;
        }
        group.hidden = !count;
        group.querySelector('.zone-count').textContent = count;
        total += count;
      }
      document.querySelector('.shortcuts').hidden = !!(text || zone);
      $('place-count').textContent = `${total} 个地区`;
      $('place-empty').hidden = total > 0;
    }
    for (const tab of tabs)
      tab.onclick = () => {
        for (const t of tabs) t.setAttribute('aria-pressed', String(t === tab));
        updatePlaces();
      };
    search.oninput = updatePlaces;
    updatePlaces();
  }
  if ($('local-query')) {
    function updateProducts() {
      const words = $('local-query').value.toLowerCase().trim().split(/\s+/);
      const period = $('local-period').value;
      let count = 0;
      for (const block of document.querySelectorAll('.local-product')) {
        let found = false;
        for (const row of block.querySelectorAll('tbody tr')) {
          const text = (block.dataset.product + ' ' + row.cells[0].textContent).toLowerCase();
          row.hidden =
            (!!period && row.dataset.period !== period) || !words.every((word) => text.includes(word));
          if (!row.hidden) {
            found = true;
            count++;
          }
        }
        block.hidden = !found;
      }
      $('local-count').textContent = count ? `${count} 个套餐` : '没有符合条件的套餐';
    }
    $('local-query').oninput = $('local-period').onchange = updateProducts;
    updateProducts();
  }
  for (const svg of document.querySelectorAll('.usd-trend svg')) {
    const points = Array.from(svg.querySelectorAll('circle'));
    const cursor = svg.querySelector('.cursor');
    const output = svg.parentNode.querySelector('output');
    let selected = points.length - 1;
    function show(i) {
      selected = Math.max(0, Math.min(points.length - 1, i));
      const point = points[selected];
      for (const k of ['x1', 'x2']) cursor.setAttribute(k, point.getAttribute('cx'));
      cursor.setAttribute('visibility', 'visible');
      output.textContent = point.dataset.label;
    }
    svg.onfocus = () => show(selected);
    svg.onkeydown = (e) => {
      if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      e.preventDefault();
      show(selected + (e.key === 'ArrowRight' ? 1 : -1));
    };
    svg.onpointermove = (e) => {
      const box = svg.getBoundingClientRect(),
        x = ((e.clientX - box.left) * 600) / box.width;
      const distance = (p) => Math.abs(Number(p.getAttribute('cx')) - x);
      show(points.reduce((i, p, j) => (distance(p) < distance(points[i]) ? j : i), 0));
    };
    show(selected);
  }
})();
