import { e, section, table } from './layout.mjs';

export function trend(rows, isIndex = false) {
  const points = rows.filter((r) => r[1] != null);
  const title = isIndex ? '国家价格指数走势' : '全球最低价走势 · USD';
  if (points.length < 2)
    return section(
      title,
      `<p>${points.length ? '已记录 ' + e(points[0][0]) + ' 的数据。再有一天有效记录后显示走势。' : '暂无可比较的历史记录。'}</p>`,
    );
  const values = points.map((r) => r[1]);
  const format = (n) => (isIndex ? n.toFixed(3) : '$' + n.toFixed(2));
  const min = Math.min(...values),
    max = Math.max(...values);
  const from = Date.parse(points[0][0]),
    to = Date.parse(points.at(-1)[0]);
  let last;
  const marks = points
    .map((r) => {
      const x = 8 + (584 * (Date.parse(r[0]) - from)) / (to - from),
        y = min === max ? 80 : 148 - (136 * (r[1] - min)) / (max - min);
      const join =
        last && Date.parse(r[0]) - Date.parse(last.date) === 86400000 && (!isIndex || r[4] === last.version);
      const line = join ? `<line x1="${last.x}" y1="${last.y}" x2="${x}" y2="${y}"/>` : '';
      last = { x, y, date: r[0], version: r[4] };
      return `${line}<circle cx="${x}" cy="${y}" r="4" data-label="${e(r[0] + ' · ' + format(r[1]) + (isIndex ? ' · 排名 ' + r[2] : ' · ' + r[2] + ' ' + r[3]))}"/>`;
    })
    .join('');
  const tableRows = points
    .slice()
    .reverse()
    .map(
      (r) =>
        `<tr><td>${e(r[0])}</td><td>${format(r[1])}</td><td>${e(r[2])}</td><td>${e(isIndex ? r[4] : r[3])}</td></tr>`,
    );
  return section(
    title,
    `<figure class="usd-trend"><figcaption>最低 ${format(min)}　最高 ${format(max)}　${points.length} 天</figcaption><svg tabindex="0" role="img" aria-label="${title}，左右键逐日查看，下方可展开明细" viewBox="0 0 600 160">${marks}<line class="cursor" y1="0" y2="160" visibility="hidden"/></svg><div><span>${e(points[0][0])}</span><output></output><span>${e(points.at(-1)[0])}</span></div></figure><details><summary>每日明细${isIndex ? '（样本版本改变时折线断开）' : ''}</summary>${table(isIndex ? ['日期', '系数', '排名', '样本版本'] : ['日期', '最低价', '地区', '渠道'], tableRows)}</details>`,
  );
}
