'use strict';
(() => {
  const B = window.SB;
  const themes = {
    light: {
      bg: '#f7f9fc',
      paper: '#ffffff',
      ink: '#14273c',
      sub: '#475f76',
      line: '#c6d4e3',
      edge: '#5b738e',
      accent: '#155ac6',
      tint: '#e9f2ff',
      ok: '#086454',
      warm: '#9a4812',
      soft: '#fff3d7'
    },
    dark: {
      bg: '#111924',
      paper: '#1a2534',
      ink: '#ecf2fb',
      sub: '#b7c8da',
      line: '#3d526a',
      edge: '#8faaca',
      accent: '#8abaff',
      tint: '#1f385b',
      ok: '#6edabe',
      warm: '#ffbd80',
      soft: '#3a3020'
    }
  };
  const esc = (s) => K.esc(String(s ?? '').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, ''));
  const fixed = (n) => Math.round(n * 100) / 100;
  const measure = (c) =>
    /[^\x00-\x7f]/.test(c) ? 1 : /[ .,:iIl1]/.test(c) ? 0.34 : /[WMmw@]/.test(c) ? 0.86 : 0.59;
  function wrap(str, width) {
    const lines = [];
    let line = '',
      n = 0;
    for (const c of String(str ?? '')) {
      if (n + measure(c) > width || c === '\n') {
        lines.push(line);
        n = 0;
        line = '';
      }
      if (c === '\n' || c === '\r') continue;
      line += c;
      n += measure(c);
    }
    lines.push(line);
    return lines;
  }
  const fit = (s, w, sz) => {
    const rows = wrap(s, Math.max(1, w / sz - 0.3));
    return rows.length > 1 ? [...rows[0]].slice(0, -1).join('') + '…' : rows[0];
  };
  const text = (x, y, s, sz, color, weight = 450, anchor = 'start', width = Infinity) =>
    '<text x="' +
    fixed(x) +
    '" y="' +
    fixed(y) +
    '" font-size="' +
    sz +
    '" fill="' +
    color +
    '" font-weight="' +
    weight +
    '" text-anchor="' +
    anchor +
    '">' +
    esc(fit(s, width, sz)) +
    '</text>';
  const rect = (x, y, w, h, fill, stroke = 'none', r = 0, sw = 1) =>
    '<rect x="' +
    fixed(x) +
    '" y="' +
    fixed(y) +
    '" width="' +
    fixed(w) +
    '" height="' +
    fixed(h) +
    '" rx="' +
    r +
    '" fill="' +
    fill +
    '" stroke="' +
    stroke +
    '" stroke-width="' +
    sw +
    '"/>';
  const path = (points, stroke, sw = 1.8, dash = '') =>
    '<polyline fill="none" stroke-linejoin="round" stroke-linecap="round" stroke="' +
    stroke +
    '" stroke-width="' +
    sw +
    '" ' +
    (dash ? 'stroke-dasharray="' + dash + '" ' : '') +
    'points="' +
    points.map(([x, y]) => fixed(x) + ',' + fixed(y)).join(' ') +
    '"/>';
  function arrow(points, stroke, dash = '') {
    const [x, y] = points.at(-1),
      p = points.findLast((a) => a[0] !== x || a[1] !== y);
    if (!p) return '';
    const angle = (Math.atan2(y - p[1], x - p[0]) * 180) / Math.PI;
    return (
      path(points, stroke, 1.8, dash) +
      '<path transform="translate(' +
      fixed(x) +
      ' ' +
      fixed(y) +
      ') rotate(' +
      fixed(angle) +
      ')" d="M0 0 -10 -4 -8 0 -10 4 Z" fill="' +
      stroke +
      '"/>'
    );
  }
  const clickable = (k, id, label, body) =>
    '<g data-kind="' +
    esc(k) +
    '" data-id="' +
    esc(id) +
    '" tabindex="0" role="button" aria-label="' +
    esc(label) +
    '"><title>' +
    esc(label) +
    '</title>' +
    body +
    '</g>';
  function states(a, m, t) {
    const d = a.behavior,
      sc = B.scene(d, m.id);
    sc.caps = B.byId(a.items);
    sc.charts = B.byId(d.machines);
    sc.marks = sc.marks.map((r) => ({ ...r, collapsed: false }));
    sc.states = sc.states.map((r) => ({ ...r, expanded: false }));
    const g = B.geometry(sc, { showNotes: true, density: 'normal', labels: 'trigger' });
    const marks = g.marks.map(
      ({ x, y, w, h, m }) =>
        '<g>' +
        rect(x, y, w, h, m.kind === 'note' ? t.soft : t.tint, t.line, 10) +
        text(x + 12, y + 20, m.text || m.name, 12, t.sub, 500, 'start', w - 24) +
        '</g>'
    );
    const lines = g.lines.map(({ t: edge, points: p, label, box }) => {
      const color = edge.draft ? t.warm : t.edge;
      const title = label + ' · ' + B.condition(sc, edge) + ' · 优先级 ' + (edge.priority ?? 50);
      const head = box
        ? rect(box.x, box.y, box.w, box.h, t.paper, t.line, 6) +
          text(box.x + box.w / 2, box.y + 16, label, 12, t.ink, 550, 'middle', box.w - 6)
        : '';
      return clickable(
        'transitions',
        edge.id,
        title,
        path(p, 'transparent', 14) + arrow(p, color, edge.draft ? '5 5' : '') + head
      );
    });
    const nodes = g.nodes.map(({ n, x, y, w, h, steps }) => {
      const root = m.initialId === n.id;
      const label = root
        ? '初始状态'
        : n.final
          ? '结束状态'
          : n.draft
            ? '待完善'
            : n.child
              ? '子状态'
              : n.linkId
                ? '关联图表'
                : '状态';
      const color = root ? t.accent : n.draft ? t.warm : n.final ? t.ok : t.sub;
      const caption = steps[0]
        ? B.stepLabel(sc, steps[0])
        : n.description || (sc.outgoing.get(n.id) || []).length + ' 条转换';
      const detail = n.notes || n.description || steps.map((v) => B.stepLabel(sc, v)).join('、');
      const note = a.density === 'detail' ? detail : '';
      return clickable(
        'states',
        n.id,
        n.name + (detail ? ' · ' + detail : ''),
        rect(x, y, w, h, root ? t.tint : t.paper, root ? t.accent : t.line, 10, root ? 2 : 1.4) +
          text(x + 14, y + 21, label, 11, color, 650) +
          text(x + w - 13, y + 21, (sc.outgoing.get(n.id) || []).length + ' →', 11, t.sub, 550, 'end') +
          text(x + 14, y + 49, n.name, 18, t.ink, 680, 'start', w - 25) +
          (a.density === 'small'
            ? ''
            : text(x + 14, y + (note ? 70 : 78), caption, 12, t.sub, 480, 'start', w - 26)) +
          (note ? text(x + 14, y + 87, note, 11, t.sub, 450, 'start', w - 26) : '')
      );
    });
    return {
      box: g.box,
      body: [...marks, ...lines, ...nodes].join(''),
      caption: g.nodes.length + ' 个状态 · ' + g.lines.length + ' 条转换'
    };
  }
  function tree(a, m, t) {
    const d = { ...a.behavior, behaviorNodes: a.behavior.behaviorNodes.map((r) => ({ ...r, folded: false })) };
    const { ordered, positions } = B.treeLayout(d, m);
    const w = 172,
      h = 75,
      edges = [],
      nodes = [],
      boxes = [];
    for (const { n } of ordered) {
      const { x, y } = positions.get(n.id),
        parent = positions.get(n.parentId);
      boxes.push({ x, y, w, h });
      if (parent) {
        const points =
          m.direction === 'right'
            ? [
                [parent.x + w, parent.y + h / 2],
                [parent.x + w + 24, parent.y + h / 2],
                [parent.x + w + 24, y + h / 2],
                [x, y + h / 2]
              ]
            : [
                [parent.x + w / 2, parent.y + h],
                [parent.x + w / 2, parent.y + h + 17],
                [x + w / 2, parent.y + h + 17],
                [x + w / 2, y]
              ];
        edges.push(arrow(points, t.edge));
      }
      const type = B.palette[n.nodeType] || [n.nodeType];
      nodes.push(
        clickable(
          'behaviorNodes',
          n.id,
          n.name + ' · ' + type[0],
          rect(x, y, w, h, parent ? t.paper : t.tint, parent ? t.line : t.accent, 8, 1.5) +
            text(x + 12, y + 21, (n.order ?? 1) + ' · ' + type[0], 12, t.accent, 650, 'start', w - 22) +
            text(x + 12, y + 43, n.name, 15, t.ink, 650, 'start', w - 22) +
            (a.density === 'small'
              ? ''
              : text(x + 12, y + 62, n.formula || n.expression || type[2], 11, t.sub, 450, 'start', w - 22))
        )
      );
    }
    return {
      body: edges.join('') + nodes.join(''),
      box: B.bounds(boxes),
      caption: ordered.length + ' 个节点 · 标号为同级执行次序'
    };
  }
  function rules(a, m, t) {
    const { rows, columns, read } = B.tableView(a.behavior, m, a.items);
    const w = 190,
      cell = a.density === 'detail' ? 310 : 262,
      h = a.density === 'detail' ? 78 : 54;
    const body = [rect(0, 0, w, h, t.tint, t.line), text(14, 30, '匹配顺序', 15, t.accent, 650)];
    columns.forEach((c, i) => {
      const x = w + cell * i;
      body.push(
        clickable(
          'behaviorColumns',
          c.id,
          c.name,
          rect(x, 0, cell, h, t.tint, t.line) +
            text(x + 14, 21, c.role === 'in' ? '条件' : '输出', 12, c.role === 'in' ? t.accent : t.ok, 600) +
            text(x + 14, 42, c.name, 15, t.ink, 650, 'start', cell - 24)
        )
      );
    });
    rows.forEach((r, i) => {
      const y = h * (i + 1),
        bg = r.fallback ? t.soft : i % 2 ? t.bg : t.paper;
      let row =
        rect(0, y, w, h, bg, t.line) +
        text(
          12,
          y + h / 2 + 5,
          (r.enabled === false ? '已停用' : r.fallback ? '默认' : (r.order ?? i + 1)) + ' · ' + r.name,
          14,
          t.ink,
          600,
          'start',
          w - 22
        );
      columns.forEach((c, j) => {
        const x = w + j * cell,
          lines = wrap(read(r, c), (cell - 26) / 14),
          max = h > 60 ? 3 : 2;
        const start = y + h / 2 - (Math.min(max, lines.length) - 1) * 9 + 5;
        row +=
          rect(x, y, cell, h, bg, t.line) +
          lines
            .slice(0, max)
            .map((line, k) =>
              text(
                x + 12,
                start + 18 * k,
                line + (k === max - 1 && lines.length > max ? '…' : ''),
                14,
                c.role === 'in' ? t.ink : t.ok,
                500,
                'start',
                cell - 20
              )
            )
            .join('');
      });
      body.push(clickable('behaviorRows', r.id, r.name, row));
    });
    return {
      body: body.join(''),
      box: { x: 0, y: 0, w: w + cell * columns.length, h: h * (rows.length + 1) },
      caption: B.ruleModes[m.policy || 'first'] + ' · ' + rows.length + ' 行 · ' + columns.length + ' 列'
    };
  }
  function sequence(a, m, t) {
    const { actors, rows } = B.timeline(a.behavior, m.id);
    const interval = a.density === 'small' ? 51 : 72,
      gap = 250,
      offset = 230,
      h = 88 + interval * rows.length;
    const w = Math.max(480, offset + gap * Math.max(0, actors.length - 1) + 165);
    const pos = new Map(),
      body = [];
    actors.forEach((r, i) => {
      const x = offset + gap * i;
      pos.set(r.id, x);
      body.push(
        path(
          [
            [x, 52],
            [x, h]
          ],
          t.edge,
          1.4,
          '5 5'
        ),
        clickable(
          'behaviorActors',
          r.id,
          r.name,
          rect(x - 80, 0, 160, 52, t.tint, t.line, 8) + text(x, 31, r.name, 15, t.ink, 650, 'middle', 148)
        )
      );
    });
    rows.forEach((r, i) => {
      const y = 105 + interval * i,
        x = pos.get(r.fromId),
        to = pos.get(r.toId);
      const start = m.timing === 'exact' ? r.start + ' 秒' : '第 ' + (i + 1) + ' 步';
      let line = text(0, y - 6, start, 14, t.sub, 600, 'start', 112);
      const label =
        (r.name || B.messageTypes[r.kind]) + (r.end > r.start ? ' · ' + B.seconds(r.end - r.start) + ' 秒' : '');
      if (x != null && to != null && x !== to)
        line +=
          arrow(
            [
              [x, y],
              [to, y]
            ],
            t.accent,
            r.kind === 'return' ? '6 4' : ''
          ) +
          rect((x + to) / 2 - 105, y - 26, 210, 22, t.bg) +
          text((x + to) / 2, y - 10, label, 14, t.ink, 550, 'middle', 205);
      else if (x != null && x === to)
        line +=
          arrow(
            [
              [x, y - 15],
              [x + 40, y - 15],
              [x + 40, y + 4],
              [x, y + 4]
            ],
            t.accent
          ) + text(x + 47, y - 4, label, 13, t.ink, 550, 'start', 109);
      else
        line +=
          rect(125, y - 28, w - 132, 40, t.soft, t.line, 6) +
          text(141, y - 3, (B.messageTypes[r.kind] || '区段') + ' · ' + label, 14, t.warm, 600, 'start', w - 164);
      body.push(clickable('behaviorMessages', r.id, label, line));
    });
    return {
      body: body.join(''),
      box: { x: 0, y: 0, w, h },
      caption:
        (m.timing === 'exact' ? '精确时序' : '执行次序') +
        ' · ' +
        actors.length +
        ' 位参与者 · ' +
        rows.length +
        ' 条消息'
    };
  }
  function diagram(a, m) {
    const t = themes[a.theme],
      kind = B.chartType(m);
    const g = { state: states, tree, rules, sequence }[kind](a, m, t);
    const box = g.box;
    if (!g.body) g.body = text(10, 40, '尚未添加内容', 16, t.sub);
    const b = { x: box.x - 24, y: box.y - 24, w: Math.max(box.w, 180) + 48, h: Math.max(box.h, 64) + 48 };
    return {
      id: m.id,
      planId: m.planId,
      name: m.name,
      kind,
      type: B.chartNames[kind],
      caption: g.caption,
      box: b,
      body: g.body
    };
  }
  Object.assign(B, { diagram, plate: { themes, wrap, text, rect, path, esc } });
})();
