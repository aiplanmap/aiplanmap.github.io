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
