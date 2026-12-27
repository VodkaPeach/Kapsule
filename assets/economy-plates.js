'use strict';
(() => {
  const E = window.EC,
    { reportValue: fmt, check } = E;
  const xml = (value) =>
    String(value ?? '')
      .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  const ink = '#162e34',
    muted = '#526771',
    rule = '#d9e2e0',
    paper = '#ffffff',
    accent = '#00786d',
    loss = '#bc5839';
  function wrap(text, units) {
    const lines = [];
    let current = '',
      n = 0;
    const width = (c) => (c.codePointAt(0) < 128 ? 0.63 : 1.06);
    const flush = () => {
      lines.push(current.trimEnd());
      current = '';
      n = 0;
    };
    for (const token of String(text ?? '').match(/\[[^\]\n]+\]|[A-Za-z0-9_.,%]+|[\s\S]/gu) || []) {
      const span = Array.from(token).reduce((a, c) => a + width(c), 0);
      if (n && span <= units && n + span > units) flush();
      if (token === '\n') {
        flush();
        continue;
      }
      for (const c of token) {
        if (n + width(c) > units) flush();
        if (!n && c === ' ') continue;
        current += c;
        n += width(c);
      }
    }
    return [...lines, current];
  }
  function clip(text, width) {
    const a = wrap(text, width);
    return a.length > 1 ? a[0].slice(0, -1) + '…' : a[0];
  }
  const label = (x, y, text, size = 25, color = ink, weight = 450, anchor = 'start') =>
    '<text x="' +
    x +
    '" y="' +
    y +
    '" fill="' +
    color +
    '" font-size="' +
    size +
    '" font-weight="' +
    weight +
    '" text-anchor="' +
    anchor +
    '">' +
    xml(text) +
    '</text>';
  const rect = (x, y, w, h, fill, r = 0) =>
    '<rect x="' +
    x +
    '" y="' +
    y +
    '" width="' +
    w +
    '" height="' +
    h +
    '" rx="' +
    r +
    '" fill="' +
    fill +
    '"/>';
  const path = (d, color, width = 2) =>
    '<path d="' +
    d +
    '" stroke="' +
    color +
    '" stroke-width="' +
    width +
    '" fill="none" stroke-linecap="round" stroke-linejoin="round"/>';
  function page(name, title, kind, body, foot) {
    return (
      '<g font-family="system-ui, sans-serif" style="font-variant-numeric:tabular-nums">' +
      rect(0, 0, 1800, 1200, paper) +
      rect(64, 46, 12, 29, accent, 2) +
      label(95, 71, clip(name, 45), 25, accent, 630) +
      label(1732, 71, kind, 25, muted, 500, 'end') +
      label(62, 152, clip(title, 32), 49, ink, 660) +
      rect(64, 186, 1670, 2, rule) +
      body +
      rect(64, 1114, 1670, 2, rule) +
      label(66, 1160, clip(foot, 64), 22, muted) +
      label(1732, 1160, 'Kapsule', 22, muted, 550, 'end') +
      '</g>'
    );
  }
  function modelPlates(book, model) {
    const cards = [];
    const move = (q) => q.name + (q.amount ? ' × ' + q.amount : '');
    for (const r of model.rules) {
      const sides = ['out', 'in'].map((side) => r.moves.filter((a) => a.side === side).map(move));
      if (r.external) sides[sides[0].length ? 1 : 0].push(r.external);
      for (let i = 0; i < Math.max(1, ...sides.map((a) => a.length)); i += 3)
        cards.push({
          name: r.name,
          tag: [r.enabled ? r.kind : '已停用', r.condition].filter(Boolean).join(' · '),
          left: sides[0].slice(i, i + 3),
          right: sides[1].slice(i, i + 3)
        });
    }
    if (!cards.length)
      for (const r of model.stocks)
        cards.push({
          name: r.name,
          tag: r.resource,
          left: ['初始 ' + fmt(r.initial, r.unit)],
          right: [r.capacity ? '上限 ' + r.capacity : '未设上限']
        });
    check(cards.length, '所选模型还没有可绘制的库存或规则');
    const pages = [],
      n = 6;
    const arrow = (x, y) => path('M' + x + ' ' + y + 'h62m-11 -10l12 10 -12 10', accent, 3);
    const side = (items, x, y) => {
      if (!items.length) return label(x, y + 8, '—', 25, muted);
      return items
        .map((item, i) => label(x, y + 8 + (i - (items.length - 1) / 2) * 34, clip(item, 18), 25))
        .join('');
    };
    for (let start = 0; start < cards.length; start += n) {
      let body =
        label(88, 238, '来源与投入', 24, muted) +
        label(894, 238, '经济操作', 24, muted, 500, 'middle') +
        label(1276, 238, '去向与产出', 24, muted);
      cards.slice(start, start + n).forEach((a, i) => {
        const y = 327 + 140 * i;
        body +=
          rect(64, y + 69, 1670, 1, rule) +
          side(a.left, 88, y) +
          side(a.right, 1276, y) +
          (a.left.length ? arrow(552, y) : '') +
          (a.right.length ? arrow(1167, y) : '') +
          rect(650, y - 52, 485, 104, '#e7f4f0', 11) +
          label(893, y - 5, clip(a.name, 16), 27, ink, 650, 'middle') +
          label(893, y + 30, clip(a.tag, 20), 21, accent, 500, 'middle');
      });
      pages.push(
        page(
          book.name,
          model.name,
          '资源流向 · ' + (pages.length + 1) + ' / ' + Math.ceil(cards.length / n),
          body,
          book.plan + (model.net != null ? ' · 单局净收益 ' + fmt(model.net, model.unit) : '')
        )
      );
    }
    return pages;
  }
  const tick = (n) =>
    Math.abs(n) > 1e8 || (Math.abs(n) > 0 && Math.abs(n) < 0.001)
      ? n.toExponential(2)
      : n.toLocaleString('zh-CN', { maximumFractionDigits: 3 });
  function chart(book, series, meta, number) {
    const bars = meta.bars;
    const points = series.filter((a) => Number.isFinite(a.y) && Number.isFinite(a.x));
    check(points.length, '没有可绘制的有效读数');
    const left = 217,
      right = 1690,
      top = 307,
      bottom = 966;
    let low = Infinity,
      high = -Infinity;
    for (const p of points) {
      low = Math.min(low, p.y);
      high = Math.max(high, p.y);
    }
    if (bars) low = 0;
    if (low === high) {
      low -= 1;
      high += 1;
    }
    const min = series[0].x,
      max = series.at(-1).x;
    const X = (n) => left + (max > min ? (n - min) / (max - min) : 0.5) * (right - left);
    const Y = (n) => bottom - ((n - low) / (high - low)) * (bottom - top);
    let body =
      label(66, 251, meta.y, 25, muted) + label(1728, 251, clip(meta.legend, 55), 24, accent, 600, 'end');
    for (let i = 0; i <= 4; i++) {
      const value = low + ((high - low) * i) / 4,
        y = Y(value);
      body +=
        rect(left, y, right - left, i ? 1.6 : 2.5, rule) +
        label(left - 22, y + 9, tick(value), 24, muted, 450, 'end');
    }
    if (bars) {
      const w = (right - left) / points.length;
      for (const [i, p] of points.entries()) {
        const x = left + w * i;
        body += rect(x + w * 0.08, Y(p.y), w * 0.84, bottom - Y(p.y), p.x < 0 ? loss : accent, 3);
        if (p.y) body += label(x + w / 2, Y(p.y) - 11, p.y, 21, ink, 550, 'middle');
        if (i % Math.ceil(points.length / 7) === 0)
          body += label(x + w / 2, bottom + 45, meta.fmt(p.x), 21, muted, 500, 'middle');
      }
    } else {
      let d = '',
        move = true;
      for (const p of series) {
        if (!Number.isFinite(p.y)) {
          move = true;
          continue;
        }
        d += (move ? 'M' : 'L') + X(p.x).toFixed(2) + ' ' + Y(p.y).toFixed(2);
        move = false;
      }
      body += path(d, accent, 5);
      if (points.length < 40)
        for (const p of points)
          body +=
            '<circle cx="' +
            X(p.x) +
            '" cy="' +
            Y(p.y) +
            '" r="6" fill="' +
            paper +
            '" stroke="' +
            accent +
            '" stroke-width="4"/>';
      for (const i of max === min ? [0] : [0, 1, 2, 3, 4]) {
        const x = min + ((max - min) * i) / 4;
        body += label(X(x), bottom + 43, tick(x), 23, muted, 500, 'middle');
      }
    }
    body += label((left + right) / 2, 1071, meta.x, 25, muted, 500, 'middle');
    return page(
      book.name,
      meta.name,
      (bars ? '样本分布' : '数值曲线') + (number ? ' · ' + number : ''),
      body,
      meta.foot
    );
  }
  function curvePlate(book, c, number) {
    return chart(
      book,
      c.samples,
      {
        name: c.name,
        legend: c.formula || c.samples.length + ' 个采样点',
        y: c.unit || '输出',
        x: c.inputUnit || '输入',
        foot: c.warnings.join(' · ') || book.plan
      },
      number
    );
  }
  function statPlate(book, a, key, number) {
    const v = a.metrics[key],
      format = (x) => E.metricDisplay(book, key, x),
      points = a.charts[key];
    return chart(
      book,
      points.map((p) => ({ x: (p.low + p.high) / 2, y: p.count })),
      {
        name: book.metrics[key] + ' · ' + a.name,
        bars: true,
        y: '样本数',
        x: book.metrics[key] + '（组中值）',
        legend: '有效 ' + v.count + ' 次 · 均值 ' + format(v.mean) + ' · 中位数 ' + format(v.p50),
        fmt: (n) => (book.rates.includes(key) ? tick(n * 100) + '%' : tick(n)),
        foot: '记录种子 ' + a.terms.seed + ' · 95% 置信区间 ' + format(v.lower) + ' ～ ' + format(v.upper)
      },
      number
    );
  }
  function deliveryPlates(book, opt) {
    if (opt.figure === 'model') {
      const m = book.models.find((r) => r.id === opt.modelIdForReport) || book.models[0];
      check(m, '请先选择经济模型');
      return modelPlates(book, m);
    }
    if (opt.figure === 'curve') {
      const c = book.curves.find((r) => r.id === opt.curveIdForReport) || book.curves[0];
      check(c, '请先选择数值曲线');
      return [curvePlate(book, c)];
    }
    const pages = [];
    for (const a of book.analysis)
      for (const key of opt.metrics) if (a.charts?.[key]?.length) pages.push(statPlate(book, a, key));
    check(pages.length, '请附上已有批量实验结果，并选择有读数的统计指标');
    return pages;
  }
  function documentPlates(book) {
    const pages = [];
    const newPage = () => {
      pages.push('');
      y = 227;
    };
    let y;
    newPage();
    const write = (html) => {
      pages[pages.length - 1] += html;
    };
    for (const group of E.reportSections(book)) {
      const count = group.columns.length;
      const chunks =
        count > 6
          ? Array.from({ length: Math.ceil((count - 1) / 5) }, (_, i) => [
              0,
              ...Array.from({ length: Math.min(5, count - 1 - i * 5) }, (_, j) => 1 + i * 5 + j)
            ])
          : [group.columns.map((_, i) => i)];
      for (const indices of chunks) {
        const width = 1668 / indices.length;
        const header = (continued = false) => {
          if (y > 933) newPage();
          write(label(70, y + 25, clip(group.name, 44) + (continued ? ' · 续' : ''), 31, ink, 650));
          y += 48;
          if (group.notes && !continued)
            for (const line of wrap(group.notes, 70)) {
              if (y > 1045) newPage();
              write(label(70, y + 20, line, 22, muted));
              y += 32;
            }
          if (y > 1005) newPage();
          write(
            rect(64, y, 1669, 44, '#e7f4f0') +
              indices
                .map((idx, i) =>
                  label(77 + width * i, y + 30, clip(group.columns[idx], (width - 32) / 22), 22, accent, 620)
                )
                .join('')
          );
          y += 45;
        };
        header();
        for (const row of group.rows) {
          const lines = indices.map((i) => wrap(row[i], (width - 34) / 22));
          for (let start = 0, limit = Math.max(...lines.map((a) => a.length)); start < limit;) {
            if (y > 1052) {
              newPage();
              header(true);
            }
            const n = Math.min(limit - start, Math.max(1, Math.floor((1090 - y) / 31)));
            lines.forEach((a, i) =>
              a
                .slice(start, start + n)
                .forEach((text, j) => write(label(77 + width * i, y + 29 + j * 31, text, 22)))
            );
            y += n * 31 + 13;
            start += n;
            write(rect(64, y, 1669, 1, rule));
          }
        }
        y += 28;
      }
    }
    const figures = [];
    for (const a of book.analysis)
      for (const key of Object.keys(a.charts || {}))
        if (a.charts[key].length) figures.push((n) => statPlate(book, a, key, n));
    for (const c of book.curves)
      if (c.samples.some((p) => Number.isFinite(p.y))) figures.push((n) => curvePlate(book, c, n));
    const number = (i) => '第 ' + (i + 1) + ' / ' + (pages.length + figures.length) + ' 页';
    const content = pages.map((body, i) =>
      page(
        book.name,
        '数值设计与平衡报告',
        number(i),
        body,
        '单局采用' + book.plan + '，历史记录按各自启动条件统计。'
      )
    );
    return content.concat(figures.map((render, i) => render(number(i + pages.length))));
  }
  Object.assign(E, {
    escapeDelivery: xml,
    deliveryPlates,
    modelPlates,
    statPlate,
    curvePlate,
    documentPlates
  });
})();
