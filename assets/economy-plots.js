'use strict';
(() => {
  const E = window.EC,
    { esc } = K,
    { fmt, percent } = E.experimentUI;
  const blue = 'var(--accent)',
    green = 'var(--ec-c2)',
    ink = 'var(--ink-secondary)',
    grid = 'var(--border-default)',
    red = 'var(--danger)';
  const types = {
    trend: '趋势与分位区间',
    histogram: '直方图',
    cdf: '累计分布',
    box: '箱线图',
    scatter: '散点图',
    retention: '经营留存',
    waterfall: '收支瀑布图',
    flow: '资源流向',
    stages: '阶段收支'
  };
  const stats = {
    mean: '平均值',
    p10: 'P10',
    p50: '中位数',
    p90: 'P90',
    p95: 'P95',
    min: '最低值',
    max: '最高值'
  };
  const W = 668,
    L = 101,
    H = 282,
    T = 20,
    R = W - 53,
    D = 220;
  const short = (v, limit = 10) =>
    [...String(v ?? '')].length > limit ? [...v].slice(0, limit - 1).join('') + '…' : v;
  const compact = (v) => {
    const n = Math.abs(v);
    if (n >= 1e12 || (n && n < 0.01)) return Number(v).toExponential(1);
    if (n >= 1e8) return fmt(v / 1e8) + '亿';
    if (n >= 1e6) return fmt(v / 1e4) + '万';
    return fmt(v, n >= 1000 ? 0 : 2);
  };
  const text = (x, y, value, align = 'middle', color = ink) =>
    `<text x="${x}" y="${y}" text-anchor="${align}" font-size="12" fill="${color}">${esc(String(value))}</text>`;
  const rule = (x, y, x2, y2, color = grid, width = 1) =>
    `<line x1="${x}" y1="${y}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${width}"/>`;
  const rect = (x, y, w, h, fill = blue, opacity = 1) =>
    `<rect x="${x}" y="${y}" width="${Math.max(0, w)}" height="${Math.max(0, h)}" fill="${fill}" opacity="${opacity}"/>`;
  const path = (pts, fill = 'none', stroke = blue) =>
    `<polyline points="${pts.join(' ')}" fill="${fill}" stroke="${stroke}" stroke-width="2" stroke-linejoin="round"/>`;
  const link = (label, body, a) =>
    `<g${a?.sample ? ' data-lab="batch-replay" data-id="' + a.sample + '" data-step="' + (a.position ?? '') + '" tabindex="0" role="button" aria-label="' + esc('回看样本 ' + a.sample + ' · ' + label) + '"' : ''}><title>${esc(label)}</title>${body}</g>`;
  function svg(title, body, height = H) {
    return `<svg role="group" aria-label="${esc(title)}" viewBox="0 0 ${W} ${height}" xmlns="http://www.w3.org/2000/svg"><title>${esc(title)}</title>${body}</svg>`;
  }
  function scale(min, max, a, b) {
    if (min === max) {
      min -= 0.5;
      max += 0.5;
    }
    return (x) => a + ((x - min) * (b - a)) / (max - min);
  }
  const values = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
  function axis(min, max, format = compact) {
    if (min === max) {
      const gap = Math.abs(min || 1) * 0.1;
      min -= gap;
      max += gap;
    }
    const y = scale(min, max, D, T);
    const html = values(5, (i) => {
      const v = min + (i * (max - min)) / 4;
      return rule(L, y(v), R, y(v)) + text(L - 9, y(v) + 4, format(v), 'end');
    });
    return { y, html };
  }
  function extent(items, fn = (v) => v) {
    let min = Infinity,
      max = -Infinity;
    for (const a of items) {
      const x = fn(a);
      if (Number.isFinite(x)) {
        min = Math.min(min, x);
        max = Math.max(max, x);
      }
    }
    return [min, max];
  }
  const sample = (a, n) =>
    a.length <= n ? a : Array.from({ length: n }, (_, i) => a[Math.floor((i * (a.length - 1)) / (n - 1))]);
  const axes = (min, max, fmtX = compact) =>
    values(min === max ? 1 : 5, (i) =>
      text(min === max ? (L + R) / 2 : L + ((R - L) * i) / 4, D + 22, fmtX(min + ((max - min) * i) / 4))
    );
  function trend(rows, metric, rounds, title, stat = 'p50', retention = false) {
    const points = E.trend(rows, metric, rounds),
      data = points.filter((a) => retention || a.count > 0);
    if (!data.length) return '';
    const [min] = extent(data, (a) => Math.min(a[stat], a.p10)),
      [, max] = extent(data, (a) => Math.max(a[stat], a.p90));
    const { y, html } = retention ? axis(0, 1, (v) => percent(v, 0)) : axis(min, max);
    const x = scale(1, rounds, L, R);
    let body =
      html +
      sample(points, 6)
        .map((p) => text(x(p.round), D + 24, p.round) + text(x(p.round), D + 49, 'n=' + p.present))
        .join('');
    const ticks = sample(data, Math.min(400, data.length));
    if (!retention)
      body +=
        `<g opacity=".14">` +
        path(
          [
            ...ticks.map((a) => [x(a.round), y(a.p10)]),
            ...ticks
              .slice()
              .reverse()
              .map((a) => [x(a.round), y(a.p90)])
          ],
          blue,
          'none'
        ) +
        '</g>';
    const key = retention ? 'retained' : stat;
    body += path(ticks.map((a) => [x(a.round), y(a[key])]));
    for (const a of sample(ticks, 60)) {
      const label =
        '第 ' +
        a.round +
        ' 局 · ' +
        (retention ? percent(a[key]) : fmt(a[key])) +
        ' · 仍在经营 ' +
        a.present +
        ' 次';
      body += link(label, `<circle cx="${x(a.round)}" cy="${y(a[key])}" r="3.6" fill="${blue}"/>`);
    }
    return svg(title, body);
  }
  function histogram(rows, metric, title, cumulative = false) {
    const a = E.histogram(rows, metric, Math.min(22, Math.ceil(Math.sqrt(rows.length))));
    if (!a.length) return '';
    const { html, y } = cumulative ? axis(0, 1, (v) => percent(v, 0)) : axis(0, extent(a, (v) => v.count)[1]);
    const w = (R - L) / a.length;
    let body = html + axes(a[0].low, a.at(-1).high);
    if (cumulative) {
      const vals = rows
        .map((r) => r[metric])
        .filter(Number.isFinite)
        .sort((a, b) => a - b);
      const x = scale(vals[0], vals.at(-1), L, R);
      const pts = sample(
        vals.map((v, i) => [x(v), y((i + 1) / vals.length)]),
        500
      );
      body += path([
        [L, D],
        ...pts.flatMap(([x, y], i) => [
          [x, pts[i - 1]?.[1] ?? D],
          [x, y]
        ]),
        [R, T]
      ]);
    } else
      a.forEach((b, i) => {
        const label = fmt(b.low) + ' 至 ' + fmt(b.high) + ' · ' + b.count + ' 次';
        body += link(label, rect(L + i * w + 2, y(b.count), w - 4, D - y(b.count), blue, 0.76), b);
      });
    return svg(title, body);
  }
  function box(rows, metric, title) {
    const d = E.distribution(rows.map((a) => a[metric]));
    if (!d.count) return '';
    const x = scale(d.min, d.max, L, R);
    let body =
      rule(x(d.min), 93, x(d.max), 93, ink, 1.6) +
      rect(x(d.p25), 62, x(d.p75) - x(d.p25), 62, blue, 0.25) +
      rule(x(d.p50), 62, x(d.p50), 124, blue, 3);
    for (const n of [d.min, d.max]) body += rule(x(n), 82, x(n), 104, ink, 2);
    ['min', 'p25', 'p50', 'p75', 'max'].forEach((key, i) => {
      const tx = L + ((R - L) * i) / 4;
      body +=
        rule(x(d[key]), 128, tx, 158) +
        text(tx, 178, ['最低', 'P25', '中位数', 'P75', '最高'][i]) +
        text(tx, 198, compact(d[key]), 'middle', blue);
    });
    return svg(title, body, 225);
  }
  function scatter(rows, key, metric, title) {
    const list = rows.filter((r) => Number.isFinite(r[key]) && Number.isFinite(r[metric]));
    if (!list.length) return '';
    const [min, max] = extent(list, (r) => r[key]),
      x = scale(min, max, L, R);
    const { html, y } = axis(...extent(list, (r) => r[metric]));
    let body = html + axes(min, max);
    for (const r of sample(list, 600)) {
      body += link(
        '样本 ' + r.sample + ' · ' + fmt(r[key]) + ' / ' + fmt(r[metric]),
        `<circle cx="${x(r[key])}" cy="${y(r[metric])}" r="4.5" fill="${r.interrupted ? red : blue}" opacity=".6"/>`,
        r
      );
    }
    return svg(title, body);
  }
  function buckets(t, ctx, group) {
    return t.lines.map((a) => {
      const label = (id) => ctx.sc.m.ecStocks.get(id)?.name || '';
      const name = group === 'stock' ? [label(a.from), label(a.to)].filter(Boolean).join(' → ') : a.name;
      return { ...a, name, delta: a.kind === 'income' ? a.amount : a.kind === 'expense' ? -a.amount : 0 };
    });
  }
  function waterfall(t, ctx, title, group) {
    if (!t.count) return '';
    let current = t.initial;
    const a = buckets(t, ctx, group).filter((r) => r.delta !== 0);
    if (t.reset) a.push({ name: '跨局重置', delta: t.reset });
    for (const r of a) {
      r.old = current;
      current += r.delta;
      r.end = current;
    }
    const list = [
      { name: '期初', old: 0, end: t.initial, delta: t.initial, anchor: true },
      ...a,
      { name: '期末', old: 0, end: t.final, delta: t.final, anchor: true }
    ];
    const [min, max] = extent(list, (r) => r.end),
      x = scale(Math.min(0, min), Math.max(0, max), 152, W - 108);
    const height = list.length * 36 + 24;
    let body = rule(x(0), 8, x(0), height - 8);
    list.forEach((r, i) => {
      const k = x(Math.min(r.old, r.end)),
        y = 16 + 36 * i;
      const sign = (r.anchor || r.delta <= 0 ? '' : '+') + compact(r.delta);
      body += link(
        r.name + ' · ' + sign,
        text(138, y + 13, short(r.name), 'end') +
          rect(
            k,
            y,
            Math.max(1, Math.abs(x(r.end) - x(r.old))),
            18,
            r.anchor ? blue : r.delta > 0 ? green : red,
            0.82
          ) +
          text(W - 12, y + 13, sign, 'end'),
        r
      );
    });
    return svg(title, body, height);
  }
  function flow(t, ctx, title, group) {
    if (!t.lines.length) return '';
    const list = buckets(t, ctx, group),
      income = list.filter((a) => a.kind === 'income'),
      expense = list.filter((a) => a.kind === 'expense');
    const internal = list.filter((a) => a.kind === 'internal');
    const total = Math.max(t.income, t.expense) || 1;
    const thickness = (a) => 130 * (a.amount / total);
    const space = (side) => side.reduce((n, a) => n + Math.max(40, thickness(a)), 0);
    const height = Math.max(155, space(income) + 20, space(expense) + 20),
      mid = height / 2;
    let body = '';
    for (const [i, side] of [income, expense].entries()) {
      const sum = i ? t.expense : t.income;
      const gap = (height - space(side)) / (side.length + 1);
      let now = mid - 65 * (sum / total),
        edge = gap;
      for (const a of side) {
        const w = thickness(a),
          band = Math.max(40, w),
          y = edge + band / 2;
        edge += band + gap;
        const tx = i ? W - 8 : 8;
        const dx = 169,
          sx = 294;
        const shape = `M${dx} ${y - w / 2} C226 ${y - w / 2} 235 ${now} ${sx} ${now} v${w} C235 ${now + w} 226 ${y + w / 2} ${dx} ${y + w / 2}Z`;
        body += link(
          a.name + ' · ' + fmt(a.amount),
          `<path d="${shape}" transform="${i ? 'translate(' + W + ',0) scale(-1,1)' : 'translate(0,0)'}" fill="${i ? red : green}" opacity=".48"/>` +
            text(tx, y - 3, short(a.name, 12), i ? 'end' : 'start') +
            text(tx, y + 14, compact(a.amount), i ? 'end' : 'start', i ? red : green),
          a
        );
        now += w;
      }
    }
    body +=
      rect(294, mid - 69, 80, 138, blue, 0.15) +
      text(W / 2, mid - 14, '范围净流量') +
      text(W / 2, mid + 7, compact(t.income - t.expense), 'middle', blue) +
      text(W / 2, mid + 27, short(t.unit, 6));
    for (const [i, a] of internal.entries())
      body += link(
        a.name,
        text(W / 2, height + i * 24 + 14, '内部转移 · ' + short(a.name, 20) + ' ' + fmt(a.amount)),
        a
      );
    return svg(title, body, height + internal.length * 24);
  }
  E.plots = {
    types,
    stats,
    svg,
    text,
    rule,
    rect,
    extent,
    scale,
    path,
    link,
    sample,
    axis,
    trend,
    histogram,
    box,
    scatter,
    waterfall,
    flow
  };
})();
