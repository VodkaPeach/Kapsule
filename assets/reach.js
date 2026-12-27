'use strict';
(() => {
  const { ui, button, choice, number, touch: T, update, rect, circle } = K;
  const presets = ['左手单手', '右手单手', '双手双指', '双手三指', '双手四指', '自定义'];
  const defaults = {
    mode: '双手双指',
    left: 16,
    right: 84,
    y: 83,
    radius: 150,
    stretch: 260,
    thumb: 32,
    count: 2,
    px: 35,
    py: 28,
    pw: 30,
    ph: 40
  };
  const grip = (c) => ({ ...defaults, ...c.scheme.grip });
  function hands(c) {
    const d = T.screen(c),
      g = grip(c);
    const count = [1, 1, 2, 3, 4, g.count][presets.indexOf(g.mode)];
    const refs = [
      ['左拇指', g.left, g.y],
      ['右拇指', g.right, g.y],
      ['左食指', g.left, 10],
      ['右食指', g.right, 10]
    ];
    if (g.mode === '右手单手') refs.shift();
    return refs.slice(0, count).map(([name, x, y]) => ({ name, x: (x * d.w) / 100, y: (y * d.h) / 100 }));
  }
  function box(x, y, w, h) {
    return [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h]
    ];
  }
  function polygon(n, d) {
    if (T.gesture(n)) {
      const z = n.start || (n.type === '全屏手势' ? '全屏' : '控件内');
      if (z === '全屏' || z === '排除其他控件') return box(0, 0, d.w, d.h);
      if (z.endsWith('半屏')) return box(z === '左半屏' ? 0 : d.w / 2, 0, d.w / 2, d.h);
      if (z === '多边形') return n.startPoints.split(/\s+/).map((v) => v.split(',').map(Number));
      if (z === '矩形') return box(...n.startRect);
      if (z === '圆形') {
        const [x, y, w, h] = n.startRect;
        n = { ...n, x: x + w / 2, y: y + h / 2, angle: 0, dx: 0, dy: 0, hitW: w, hitH: w, type: '圆形' };
      }
    }
    const angle = (n.angle * Math.PI) / 180,
      cs = Math.cos(angle),
      sn = Math.sin(angle);
    const w = n.hitW,
      h = n.hitH;
    const shape =
      n.type === '圆形'
        ? Array.from({ length: 48 }, (_, i) => [
            (w / 2) * Math.cos((i * Math.PI) / 24),
            (h / 2) * Math.sin((i * Math.PI) / 24)
          ])
        : box(-w / 2, -h / 2, w, h);
    return shape.map(([a, b]) => [
      n.x + (a + n.dx) * cs - (b + n.dy) * sn,
      n.y + (a + n.dx) * sn + (b + n.dy) * cs
    ]);
  }
  const cross = ([x, y], [a, b], [u, v]) => (a - x) * (v - y) - (b - y) * (u - x);
  function inside([x, y], poly) {
    let yes = false;
    poly.forEach(([a, b], i) => {
      const [u, v] = poly[(i + 1) % poly.length];
      if (b > y !== v > y && x < ((u - a) * (y - b)) / (v - b) + a) yes = !yes;
    });
    return yes;
  }
  function intersects(a, b) {
    const next = (list, i) => list[(i + 1) % list.length];
    return (
      a.some((v) => inside(v, b)) ||
      b.some((v) => inside(v, a)) ||
      a.some((v, i) =>
        b.some((w, j) => {
          const u = next(a, i),
            z = next(b, j);
          return cross(v, u, w) * cross(v, u, z) < 0 && cross(w, z, v) * cross(w, z, u) < 0;
        })
      )
    );
  }
  const label = (c, n) => K.label(c, 'touch', n.id);
  function metrics(c, projected = T.nodes(c).map((n) => T.project(n, T.screen(c), false, c))) {
    const d = T.screen(c),
      g = grip(c),
      refs = hands(c);
    const protect = box((g.px * d.w) / 100, (g.py * d.h) / 100, (g.pw * d.w) / 100, (g.ph * d.h) / 100);
    const list = projected
      .filter((n) => !n.hud && !n.hidden)
      .map((v) => {
        const points = polygon(v, d);
        const closest = refs
          .map((h) => ({ ...h, distance: Math.round(Math.hypot(v.x - h.x, v.y - h.y)) }))
          .sort((a, b) => a.distance - b.distance)[0];
        const reach =
          closest.distance <= g.radius ? '舒适' : closest.distance <= g.stretch ? '伸展' : '超出触达';
        const unsafe = points.some(
          ([x, y]) => x < d.left || y < d.top || x > d.w - d.right || y > d.h - d.bottom
        );
        return { v, points, closest, reach, unsafe, protected: intersects(points, protect), overlaps: [] };
      });
    for (const [i, a] of list.entries())
      for (const b of list.slice(i + 1)) {
        if (
          (a.v.start === '排除其他控件' && !T.gesture(b.v)) ||
          (b.v.start === '排除其他控件' && !T.gesture(a.v))
        )
          continue;
        if (intersects(a.points, b.points)) {
          a.overlaps.push(b.v.id);
          b.overlaps.push(a.v.id);
        }
      }
    const density = (list.length * 100000) / (d.w * d.h);
    const cover = Math.min(100, (list.length * Math.PI * g.thumb * g.thumb * 100) / (d.w * d.h));
    return { list, density, cover, protect };
  }
  const overlay = T.overlay;
  T.overlay = (c, all, d) => {
    const s = c.settings;
    let out = overlay(c, all, d);
    if (!s.reach && !s.occlusion && !s.protect && !s.overlap) return out;
    const ctx = { ...c, scheme: { ...c.scheme, screen: d } },
      g = grip(ctx),
      m = metrics(ctx, all);
    if (s.reach)
      for (const h of hands(ctx)) {
        out +=
          '<g stroke="#d97706" fill="#f59e0b14">' +
          circle(h.x, h.y, g.stretch) +
          '</g><g stroke="#059669" fill="#10b98125">' +
          circle(h.x, h.y, g.radius) +
          '</g>';
      }
    if (s.protect) out += '<polygon stroke="#e11d48" fill="#e11d481a" points="' + m.protect.join(' ') + '"/>';
    for (const r of m.list) {
      if (s.occlusion)
        out += '<g stroke="#64748b" fill="#0f172a55">' + circle(r.v.x, r.v.y, g.thumb) + '</g>';
      if (s.overlap && r.overlaps.length)
        out += '<polygon stroke="#ef4444" fill="#ef444434" points="' + r.points.join(' ') + '"/>';
    }
    return (
      '<svg width="' +
      d.w +
      '" height="' +
      d.h +
      '" overflow="hidden" pointer-events="none">' +
      out +
      '</svg>'
    );
  };
  K.extensions.push((c, report) => {
    const list = metrics(c).list;
    for (const [i, r] of list.entries()) {
      const id =
        c.rows.find((b) => b.platform === 'touch' && b.keys.some((k) => T.keys(r.v).includes(k)))
          ?.targets[0] || '';
      const warn = (msg, hint, key) =>
        report('警告', label(c, r.v) + ' · ' + msg, hint, 'touch', id, r.v.id, key);
      for (const other of r.overlaps)
        if (list.slice(i + 1).some((a) => a.v.id === other))
          warn('触控范围重叠', '检查与 ' + K.label(c, 'touch', other) + ' 的偏移和大小', other);
      if (r.unsafe) warn('超出安全区', '调整安全边距或锚点');
      if (r.reach === '超出触达' && !T.gesture(r.v)) warn('超出触达', '检查握持参考或移动控件');
      if (r.protected && c.scheme.grip?.protect) warn('占用画面保护区', '核对 HUD 与关键画面');
    }
  });
  const layers = {
    reach: '触达',
    occlusion: '手指遮挡',
    safe: '安全区',
    hit: '触控范围',
    overlap: '重叠',
    protect: '画面保护区'
  };
  K.actions.grip = () => {
    const c = K.ctx,
      g = grip(c);
    const fields = {
      left: '左侧中心 X %',
      right: '右侧中心 X %',
      y: '拇指中心 Y %',
      radius: '舒适半径',
      stretch: '伸展半径',
      thumb: '指腹半径',
      count: '自定义指数量',
      px: '保护区 X %',
      py: '保护区 Y %',
      pw: '宽度 %',
      ph: '高度 %'
    };
    const f = K.form(
      '握持与触达 · 设计参考',
      choice('mode', '握持', presets, g.mode) +
        '<div class="form-grid">' +
        Object.entries(fields)
          .map(([k, v]) => number(k, v, g[k], k === 'count' ? 1 : 0, 1))
          .join('') +
        '</div>' +
        '<label><input type="checkbox" name="protect" ' +
        (g.protect ? 'checked' : '') +
        '> 检查画面保护区</label>',
      (v) => {
        if (+v.radius > +v.stretch) return '舒适半径不能大于伸展半径';
        for (const k in fields) g[k] = +v[k];
        update(() => {
          c.scheme.grip = { ...g, mode: v.mode, protect: !!v.protect };
        });
      }
    );
    for (const k in fields) {
      f.elements[k].required = true;
      if (fields[k].includes('%')) f.elements[k].max = 100;
    }
    f.elements.count.max = 4;
  };
  K.panels.push((c) => {
    if (ui.view !== 'touch') return;
    const m = metrics(c),
      g = grip(c);
    const selected = m.list.find((r) => T.keys(r.v).includes(ui.key));
    K.$('#resource-detail').insertAdjacentHTML(
      'beforeend',
      '<section><h3>握持参考 · ' +
        g.mode +
        '</h3>' +
        button('grip', '编辑握持') +
        '<div class="map-row">' +
        Object.entries(layers)
          .map(([k, name]) => button('toggleGuide', (ui[k] ? '✓ ' : '') + name, k))
          .join('') +
        '</div>' +
        '<p>每十万平方单位 ' +
        m.density.toFixed(1) +
        ' 个控件 · 指腹遮挡估计上限 ' +
        m.cover.toFixed(1) +
        '%</p>' +
        (selected
          ? '<p>' +
            selected.closest.name +
            ' · 距离 ' +
            selected.closest.distance +
            ' · ' +
            selected.reach +
            ' · 重叠 ' +
            selected.overlaps.length +
            '</p>'
          : '') +
        '<small>设计参考，绿色为舒适区，橙色为伸展区。遮挡按各控件指腹面积相加。</small></section>'
    );
  });
  Object.assign(T, { grip, hands, metrics, polygon, intersects });
})();
