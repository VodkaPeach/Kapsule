'use strict';
(() => {
  const B = window.SB;
  const inside = (r, x, y, pad = 0) =>
    x >= r.x - pad && y >= r.y - pad && x <= r.x + r.w + pad && y <= r.y + r.h + pad;
  const intersects = (a, b, pad = 0) =>
    a.x + a.w + pad > b.x && a.y + a.h + pad > b.y && b.x + b.w + pad > a.x && b.y + b.h + pad > a.y;
  const center = (r) => [r.x + r.w / 2, r.y + r.h / 2];
  function bounds(list) {
    let x = Infinity,
      y = Infinity,
      x1 = -Infinity,
      y1 = -Infinity;
    for (const r of list) {
      x = Math.min(x, r.x);
      y = Math.min(y, r.y);
      x1 = Math.max(x1, r.x + (r.w || 0));
      y1 = Math.max(y1, r.y + (r.h || 0));
    }
    return list.length ? { x, y, w: x1 - x, h: y1 - y } : { x: 0, y: 0, w: 180, h: 100 };
  }
  function distance([x, y], [a, b], [c, d]) {
    const u = c - a,
      v = d - b,
      t = Math.min(1, Math.max(0, ((x - a) * u + (y - b) * v) / (u * u + v * v || 1)));
    return Math.hypot(x - a - t * u, y - b - t * v);
  }
  function side(r, p) {
    const [x, y] = center(r),
      dx = p[0] - x,
      dy = p[1] - y;
    if (Math.abs(dx / r.w) >= Math.abs(dy / r.h)) return [x + ((dx >= 0 ? 1 : -1) * r.w) / 2, y];
    return [x, y + ((dy >= 0 ? 1 : -1) * r.h) / 2];
  }
  const ports = (r) => [
    [r.x, r.y + r.h / 2],
    [r.x + r.w, r.y + r.h / 2],
    [r.x + r.w / 2, r.y],
    [r.x + r.w / 2, r.y + r.h]
  ];
  function freeTrack(points, a, b, others) {
    for (let i = 1; i < points.length; i++) {
      const [x, y] = points[i - 1],
        [u, v] = points[i];
      const box = { x: Math.min(x, u), y: Math.min(y, v), w: Math.abs(u - x), h: Math.abs(v - y) };
      if (others.some((r) => r !== a && r !== b && intersects(box, r, 10))) return false;
    }
    return true;
  }
  function route(a, b, t, lane, others) {
    const p = center(a),
      q = center(b);
    if (t.bends?.length) return [side(a, t.bends[0]), ...t.bends, side(b, t.bends.at(-1))];
    const [x, y] = p,
      [u, v] = q;
    if (t.from === t.to) {
      const size = Math.max(26, 50 + Math.abs(lane) + (t.curve || 0)),
        right = a.x + a.w;
      return [
        [right, y],
        [right + size, y],
        [right + size, a.y - size],
        [x, a.y - size],
        [x, a.y]
      ];
    }
    const horizontal = Math.abs(x - u) >= Math.abs(y - v);
    const offset = lane + (t.curve || 0);
    if (offset) {
      const mid = horizontal ? [(x + u) / 2, (y + v) / 2 + offset] : [(x + u) / 2 + offset, (y + v) / 2];
      return [side(a, mid), mid, side(b, mid)];
    }
    const from = side(a, q),
      to = side(b, p);
    // A straight line is preferred. Route outside intervening nodes on the occupied row or column.
    const block = [];
    for (const r of others) {
      if (r === a || r === b) continue;
      if (
        horizontal &&
        Math.abs(y - v) < 32 &&
        r.x > Math.min(x, u) &&
        r.x + r.w < Math.max(x, u) &&
        r.y - 8 < y &&
        r.y + r.h + 8 > y
      )
        block.push(r);
      else if (
        !horizontal &&
        Math.abs(x - u) < 32 &&
        r.y > Math.min(y, v) &&
        r.y + r.h < Math.max(y, v) &&
        r.x - 8 < x &&
        r.x + r.w + 8 > x
      )
        block.push(r);
    }
    if (block.length) {
      const all = bounds([a, b, ...block]);
      if (horizontal) {
        const track = u >= x ? all.y - 50 : all.y + all.h + 50;
        return [side(a, [x, track]), [x, track], [u, track], side(b, [u, track])];
      }
      const track = v >= y ? all.x + all.w + 60 : all.x - 60;
      return [side(a, [track, y]), [track, y], [track, v], side(b, [track, v])];
    }
    if (Math.abs(x - u) > 20 && Math.abs(y - v) > 20) {
      // A free corner can still lead a segment through an intervening node. Test both legs.
      const corners = [
        [x, v],
        [u, y]
      ];
      if (!horizontal) corners.reverse();
      for (const corner of corners)
        if (!inside(a, ...corner, 10) && !inside(b, ...corner, 10)) {
          const path = [side(a, corner), corner, side(b, corner)];
          if (freeTrack(path, a, b, others)) return path;
        }
      const tracks = [
        [
          [x, Math.min(a.y, b.y) - 48],
          [u, Math.min(a.y, b.y) - 48]
        ],
        [
          [x, Math.max(a.y + a.h, b.y + b.h) + 48],
          [u, Math.max(a.y + a.h, b.y + b.h) + 48]
        ],
        [
          [Math.min(a.x, b.x) - 48, y],
          [Math.min(a.x, b.x) - 48, v]
        ],
        [
          [Math.max(a.x + a.w, b.x + b.w) + 48, y],
          [Math.max(a.x + a.w, b.x + b.w) + 48, v]
        ]
      ];
      for (const [first, last] of tracks) {
        const path = [side(a, first), first, last, side(b, last)];
        if (freeTrack(path, a, b, others)) return path;
      }
    }
    return [from, to];
  }
  function labelBox(points, label, occupied) {
    const segments = points
      .slice(1)
      .map((p, i) => ({ p, q: points[i], length: Math.hypot(p[0] - points[i][0], p[1] - points[i][1]) }))
      .sort((a, b) => b.length - a.length);
    const w = Math.min(166, 18 + [...label].reduce((n, c) => n + (c.charCodeAt(0) < 128 ? 7 : 12), 0)),
      h = 24;
    let first;
    for (const { p, q } of segments) {
      const horizontal = Math.abs(p[0] - q[0]) > Math.abs(p[1] - q[1]);
      for (const s of [0, -1, 1, -2, 2]) {
        const r = {
          x: (p[0] + q[0] - w) / 2 + (horizontal ? 0 : s * (w / 2 + 8)),
          y: (p[1] + q[1] - h) / 2 + (horizontal ? s * 28 : 0),
          w,
          h
        };
        first ??= r;
        if (!occupied.some((o) => intersects(o, r, 3))) return r;
      }
    }
    return first;
  }
  function stepLabel(sc, a) {
    const input = sc.inputMap.get(a.inputId);
    if (a.kind === 'call')
      return (
        '调用 · ' + (sc.charts?.get(a.targetId)?.name || B.find(sc.design.machines, a.targetId)?.name || '未指定')
      );
    if (a.kind === 'emit') return '发出 · ' + (input?.name || '未指定事件');
    if (a.kind === 'set') return (input?.name || '未指定参数') + ' ← ' + (a.expression || B.fmt(a.value));
    if (a.kind && a.kind !== 'describe')
      return [
        B.motions[a.travel] || B.operations[a.kind],
        input?.name,
        a.seconds != null ? a.seconds + ' 秒' : '',
        a.text
      ]
        .filter(Boolean)
        .join(' · ');
    return sc.caps?.get(a.capsuleId)?.title || a.capsuleRef?.name || a.text || '待完善';
  }
  function details(sc, n, steps, ui) {
    const lines = steps.map((a) => B.phases[a.when] + ' · ' + stepLabel(sc, a));
    if (n.description) lines.push(n.description);
    if (n.notes && ui.showNotes) lines.push('备注 · ' + n.notes);
    if (n.linkId) lines.push((n.child ? '子状态 · ' : '子图 · ') + sc.charts?.get(n.linkId)?.name);
    if (n.child && !n.folded && sc.design)
      for (const r of sc.design.states.filter((a) => a.machineId === n.linkId)) lines.push('  ↳ ' + r.name);
    if (n.chartRef) lines.push('待解析 · ' + n.chartRef.name);
    for (const t of sc.outgoing.get(n.id) || []) {
      if (['timeout', 'delay'].includes(t.trigger)) lines.push(B.trigger(sc, t));
      if (t.condition === 'compare') lines.push('条件 · ' + B.condition(sc, t));
    }
    return lines.length ? lines : ['暂无步骤'];
  }
  function geometry(sc, ui, compact = false) {
    const hidden = new Set(
      sc.marks.filter((m) => m.kind === 'zone' && m.collapsed).flatMap((m) => m.members || [])
    );
    const nodes = [],
      rects = new Map(),
      lines = [],
      lanes = new Map();
    for (const n of sc.states) {
      if (hidden.has(n.id)) continue;
      const steps = sc.actions(n.id, 'enter').concat(sc.actions(n.id, 'during'), sc.actions(n.id, 'exit'));
      const mode = n.expanded ? 'detail' : compact ? 'small' : ui.density;
      const detail = mode === 'detail';
      const info = detail ? details(sc, n, steps, ui) : [];
      const r = {
        n,
        steps,
        info,
        mode,
        x: n.x,
        y: n.y,
        w: mode === 'small' ? 156 : 192,
        h: mode === 'small' ? 46 : detail ? Math.max(80, 48 + info.length * 21) : 100
      };
      nodes.push(r);
      rects.set(n.id, r);
    }
    for (const t of sc.transitions) {
      const key = JSON.stringify([t.from, t.to].sort());
      if (!lanes.has(key)) lanes.set(key, []);
      lanes.get(key).push(t);
    }
    const occupied = nodes.slice();
    for (const set of lanes.values())
      for (const [i, t] of set.entries()) {
        const a = rects.get(t.from),
          b = rects.get(t.to);
        if (!a || !b) continue;
        const lane = t.from === t.to ? i * 36 : (i - (set.length - 1) / 2) * 84;
        const points = route(a, b, t, lane, nodes);
        const label =
          ui.labels === 'none'
            ? ''
            : ui.labels === 'priority'
              ? '优先级 ' + (t.priority ?? 50)
              : ui.labels === 'condition'
                ? B.condition(sc, t)
                : ui.labels === 'steps'
                  ? sc
                      .actions(t.id, 'effect')
                      .map((a) => stepLabel(sc, a))
                      .join('、') || '无步骤'
                  : B.trigger(sc, t);
        const box = label ? labelBox(points, label, occupied) : null;
        if (box) occupied.push(box);
        const bound = bounds(points.map(([x, y]) => ({ x, y })).concat(box ? [box] : []));
        lines.push({ t, points, label, box, bound, lane });
      }
    const marks = sc.marks
      .filter((m) => m.kind !== 'bookmark' && (m.kind !== 'note' || ui.showNotes))
      .map((m) => ({ m, x: m.x, y: m.y, w: m.collapsed ? 190 : m.w || 210, h: m.collapsed ? 36 : m.h || 92 }));
    return { nodes, rects, lines, marks, box: bounds([...nodes, ...marks, ...lines.map((a) => a.bound)]) };
  }
  // While a pointer is down only its incident edges follow the moving selection.
  // Rebuild all collision-free routes and label positions once on commit.
  function moving(g, drag) {
    const rects = new Map(g.rects);
    const nodes = g.nodes.map((r) => {
      const pos = drag.get(r.n.id);
      if (!pos) return r;
      const moved = { ...r, x: pos.x, y: pos.y };
      rects.set(r.n.id, moved);
      return moved;
    });
    const lines = g.lines.map((r) => {
      const { t, label, lane } = r;
      const start = drag.get(t.from),
        end = drag.get(t.to);
      if (!start && !end) return r;
      const a = rects.get(t.from),
        b = rects.get(t.to);
      const from = g.rects.get(t.from);
      const bends =
        t.bends && start && end ? t.bends.map(([x, y]) => [x + a.x - from.x, y + a.y - from.y]) : t.bends;
      const points = route(a, b, { ...t, bends }, lane, nodes);
      const box = label ? labelBox(points, label, [a, b]) : null;
      return { ...r, points, box, bound: bounds(points.map(([x, y]) => ({ x, y })).concat(box ? [box] : [])) };
    });
    return { ...g, rects, nodes, lines };
  }
  function hit(g, p, z, touch = false) {
    const tolerance = (touch ? 13 : 7) / Math.max(z, 0.4);
    for (let i = g.nodes.length - 1; i >= 0; i--) {
      const r = g.nodes[i];
      if (!inside(r, ...p, tolerance)) continue;
      const port = ports(r).find((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= tolerance);
      if (port || inside(r, ...p)) return { kind: 'states', id: r.n.id, port, r };
    }
    for (let i = g.lines.length - 1; i >= 0; i--) {
      const r = g.lines[i];
      if (!inside(r.bound, ...p, tolerance)) continue;
      if (
        (r.box && inside(r.box, ...p)) ||
        r.points.slice(1).some((q, j) => distance(p, q, r.points[j]) < tolerance)
      )
        return { kind: 'transitions', id: r.t.id, r };
    }
    const mark = g.marks.find((r) => inside(r, ...p) && (r.m.kind === 'note' || p[1] < r.y + 33));
    return mark ? { kind: 'behaviorMarks', id: mark.m.id, r: mark } : null;
  }
  function previewFigure(c, svg) {
    const d = c.result.behavior,
      owner = B.owners(d);
    const a = c.changes.find((a) => a.after && B.collections.includes(a.k) && owner.chart(a.k, a.after));
    const chart = a ? owner.chart(a.k, a.after) : [...c.included.machines][0] || d.machines[0]?.id;
    if (!chart) return '';
    const sc = B.scene(d, chart),
      g = geometry(sc, { density: 'small', labels: 'none' }),
      box = g.box;
    return (
      '<p>' +
      K.esc(sc.machine.name) +
      ' · ' +
      sc.states.length +
      ' 个状态 · ' +
      sc.transitions.length +
      ' 条转换</p>' +
      svg(
        [box.x - 20, box.y - 20, box.w + 40, box.h + 40],
        g.lines
          .map(
            (r) =>
              '<polyline points="' +
              r.points.map((a) => a.join(',')).join(' ') +
              '" stroke="var(--ink-muted)" stroke-width="2" fill="none"/>'
          )
          .join('') +
          g.nodes
            .map(
              ({ x, y, w, h, n }) =>
                `<g transform="translate(${x},${y})"><rect width="${w}" height="${h}" rx="9" fill="var(--bg-panel)" stroke="var(--accent)" stroke-width="${n.id === sc.machine.initialId ? 3 : 1}"/><text x="${w / 2}" y="29" font-size="15" text-anchor="middle" fill="currentColor">${K.esc(B.short(n.name, 9))}</text></g>`
            )
            .join('')
      )
    );
  }
  Object.assign(B, {
    geometry,
    stepLabel,
    moving,
    hit,
    bounds,
    intersects,
    center,
    ports,
    inside,
    previewFigure
  });
})();
