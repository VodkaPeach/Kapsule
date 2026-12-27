'use strict';
(() => {
  const B = window.SB,
    { themes, wrap, text, rect, path } = B.plate;
  const padding = 60,
    right = 1740;
  function page(a, t, content, num, total) {
    return (
      '<g font-family="system-ui, sans-serif">' +
      rect(0, 0, 1800, 1200, t.bg) +
      text(padding, 54, a.name, 23, t.sub, 560, 'start', 1080) +
      text(right, 54, content.tag, 23, t.accent, 620, 'end', 565) +
      text(padding, 119, content.title, 40, t.ink, 670, 'start', 1600) +
      path(
        [
          [padding, 152],
          [right, 152]
        ],
        t.line
      ) +
      content.body +
      path(
        [
          [padding, 1124],
          [right, 1124]
        ],
        t.line
      ) +
      text(padding, 1168, content.footer || '状态与行为', 22, t.sub, 480, 'start', 1450) +
      text(right, 1168, num + ' / ' + total, 22, t.ink, 620, 'end') +
      '</g>'
    );
  }
  function graphPage(a, t, g) {
    const b = g.box,
      scale = Math.min(1640 / b.w, 920 / b.h, 2.25);
    const x = 900 - (b.x + b.w / 2) * scale,
      y = 640 - (b.y + b.h / 2) * scale;
    return {
      title: g.name,
      tag: g.type,
      footer: g.caption,
      section: '图表 · ' + B.find(a.behavior.behaviorPlans, g.planId)?.name + ' / ' + g.name,
      body:
        text(padding, 197, B.find(a.behavior.behaviorPlans, g.planId)?.name, 23, t.sub, 560, 'start', 1500) +
        '<g transform="translate(' +
        x +
        ' ' +
        y +
        ') scale(' +
        scale +
        ')">' +
        g.body +
        '</g>'
    };
  }
  function tables(a, t, sections) {
    const pages = [];
    const size = a.density === 'small' ? 19 : a.density === 'detail' ? 24 : 22;
    const line = size + 9,
      max = 1100;
    let current, y;
    const make = () => {
      current = {
        title: '开发说明',
        tag: '状态与行为',
        body: '',
        footer: a.reuse === 'linked' ? '保留继承与覆盖' : '已合并生效内容',
        sections: []
      };
      pages.push(current);
      y = 188;
    };
    const start = (s, continued) => {
      if (!current || y + 155 > max) make();
      current.sections.push(s.title);
      current.body +=
        rect(60, y, 1680, 49, t.tint, 'none', 6) +
        text(76, y + 33, s.title + (continued ? '（续）' : ''), 24, t.accent, 660) +
        text(1716, y + 33, s.rows.length + ' 项', 19, t.sub, 580, 'end');
      y += 61;
    };
    for (const s of sections) {
      start(s, false);
      for (const r of s.rows) {
        const small = [r.plan, r.chart].filter(Boolean).join(' / ');
        const title = wrap(r.name, 420 / size);
        const info = wrap(r.detail, 1160 / size);
        if (a.density === 'detail' && r.id) info.push(...wrap('标识 ' + r.id, 1160 / size));
        const rows = Math.max(title.length + (small ? 1 : 0), info.length);
        if (y + rows * line + 20 > max && rows * line < 810 && y > 260) {
          make();
          start(s, true);
        }
        for (let i = 0; i < rows; i++) {
          if (y + line > max) {
            make();
            start(s, true);
          }
          const key = small && i === title.length;
          current.body +=
            text(
              77,
              y + size,
              key ? small : title[i] || '',
              key ? size - 3 : size,
              key ? t.sub : t.ink,
              key ? 480 : 640,
              'start',
              440
            ) + text(550, y + size, info[i] || '', size, t.sub, 460, 'start', 1170);
          y += line;
        }
        current.body += path(
          [
            [77, y + 7],
            [1720, y + 7]
          ],
          t.line,
          1
        );
        y += 22;
      }
      y += 9;
    }
    return pages;
  }
  function contents(a, t, pages) {
    const entries = [],
      seen = new Set();
    pages.forEach((p, i) => {
      for (const title of p.sections || [p.section])
        if (p.section || !seen.has(title)) {
          entries.push([title, i]);
          seen.add(title);
        }
    });
    const count = Math.ceil(entries.length / 30) || 1,
      covers = [];
    for (let n = 0; n < count; n++) {
      const d = a.behavior;
      let body =
        text(
          60,
          221,
          d.behaviorPlans.length +
            ' 份方案   /   ' +
            d.machines.length +
            ' 张图表   /   ' +
            d.states.length +
            ' 个状态   /   ' +
            d.transitions.length +
            ' 条转换',
          29,
          t.ink,
          560
        ) + text(60, 270, '目录' + (n ? '（续）' : ''), 27, t.accent, 660);
      entries.slice(n * 30, n * 30 + 30).forEach(([title, p], i) => {
        const x = 60 + Math.floor(i / 15) * 860,
          y = 325 + (i % 15) * 52;
        body +=
          text(x, y, title, 24, t.ink, 540, 'start', 700) +
          text(x + 786, y, String(p + count + 1), 23, t.accent, 600, 'end') +
          path(
            [
              [x, y + 15],
              [x + 786, y + 15]
            ],
            t.line,
            1
          );
      });
      covers.push({
        title: '行为设计与实现',
        tag: '目录',
        body,
        footer:
          a.tasks.length + ' 项待实现 · ' + a.checks.length + ' 条检查 · ' + a.reports.length + ' 份验证报告'
      });
    }
    return covers;
  }
  function deliveryPages(a, diagrams, sections, { appendix = true, toc = true } = {}) {
    const t = themes[a.theme];
    const graphs = diagrams.map((g) => graphPage(a, t, g));
    const rows = appendix || !graphs.length ? tables(a, t, sections) : [];
    const pages = [...graphs, ...rows];
    if (toc) pages.unshift(...contents(a, t, pages));
    return pages.map((p, i) => page(a, t, p, i + 1, pages.length));
  }
  B.deliveryPages = deliveryPages;
})();
