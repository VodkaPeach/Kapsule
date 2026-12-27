'use strict';
(() => {
  const P = window.PG;
  const ink = '#122d3f',
    muted = '#506779',
    teal = '#066d64',
    blue = '#255994',
    edge = '#c9d8dc',
    paper = '#f7fafb';
  const esc = (value) =>
    String(value ?? '')
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/gu, '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;');
  const line = (x, y, s, size = 23, color = ink, weight = 400, align = 'start') =>
    `<text x="${x}" y="${y}" fill="${color}" font-size="${size}" text-anchor="${align}" font-weight="${weight}">${esc(s)}</text>`;
  const rect = (x, y, w, h, color = '#fff', stroke = 'none', r = 0) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${color}" stroke="${stroke}"/>`;
  function wrap(text, units) {
    const lines = [];
    let part = '',
      len = 0;
    const size = (c) => (/[^\x20-\x7e]|[WM@%]/.test(c) ? 1.04 : 0.64);
    for (const token of String(text || '').match(/[+-]?\d+(?:\.\d+)?(?:%|[\p{Script=Han}])?|[\s\S]/gu) ||
      []) {
      const n = [...token].reduce((sum, c) => sum + size(c), 0);
      if (n <= units && len + n > units) {
        lines.push(part);
        part = '';
        len = 0;
      }
      for (const c of token) {
        if (len + size(c) > units || c === '\n') {
          lines.push(part);
          part = '';
          len = 0;
        }
        if (c !== '\n') {
          part += c;
          len += size(c);
        }
      }
    }
    if (part || !lines.length) lines.push(part);
    return lines;
  }
  const short = (text, units) => {
    const [first, next] = wrap(text, units);
    return next === undefined ? first : first + '…';
  };
  // A sheet uses a fixed matrix, independent of editor zoom and hand-placed overlaps.
  // Numbering keeps references identifiable across graph and page boundaries.
  function arrange(g, numbers) {
    const collapsed = g.zones.filter((z) => z.closed),
      aliases = new Map();
    const grouped = P.group(g.nodes, 'zone');
    const nodes = [];
    for (const z of collapsed) {
      const members = grouped(z.id);
      if (!members.length) continue;
      const id = Symbol(z.id);
      for (const n of members) aliases.set(n.id, id);
      nodes.push({
        id,
        name: z.name,
        category: members.length + ' 个成长项 · 已折叠',
        before: members.flatMap((n) => n.before),
        caption: members.map((v) => v.name).join('、'),
        rows: [],
        serial: '分区'
      });
    }
    for (const n of g.nodes) if (!aliases.has(n.id)) nodes.push({ ...n, serial: numbers.get(n.id) });
    const by = P.byId(nodes);
    for (const n of nodes) {
      n.depth = 0;
      n.children = [];
    }
    for (const n of nodes) {
      n.parents = [...new Set(n.before.map((id) => aliases.get(id) || id))].filter((id) => id !== n.id);
      n.pending = 0;
      for (const key of n.parents)
        if (by.has(key)) {
          by.get(key).children.push(n);
          n.pending++;
        }
    }
    const queue = nodes.filter((n) => !n.pending);
    for (const n of queue)
      for (const v of n.children) {
        v.depth = Math.max(v.depth, n.depth + 1);
        if (!--v.pending) queue.push(v);
      }
    const pages = [],
      slots = new Map();
    // Cyclic nodes still appear, with their arrows and stable reference numbers.
    for (const n of [...queue, ...nodes.filter((row) => row.pending)]) {
      const col = n.depth % 4,
        block = Math.floor(n.depth / 4);
      const key = block + ':' + col;
      let i = slots.get(key) || 0;
      slots.set(key, i + 1);
      if (!pages[block]) pages[block] = [];
      const sheet = (pages[block][Math.floor(i / 3)] ??= []);
      sheet.push({ ...n, col, row: i % 3 });
    }
    return pages.flatMap((group) => group || []);
  }
  function diagram(b, list, numbers) {
    const columns = [...new Set(list.map((n) => n.col))].sort((a, b) => a - b);
    const rows = Math.max(...list.map((n) => n.row)) + 1;
    const pitch = 1764 / columns.length,
      w = Math.min(1050, pitch - 96);
    const h = rows < 3 ? 343 : 227,
      spacing = rows < 3 ? 74 : 59;
    const top = 178 + (909 - rows * h - (rows - 1) * spacing) / 2;
    list = list.map((n) => ({
      ...n,
      x: 18 + pitch * columns.indexOf(n.col) + (pitch - w) / 2,
      y: top + n.row * (h + spacing)
    }));
    const pos = P.byId(list);
    let body = '',
      labels = '';
    const join = (...v) => v.filter(Boolean).join(' · ');
    for (const n of list) {
      const { x, y } = n;
      for (const key of n.parents) {
        const from = pos.get(key);
        if (!from) continue;
        const ax = from.x + w,
          ay = from.y + h / 2,
          bx = x - 13,
          by = y + h / 2;
        const path =
          x - from.x === pitch
            ? `M${ax} ${ay} C${ax + 40} ${ay} ${bx - 40} ${by} ${bx} ${by}`
            : `M${ax} ${ay} h22 V${Math.min(y, from.y) - 24} H${bx - 12} V${by} H${bx}`;
        body += `<path d="${path}" fill="none" stroke="#6d9b9a" stroke-width="3"/><path fill="#407e7b" d="M${x - 15} ${by - 7}l13 7 -13 7Z"/>`;
      }
      const first = n.rows[0],
        color = n.rule ? blue : teal;
      const parent = n.parents.map((id) => numbers.get(id) || '分区').join('、');
      const labelsForNode = [
        [n.category, muted],
        [n.rule || n.caption || first?.rule || '', muted],
        [first ? first.path : n.note || '', ink],
        [join(b.costs && first?.price, b.effects && first?.result) || first?.rule || '', color]
      ];
      labels +=
        rect(x, y, w, h, '#fff', edge, 12) +
        rect(x + 2, y + 17, 5, h - 34, color, 'none', 2) +
        line(
          x + 19,
          y + 32,
          join(n.serial, first && n.rows.filter((r) => r.level === first.level).length > 1 && '多途径'),
          19,
          color,
          700
        );
      if (parent) labels += line(x + w - 16, y + 32, '来自 ' + short(parent, 11), 17, muted, 500, 'end');
      const roomy = rows < 3,
        heading = roomy ? 31 : 27,
        size = roomy ? 22 : 19;
      labels += line(x + 19, y + (roomy ? 85 : 73), short(n.name, (w - 65) / heading), heading, ink, 700);
      if (roomy) {
        labels += rect(x + 19, y + 111, w - 38, 1, edge);
        const budget = (w - 60) / size,
          rule = first?.rule || '';
        labels += line(x + 19, y + 151, short(n.category, budget), size, muted);
        labels += line(x + 19, y + 194, short(join(n.rule, rule) || n.caption, budget), size, muted);
        labels += line(
          x + 19,
          y + 237,
          short(join(labelsForNode[2][0], b.costs && first?.price), budget),
          size,
          ink,
          600
        );
        for (const [i, value] of wrap((b.effects && first?.result) || n.caption, budget)
          .slice(0, 2)
          .entries())
          labels += line(x + 19, y + 280 + i * 35, value, size, color, 550);
      } else
        for (const [j, [value, c]] of labelsForNode.entries())
          labels += line(x + 19, y + 109 + j * 29, short(value, (w - 60) / size), size, c, j > 1 ? 550 : 400);
    }
    return body + labels;
  }
  function* detailPages(b, title, section, columns, rows) {
    const font = b.density === 'compact' ? 18 : b.density === 'detail' ? 23 : 21;
    const rowHeight = font + 10;
    const width = 1668 / columns.reduce((n, v) => n + v[1], 0);
    let x = 66;
    const cols = columns.map(([label, size]) => {
      const col = { label, x: x + 14, units: (size * width - 35) / font };
      x += size * width;
      return col;
    });
    const header =
      rect(66, 174, 1668, 55, '#e2efef') + cols.map((v) => line(v.x, 211, v.label, 21, teal, 700)).join('');
    let body = '',
      y = 229,
      i = 0;
    for (const values of rows) {
      const cells = values.map((v, j) => wrap(v, cols[j].units));
      let at = 0,
        count = Math.max(...cells.map((v) => v.length));
      // Keep an entire route together unless one row itself exceeds the printable area.
      if (body && y + count * rowHeight + 18 > 1090) {
        yield { title, section, body: header + body };
        body = '';
        y = 229;
      }
      do {
        if (y + rowHeight + 19 > 1090) {
          yield { title, section, body: header + body };
          body = '';
          y = 229;
        }
        const n = Math.min(count - at, Math.floor((1090 - y - 18) / rowHeight));
        const height = n * rowHeight + 18;
        body += rect(66, y, 1668, height, i % 2 ? '#eef4f6' : '#fff');
        for (const [j, cell] of cells.entries())
          for (const [l, text] of cell.slice(at, at + n).entries())
            body += line(
              cols[j].x,
              y + font + 10 + l * rowHeight,
              text,
              font,
              j === 0 ? teal : ink,
              j === 0 ? 600 : 400
            );
        y += height;
        at += n;
      } while (at < count);
      i++;
    }
    if (body) yield { title, section, body: header + body };
  }
  function* itemDetails(b, g, numbers) {
    const cols = [
      ['编号与成长项', 23],
      ['等级', 8],
      ['途径与前置条件', 30],
      ...(b.costs ? [['成本', 17]] : []),
      ...(b.effects ? [['效果', 28]] : []),
      ...(b.notes ? [['备注', 19]] : [])
    ];
    const list = [];
    const closed = new Set(g.zones.filter((r) => r.closed).map((z) => z.id));
    for (const n of g.nodes) {
      if (closed.has(n.zone)) continue;
      const rows = P.visibleGrowthRows(n.rows, b.levels);
      for (const [i, r] of rows.entries()) {
        const id = numbers.get(n.id);
        const lines = [r.path + (b.density === 'compact' ? '' : ' · ' + r.mode), r.rule, n.rule];
        list.push([
          i ? id + ' ' + n.name : id + ' ' + n.name + '\n' + n.category,
          String(r.level),
          lines.filter(Boolean).join('\n'),
          ...(b.costs ? [r.price || '—'] : []),
          ...(b.effects ? [r.result || '—'] : []),
          ...(b.notes ? [[n.note, r.note].filter(Boolean).join('\n')] : [])
        ]);
      }
    }
    if (list.length) yield* detailPages(b, g.name, '取得明细', cols, list);
  }
  function* plots(b, values, kind) {
    for (const v of values) {
      const points = v.rows.filter((r) => Number.isFinite(r.value));
      const rows = P.visibleGrowthRows(v.rows, b.levels);
      const first = v.rows[0]?.level,
        last = v.rows.at(-1)?.level;
      if (points.length) {
        const vals = points.map((r) => r.value),
          lo = Math.min(...vals),
          hi = Math.max(...vals);
        const x = (n) => (first === last ? 916 : 198 + (1460 * (n - first)) / (last - first));
        const y = (n) => (lo === hi ? 563 : 856 - (575 * (n - lo)) / (hi - lo));
        let plot =
          rect(66, 177, 1668, 899, '#fff', edge, 10) + line(110, 239, short(v.category, 52), 26, muted, 550);
        for (let i = 0; i <= 4; i++) {
          if (hi === lo && i !== 2) continue;
          const n = lo + ((hi - lo) * i) / 4;
          plot +=
            line(177, y(n) + 6, short(P.fmt(n), 7), 18, muted, 500, 'end') + rect(197, y(n), 1462, 1, edge);
        }
        let previous;
        const path = points
          .map((r) => {
            const cmd = previous === r.level - 1 ? 'L' : 'M';
            previous = r.level;
            return cmd + x(r.level).toFixed(2) + ' ' + y(r.value).toFixed(2);
          })
          .join('');
        plot +=
          '<path d="' +
          path +
          '" stroke="' +
          teal +
          '" stroke-width="5" stroke-linejoin="round" fill="none"/>';
        const stride = Math.max(1, Math.ceil(points.length / 9));
        for (const [i, r] of points.entries()) {
          if ((i % stride === 0 && points.length - i > stride * 0.52) || i === points.length - 1)
            plot += line(x(r.level), 911, r.level + ' 级', 19, muted, 500, 'middle');
          if (points.length < 24 || r.mark || i === 0 || i === points.length - 1)
            plot += `<circle cx="${x(r.level)}" cy="${y(r.value)}" r="7" stroke="white" stroke-width="3" fill="${teal}"/>`;
        }
        plot +=
          line(110, 1007, first + '–' + last + ' 级', 23, ink, 600) +
          line(540, 1007, '最低 ' + lo, 23, teal, 600) +
          line(980, 1007, '最高 ' + hi, 23, teal, 600);
        if (points.length !== v.rows.length)
          plot += line(1673, 1007, '部分等级无可用数值', 21, blue, 600, 'end');
        yield { title: v.name, section: kind, body: plot };
      }
      const cols = [
        ['等级', 11],
        ['数值', 25],
        ['说明', 33],
        ...(kind === '等级体系' && b.effects ? [['升级奖励', 25]] : [])
      ];
      const list = rows.map((r) => [
        String(r.level),
        String(r.value ?? '—') + (r.unit || ''),
        [r.rule, r.note].filter(Boolean).join('\n'),
        ...(cols.length === 4 ? [r.result || '—'] : [])
      ]);
      yield* detailPages(b, v.name, kind + ' · 逐级明细', cols, list);
    }
  }
  function* plates(b) {
    const pages = [];
    const nums = new Map(
      b.groups.flatMap((g) => g.nodes).map((n, i) => [n.id, '#' + String(i + 1).padStart(2, '0')])
    );
    function* generate() {
      for (const g of b.groups) {
        for (const nodes of arrange(g, nums))
          yield {
            title: g.name,
            section: '依赖关系 · ' + g.nodes.length + ' 项',
            body: diagram(b, nodes, nums)
          };
        if (b.density !== 'compact' || b.notes) yield* itemDetails(b, g, nums);
      }
      yield* plots(b, b.tracks, '等级体系');
      yield* plots(b, b.curves, '成长曲线');
      const rows = b.extras
        .filter(
          (r) =>
            b.density !== 'compact' || !pages.length || ['检查', '走查报告', '已存走查'].includes(r.section)
        )
        .map((r) => [r.section, r.name, r.rule, ...(b.notes ? [r.note] : [])]);
      if (b.notes)
        for (const g of [...b.groups, ...b.tracks, ...b.curves, ...b.groups.flatMap((x) => x.zones)])
          if (g.note) rows.push(['备注', g.name, '', g.note]);
      for (const s of b.notices) rows.push(['提示', '', s, ...(b.notes ? [''] : [])]);
      if (!pages.length && !rows.length)
        rows.push(['范围', b.scope, '没有可展示的成长项或等级', ...(b.notes ? [''] : [])]);
      yield* detailPages(
        b,
        b.title,
        '规则与报告',
        [['类别', 13], ['名称', 20], ['说明', 44], ...(b.notes ? [['备注', 24]] : [])],
        rows
      );
    }
    for (const page of generate()) {
      pages.push(page);
      P.check(pages.length <= 500, '图纸超过 500 页，请缩小范围、折叠等级或改用数据表');
      yield { step: '排版第 ' + pages.length + ' 页', count: pages.length, size: pages.length + 1 };
    }
    const footer = b.legend ? short(b.legend, 59) : '';
    return pages.map(
      ({ title, section, body }, i) =>
        '<g font-family="system-ui, PingFang SC, Microsoft YaHei, sans-serif">' +
        rect(0, 0, 1800, 1200, paper) +
        rect(66, 55, 7, 81, teal) +
        line(96, 79, short(b.title, 32) + '　 /　' + section, 21, teal, 600) +
        line(96, 135, short(title, 30), 41, ink, 700) +
        line(1734, 128, short(b.scope, 16), 22, muted, 500, 'end') +
        body +
        rect(66, 1118, 1668, 2, edge) +
        line(66, 1162, footer, 19, muted) +
        line(1734, 1162, '成长与解锁     /     ' + (i + 1) + ' · ' + pages.length, 20, muted, 600, 'end') +
        '</g>'
    );
  }
  P.growthPlates = plates;
})();
