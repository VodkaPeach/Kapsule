'use strict';
(() => {
  const B = window.SB,
    { ib, btn, primary, short } = B,
    { esc, $ } = K;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const iconCache = new Map();
  function glyph(ctx, key, x, y, color) {
    if (!iconCache.has(key)) {
      const html = window.LD.icon(key);
      iconCache.set(key, new Path2D(html.match(/<path d="([^"]+)"/)[1]));
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(0.74, 0.74);
    ctx.lineWidth = 1.9;
    ctx.strokeStyle = color;
    ctx.stroke(iconCache.get(key));
    ctx.restore();
  }
  function box(ctx, r, radius, fill, stroke, line = 1) {
    ctx.beginPath();
    ctx.roundRect(r.x, r.y, r.w, r.h, radius);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = line;
      ctx.stroke();
    }
  }
  function text(ctx, s, x, y, w, color, size = 12, weight = 400, align = 'left') {
    ctx.textAlign = align;
    ctx.font = weight + ' ' + size + 'px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
    ctx.fillStyle = color;
    let t = String(s || '');
    if (ctx.measureText(t).width > w) {
      let a = 0,
        b = t.length;
      while (a < b) {
        const n = Math.ceil((a + b) / 2);
        if (ctx.measureText(t.slice(0, n) + '…').width <= w) a = n;
        else b = n - 1;
      }
      t = t.slice(0, a) + '…';
    }
    ctx.fillText(t, x, y);
  }
  function line(ctx, points, color, width, arrow = false, dash = []) {
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (let i = 1; i < points.length - 1; i++)
      ctx.arcTo(
        ...points[i],
        ...points[i + 1],
        Math.min(10, Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]) / 3)
      );
    const [x, y] = points.at(-1);
    ctx.lineTo(x, y);
    ctx.setLineDash(dash);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.setLineDash([]);
    if (arrow) {
      const [a, b] = points.at(-2),
        angle = Math.atan2(y - b, x - a);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-10, -5);
      ctx.lineTo(-8, 0);
      ctx.lineTo(-10, 5);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.restore();
    }
  }
  function palette() {
    const c = getComputedStyle(document.documentElement),
      get = (k) => c.getPropertyValue('--' + k).trim();
    return {
      panel: get('bg-panel'),
      ink: get('ink-primary'),
      label: get('ink-secondary'),
      muted: get('ink-muted'),
      line: get('border-strong'),
      hair: get('border-subtle'),
      blue: get('accent'),
      green: get('success'),
      soft: get('accent-soft'),
      yellow: get('warning-ink'),
      red: get('danger'),
      base: get('bg-canvas'),
      wires: document.documentElement.dataset.theme === 'dark' ? '#8094b1' : '#8296b2'
    };
  }
  function node(ctx, e, r, p) {
    const { x, y, w, h, n, steps, mode } = r,
      { ui, sc } = e;
    const selected = ui.ids.has(n.id),
      live = ui.run?.at === n.id,
      initial = sc.machine.initialId === n.id;
    const focus = selected || ui.from === n.id,
      small = mode === 'small';
    const icon = n.final
      ? 'check'
      : initial
        ? 'route'
        : n.draft
          ? 'sliders'
          : (sc.outgoing.get(n.id) || []).some((t) => t.trigger === 'timeout')
            ? 'clock'
            : n.linkId
              ? 'layers'
              : 'point';
    const ink = n.draft ? p.yellow : n.final ? p.muted : initial ? p.green : icon === 'clock' ? p.yellow : p.blue;
    const accent = live ? p.green : focus ? p.blue : p.line;
    if (live || focus) box(ctx, { x: x - 3, y: y - 3, w: w + 6, h: h + 6 }, 14, accent + '20');
    box(ctx, r, 11, p.panel, accent, live || focus ? 2.4 : 1.25);
    if (e.pose().z < 0.34) return;
    const iy = y + (small ? 10 : 9);
    box(ctx, { x: x + 10, y: iy, w: 26, h: 26 }, 7, ink + '18');
    glyph(ctx, icon, x + 14, iy + 4, ink);
    const tag = live ? '当前' : n.final ? '结束' : initial ? '初始' : n.draft ? '草稿' : n.locked ? '锁定' : '';
    text(ctx, n.name, x + 44, iy + 13, w - (tag ? 99 : 55), p.ink, 15, 650);
    if (tag) {
      box(ctx, { x: x + w - 45, y: iy + 2, w: 35, h: 21 }, 5, (live ? p.green : ink) + '18');
      text(ctx, tag, x + w - 27.5, iy + 13, 30, live ? p.green : ink, 11, 600, 'center');
    }
    if (!small) {
      line(
        ctx,
        [
          [x + 12, y + 43],
          [x + w - 12, y + 43]
        ],
        p.hair,
        1
      );
      if (mode === 'detail') {
        r.info.forEach((s, i) => text(ctx, s, x + 12, y + 58 + i * 21, w - 24, p.label));
      } else {
        const summary = steps.map((a) => B.phases[a.when] + ' · ' + B.stepLabel(sc, a)).join(' / ');
        glyph(ctx, steps.length ? 'link' : 'list', x + 11, y + 47, p.muted);
        text(ctx, summary || n.description || '未添加步骤', x + 34, y + 57, w - 44, p.label, 12, 500);
        const linked = e.caps.get(n.capsuleId);
        text(
          ctx,
          linked
            ? '关联 · ' + linked.title
            : summary && n.description
              ? n.description
              : n.notes && ui.showNotes
                ? n.notes
                : (sc.outgoing.get(n.id)?.length || 0) + ' 条转换',
          x + 12,
          y + 82,
          w - 24,
          p.muted
        );
      }
    }
    if (e.pose().z >= 0.48)
      for (const [cx, cy] of B.ports(r)) {
        ctx.beginPath();
        ctx.arc(cx, cy, focus ? 4.5 : 3.6, 0, 2 * Math.PI);
        ctx.fillStyle = p.panel;
        ctx.fill();
        ctx.strokeStyle = focus ? p.blue : p.wires;
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }
  }
  function install(e) {
    const { ui, board, stage } = e,
      ctx = board.getContext('2d');
    let w = 1,
      h = 1,
      dpr = 1,
      pref = palette(),
      frame = 0,
      version,
      key,
      lastMini;
    const charts = new Map();
    const pose = () => ui.poses.get(ui.machineId) || { x: 0, y: 0, z: 1 };
    const screen = ([x, y]) => [(x - pose().x) * pose().z + w / 2, (y - pose().y) * pose().z + h / 2];
    const world = ([x, y]) => [(x - w / 2) / pose().z + pose().x, (y - h / 2) / pose().z + pose().y];
    const point = (ev) => {
      const r = board.getBoundingClientRect();
      return [ev.clientX - r.left, ev.clientY - r.top];
    };
    const setPose = (a, persist = false) => {
      ui.poses.set(ui.machineId, { ...a, z: clamp(a.z, 0.01, 2.6) });
      invalidate();
      e.followPose?.(a);
      if (persist) e.remember();
    };
    function zoom(factor, pt = [w / 2, h / 2]) {
      const before = world(pt),
        z = clamp(pose().z * factor, 0.01, 2.6);
      setPose({ x: before[0] - (pt[0] - w / 2) / z, y: before[1] - (pt[1] - h / 2) / z, z }, true);
    }
    function geo() {
      const compact = ui.auto && pose().z < 0.55;
      const next = JSON.stringify([ui.machineId, ui.density, ui.labels, ui.showNotes]);
      if (version !== e.d || key !== next) {
        charts.clear();
        version = e.d;
        key = next;
      }
      if (!charts.has(compact)) charts.set(compact, B.geometry(e.sc, ui, compact));
      const base = charts.get(compact);
      return e.drag?.size ? B.moving(base, e.drag) : base;
    }
    function fit(ids = [], auto = false) {
      if (!e.machine) return;
      const chart = geo(),
        list = ids.map((k) => chart.rects.get(k) || chart.marks.find((r) => r.m.id === k)).filter(Boolean);
      if (!chart.nodes.length && !chart.marks.length) {
        setPose({ x: 0, y: 0, z: 1 }, true);
        return;
      }
      const b = list.length ? B.bounds(list) : chart.box;
      const z = clamp(Math.min((w - 56) / b.w, (h - 120) / b.h), 0.01, list.length ? 1.15 : 1);
      if (auto && z < 0.48 && w < 580 && e.machine.initialId) {
        const first = chart.rects.get(e.machine.initialId);
        if (first) {
          const [x, y] = B.center(first);
          setPose({ x: x + 40, y: y + 25, z: 0.85 }, true);
          return;
        }
      }
      setPose({ x: b.x + b.w / 2, y: b.y + b.h / 2, z }, true);
    }
    function measure() {
      w = stage.clientWidth;
      h = stage.clientHeight;
      dpr = Math.min(devicePixelRatio || 1, 2);
      if (!w || !h) return false;
      if (board.width !== Math.round(w * dpr)) board.width = Math.round(w * dpr);
      if (board.height !== Math.round(h * dpr)) board.height = Math.round(h * dpr);
      return true;
    }
    function resize() {
      if (!measure()) return;
      if (e.machine && !ui.poses.has(ui.machineId)) fit([], true);
      invalidate();
    }
    function minimap(g, view, p) {
      if (!ui.map || w < 270 || h < 220 || !g.nodes.length) {
        lastMini = null;
        return;
      }
      const b = g.box,
        mw = Math.min(w * 0.29, 153),
        mh = 86;
      const x = 12,
        y = h - mh - 13,
        z = Math.min((mw - 14) / b.w, (mh - 14) / b.h);
      lastMini = {
        x,
        y,
        w: mw,
        h: mh,
        ox: x + mw / 2 - (b.x + b.w / 2) * z,
        oy: y + mh / 2 - (b.y + b.h / 2) * z,
        z
      };
      ctx.save();
      box(ctx, lastMini, 7, p.panel, p.line);
      ctx.clip();
      ctx.translate(lastMini.ox, lastMini.oy);
      ctx.scale(z, z);
      for (const r of g.nodes) {
        ctx.fillStyle = ui.ids.has(r.n.id) ? p.blue : p.line;
        ctx.fillRect(r.x, r.y, r.w, r.h);
      }
      box(ctx, view, 0, p.blue + '16', p.blue, 1.2 / z);
      ctx.restore();
    }
    function routeFocus() {
      const mark = new Set(ui.ids),
        active = new Set(ui.lines);
      if (ui.highlight === 'path' && ui.run)
        for (const l of ui.run.log) {
          mark.add(l.at);
          if (l.edge) active.add(l.edge);
        }
      else if (ui.highlight !== 'all')
        for (const key of mark) {
          const up = ui.highlight === 'upstream';
          for (const t of (up ? e.sc.incoming : e.sc.outgoing).get(key) || []) {
            mark.add(up ? t.from : t.to);
            active.add(t.id);
          }
        }
      return { mark, active };
    }
    function paint() {
      frame = 0;
      if (!e.active() || stage.hidden || !w || !h) return;
      const p = pref,
        g = geo(),
        { x, y, z } = pose();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (ui.grid) {
        const pitch = 20 * z * 2 ** Math.max(0, Math.ceil(Math.log2(0.55 / z)));
        ctx.fillStyle = p.wires;
        ctx.globalAlpha = 0.46;
        for (let i = (w / 2 - x * z) % pitch; i < w; i += pitch)
          for (let j = (h / 2 - y * z) % pitch; j < h; j += pitch) ctx.fillRect(i, j, 1.5, 1.5);
        ctx.globalAlpha = 1;
      }
      if (!g.nodes.length && !g.marks.length) return;
      const view = { x: x - w / (2 * z), y: y - h / (2 * z), w: w / z, h: h / z };
      ctx.save();
      ctx.translate(w / 2 - x * z, h / 2 - y * z);
      ctx.scale(z, z);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.textBaseline = 'middle';
      for (const r of g.marks) {
        const { m } = r,
          color = m.color || (m.kind === 'note' ? p.yellow : p.blue);
        box(ctx, r, 8, color + '12', ui.mark === m.id ? p.blue : color + '80', ui.mark === m.id ? 2 : 1);
        text(
          ctx,
          (m.kind === 'zone' ? (m.collapsed ? '▸ ' : '▾ ') : '') + m.name,
          r.x + 10,
          r.y + 17,
          r.w - 20,
          color,
          13,
          600
        );
        if (!m.collapsed && m.notes) text(ctx, m.notes, r.x + 10, r.y + 43, r.w - 20, p.label);
      }
      const { mark, active } = routeFocus(),
        filter = ui.highlight !== 'all' && (mark.size || active.size) > 0;
      const visible = g.lines.filter((r) => B.intersects(view, r.bound, 16));
      const current = ui.run?.log.at(-1)?.edge;
      for (const r of visible) {
        const { t } = r,
          selected = active.has(t.id) || ui.ids.has(t.from) || ui.ids.has(t.to);
        const color = t.id === current ? p.green : selected ? p.blue : p.wires;
        ctx.globalAlpha = filter && !active.has(t.id) ? 0.16 : 1;
        line(
          ctx,
          r.points,
          color,
          (selected || t.id === current ? 2.3 : 1.5) / Math.min(1, z + 0.25),
          true,
          ['timeout', 'delay'].includes(t.trigger) ? [5, 5] : []
        );
        if (ui.lines.has(t.id))
          for (const a of t.bends || [])
            box(ctx, { x: a[0] - 5, y: a[1] - 5, w: 10, h: 10 }, 2, p.panel, p.blue, 1.5);
      }
      if (z > 0.38)
        for (const { t, box: r, label } of visible) {
          if (!r) continue;
          ctx.globalAlpha = filter && !active.has(t.id) ? 0.18 : 1;
          const color = t.id === current ? p.green : active.has(t.id) ? p.blue : t.draft ? p.yellow : p.label;
          box(ctx, r, 6, p.panel, active.has(t.id) ? p.blue : p.hair, 1.25);
          text(ctx, label, r.x + r.w / 2, r.y + 12.5, r.w - 10, color, 12, 500, 'center');
        }
      for (const r of g.nodes)
        if (B.intersects(view, r, 10)) {
          ctx.globalAlpha = filter && !mark.has(r.n.id) ? 0.3 : 1;
          node(ctx, e, r, p);
        }
      ctx.globalAlpha = 1;
      if (e.wire) line(ctx, e.wire, p.blue, 2, true, [5, 4]);
      if (e.marquee) box(ctx, e.marquee, 1, p.blue + '22', p.blue, 1 / z);
      for (const l of e.guides || []) line(ctx, l, p.blue, 1 / z, false, [4, 3]);
      ctx.restore();
      minimap(g, view, p);
      const scale = $('#sb-percent');
      if (scale) scale.textContent = Math.round(z * 100) + '%';
    }
    function invalidate() {
      if (!frame) frame = requestAnimationFrame(paint);
    }
    function graph() {
      const noPlan = !e.plan,
        empty = !e.sc.states.length && !e.sc.marks.length;
      $('#sb-empty').hidden = !empty;
      if (!empty) e.replace('#sb-empty', '');
      if (empty)
        e.replace(
          '#sb-empty',
          `<div class="sb-empty-graphic">${window.LD.icon('route')}</div>
        <strong>${noPlan ? '设计第一份行为方案' : !e.machine ? '新建状态图' : '添加第一个状态'}</strong>
        <p>${noPlan ? '先画状态和转换，稍后再关联胶囊。' : !e.machine ? '同一份方案可以有多张状态图。' : '第一个状态会成为初始状态。也可以双击空白处创建。'}</p>` +
            B.row(
              noPlan
                ? primary('newPlan', '新建方案', 'add')
                : !e.machine
                  ? primary('newMachine', '新建状态图', 'add')
                  : primary('add', '添加状态', 'add'),
              noPlan ? btn('sample', '沉船打捞示例', 'route') : ''
            )
        );
      e.replace(
        '#sb-path',
        (ui.trail.length ? ib('back', 'back', '返回上一位置') : '') +
          (e.machine
            ? btn('details', short(e.plan.name, 14), 'layers', 'plan', 'sb-plain') +
              '<span>/</span>' +
              btn('details', short(e.machine.name, 12), '', 'machine', 'sb-plain')
            : '')
      );
      e.replace(
        '#sb-zoom',
        ib('zoom', 'minus', '缩小', '0.83') +
          '<button type="button" data-sb="one" id="sb-percent" title="实际大小">' +
          Math.round(pose().z * 100) +
          '%</button>' +
          ib('zoom', 'add', '放大', '1.2') +
          ib('fit', 'fit', '适应全图') +
          ib('toggle', 'map', '小地图', 'map', B.on(ui.map))
      );
      $('#sb-zoom').hidden = empty;
      const hint = ui.from
        ? '点选目标状态，或点空白处新建目标'
        : ui.tool === 'connect'
          ? '点选起始状态'
          : ui.tool === 'place'
            ? '点选新状态的位置'
            : ui.tool === 'capsule'
              ? '点状态或转换建立引用'
              : ui.tool === 'bend'
                ? '点画布添加折点'
                : '';
      $('#sb-hint').hidden = !hint;
      if (hint) e.replace('#sb-hint', esc(hint) + ib('cancel', 'close', '取消'));
      resize();
    }
    const miniPoint = (p) =>
      lastMini && B.inside(lastMini, ...p)
        ? [(p[0] - lastMini.ox) / lastMini.z, (p[1] - lastMini.oy) / lastMini.z]
        : null;
    Object.assign(e, {
      pose,
      screen,
      world,
      point,
      setPose,
      zoom,
      geo,
      fit,
      miniPoint,
      paint,
      resize,
      invalidate,
      graph,
      resetGraphics() {
        version = null;
        charts.clear();
        lastMini = null;
      },
      theme() {
        pref = palette();
        invalidate();
      }
    });
  }
  B.modules.push(install);
})();
