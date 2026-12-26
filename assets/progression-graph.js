'use strict';
(() => {
  const P = window.PG,
    { esc, icon, btn, row, note } = P.ui;
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const width = 202,
    height = 102;
  function bounds(rows) {
    if (!rows.length) return { x: 0, y: 0, w: width, h: height };
    let x = Infinity,
      y = Infinity,
      r = -Infinity,
      b = -Infinity;
    for (const n of rows) {
      x = Math.min(x, n.x);
      y = Math.min(y, n.y);
      r = Math.max(r, n.x + width);
      b = Math.max(b, n.y + height);
    }
    return { x, y, w: r - x, h: b - y };
  }
  const lines = (a, nodes) => {
    const list = [];
    for (const to of nodes)
      for (const path of a.paths(to.id))
        for (const c of a.conditions(path.id)) {
          const from = c.kind === 'item' && a.growthItems.get(c.targetId);
          if (from && from.graphId === to.graphId) list.push({ from, to, c, path });
        }
    return list;
  };
  function miniature(a, graphId, limit = 500) {
    const rows = a.nodes(graphId).slice(0, limit);
    if (!rows.length) return '<span class="pg-note">空白成长图</span>';
    const b = bounds(rows);
    return `<svg viewBox="${b.x - 24} ${b.y - 24} ${b.w + 48} ${b.h + 48}" class="pg-mini" role="img" aria-label="成长图预览">
      ${lines(a, rows)
        .map(
          ({ from, to }) =>
            `<path d="M${from.x + width / 2} ${from.y + height / 2}L${to.x + width / 2} ${to.y + height / 2}" stroke="var(--accent)" stroke-width="4"/>`
        )
        .join('')}
      ${rows.map((n) => `<g transform="translate(${n.x} ${n.y})"><rect width="${width}" height="${height}" rx="13" fill="var(--bg-panel)" stroke="var(--accent)" stroke-width="3"/><text x="101" y="59" font-size="22" fill="currentColor" text-anchor="middle">${esc(n.name.slice(0, 8))}</text></g>`).join('')}</svg>`;
  }
  P.previewFigure = (c) => {
    const a = P.index(c.result),
      ids = new Set(c.included.growthGraphs);
    for (const key of c.included.growthItems) ids.add(a.growthItems.get(key)?.graphId);
    return [...ids]
      .filter((k) => a.growthGraphs.has(k))
      .map((k) => '<strong>' + esc(a.caption('growthGraphs', k)) + '</strong>' + miniature(a, k))
      .join('');
  };
  Object.assign(P, { bounds, lines, miniature, width, height, clamp });
  P.modules.push((e) => {
    const { ui, board } = e,
      world = board.querySelector('#pg-world'),
      canvas = board.querySelector('canvas'),
      g = canvas.getContext('2d');
    let frame = 0,
      dirty = true,
      lastDensity = '',
      edges = [],
      rendered = new Map(),
      hitPaths = [];
    const size = () => [board.clientWidth, board.clientHeight];
    function fitBox(rows) {
      const b = bounds(rows),
        [w, h] = size();
      const short = !ui.walk && w > 480 && h < 300;
      const padding = ui.walk ? (h < 300 ? 34 : 72) : short ? 60 : 110;
      const z = clamp(Math.min((w - (short ? 138 : 52)) / b.w, (h - padding) / b.h), 0.02, 1.12);
      return {
        x: (w - b.w * z) / 2 - b.x * z + (short ? 42 : 0),
        y: (h - b.h * z) / 2 - b.y * z + (short ? 14 : 5),
        z
      };
    }
    function pose() {
      if (!ui.poses.has(ui.graphId))
        ui.poses.set(ui.graphId, e.nodes.length ? fitBox(e.nodes) : { x: 55, y: 75, z: 1 });
      return ui.poses.get(ui.graphId);
    }
    function screen(x, y) {
      const p = pose();
      return [x * p.z + p.x, y * p.z + p.y];
    }
    function at(x, y) {
      const p = pose();
      return [(x - p.x) / p.z, (y - p.y) / p.z];
    }
    function setPose(p) {
      ui.poses.set(ui.graphId, p);
      invalidate();
    }
    function zoom(mult, x = board.clientWidth / 2, y = board.clientHeight / 2) {
      const z = clamp(pose().z * mult, 0.015, 2.5);
      const [a, b] = at(x, y);
      setPose({ x: x - a * z, y: y - b * z, z });
    }
    function fit(selected = true) {
      const nodes = selected && ui.selected.size ? e.nodes.filter((n) => ui.selected.has(n.id)) : e.nodes;
      if (nodes.length) setPose(fitBox(nodes));
    }
    function center(n) {
      const [x, y] = screen(n.x, n.y),
        current = pose().z;
      if (
        current >= 0.85 &&
        x >= 15 &&
        y >= 58 &&
        x + width * current <= board.clientWidth - 15 &&
        y + height * current <= board.clientHeight - 58
      )
        return;
      const z = Math.max(0.85, current);
      setPose({
        x: board.clientWidth / 2 - (n.x + width / 2) * z,
        y: board.clientHeight / 2 - (n.y + height / 2) * z,
        z
      });
    }
    function describe(n) {
      const a = e.a,
        paths = a.paths(n.id),
        path = paths.find((p) => p.id === ui.pathId) || paths[0],
        rules = a.roots(path.id);
      const foreign = rules.filter(
        (c) => c.kind === 'item' && a.growthItems.get(c.targetId)?.graphId !== n.graphId
      );
      const costs = a.costs(path?.id),
        effects = a.effects(n.id);
      const warning = [
        n,
        ...paths.flatMap((p) => [...a.conditions(p.id), ...a.costs(p.id)]),
        ...effects
      ].some((r) => r.pending);
      const price = costs
        .map((c) => e.costText?.(c, n.id) || e.targetTitle('growthCosts', c) + ' × ' + c.amount)
        .join('、');
      const condition =
        paths.length > 1
          ? path.name + ' · ' + (rules.length ? P.summary(a, path.id) : '无前置')
          : foreign.length
            ? '来自 ' +
              (a.growthGraphs.get(a.growthItems.get(foreign[0].targetId)?.graphId)?.name || '其他图')
            : rules.length
              ? rules.length === 1
                ? '需 ' + e.conditionText(rules[0])
                : '需 ' + rules.length + ' 项条件'
              : '无前置';
      const result = effects.length
        ? e.effectText(effects[0], a.subject === n.id ? a.at : 1)
        : a.items.get(n.capsuleId)?.title || path?.name;
      return {
        warning,
        price,
        condition,
        result,
        mode: paths.length > 1 ? paths.length + ' 条途径' : P.modes[path?.mode]
      };
    }
    function card(n, density) {
      const info = { ...describe(n), ...e.cardInfo?.(n) },
        state = e.nodeState?.(n),
        el = document.createElement('div');
      el.className = 'pg-node';
      el.dataset.id = n.id;
      el.setAttribute('role', 'button');
      el.tabIndex = 0;
      el.setAttribute('aria-label', n.name);
      el.title = [n.name, info.condition, info.price, info.result, state?.text].filter(Boolean).join('\n');
      const extra =
        (e.nodeLevel?.(n) || '') +
        (n.limitIds?.length && density !== 'compact'
          ? '<span class="pg-limit-mark" title="' +
            esc(n.limitIds.map((id) => e.a.growthLimits.get(id)?.name).join('、')) +
            '">限选 ' +
            e.a.growthLimits.get(n.limitIds[0]).max +
            '</span>'
          : '');
      el.innerHTML = `<span class="pg-port pg-in"></span>
        <div class="pg-title">${P.art(n, e.a, density === 'compact' ? 30 : 36)}<div><b>${esc(n.name)}</b>
          ${density !== 'compact' ? '<small>' + esc(info.condition) + '</small>' : ''}</div>${extra}</div>
        ${density !== 'compact' ? `<div class="pg-meta"><span>${esc(info.mode)}</span><span>${esc(info.price || '无成本')}</span></div>` : ''}
        ${density === 'detail' ? `<small>${esc(info.result)}</small>` : ''}
        ${n.locked ? icon('lock') : ''}
        ${state || info.warning ? `<span class="pg-flag ${state?.style || 'issue'}">${esc(state?.text || '待解析')}</span>` : ''}
        <button type="button" class="pg-port pg-out" title="拖动或点击添加后续" aria-label="${esc(n.name)}设为前置"></button>`;
      return el;
    }
    function curve(x, y, x2, y2) {
      const path = new Path2D(),
        r = clamp(Math.abs(x2 - x) * 0.52, 34, 220);
      path.moveTo(x, y);
      if (x2 >= x) path.bezierCurveTo(x + r, y, x2 - r, y2, x2, y2);
      else {
        const mid = Math.abs(y2 - y) < 100 ? Math.min(y, y2) - 90 : (y + y2) / 2;
        path.bezierCurveTo(x + 72, y, x + 64, mid, (x + x2) / 2, mid);
        path.bezierCurveTo(x2 - 64, mid, x2 - 72, y2, x2, y2);
      }
      return path;
    }
    function edge(path, x, y, color, weight) {
      g.strokeStyle = color;
      g.fillStyle = color;
      g.lineWidth = weight;
      g.stroke(path);
      g.beginPath();
      g.moveTo(x - 4, y);
      g.lineTo(x - 12, y - 4);
      g.lineTo(x - 12, y + 4);
      g.fill();
    }
    function lineAt(x, y) {
      g.save();
      g.resetTransform();
      g.lineWidth = 14;
      const hit = hitPaths.find(([p]) => g.isPointInStroke(p, x, y))?.[1];
      g.restore();
      return hit;
    }
    function paint() {
      if (!e.active() || ui.view !== 'graph' || !board.clientWidth) return;
      const p = pose(),
        [w, h] = size(),
        z = p.z,
        dpr = Math.min(devicePixelRatio, 2);
      const density =
        ui.density === 'auto' ? (z < 0.68 ? 'compact' : z >= 1.25 ? 'detail' : 'standard') : ui.density;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      if (dirty || density !== lastDensity) {
        world.replaceChildren();
        rendered.clear();
        dirty = false;
        lastDensity = density;
      }
      const overview = z < 0.29;
      board.dataset.density = density;
      board.dataset.tool = ui.tool;
      board.style.setProperty('--pg-small', clamp(12 / z, 16, 29) + 'px');
      const radius = 20 * z * (z < 0.4 ? 4 : z < 0.7 ? 2 : 1);
      board.style.backgroundSize = radius + 'px ' + radius + 'px';
      board.style.backgroundPosition = p.x + 'px ' + p.y + 'px';
      world.style.transform = `translate(${p.x}px,${p.y}px) scale(${z})`;
      const css = getComputedStyle(board),
        color = (k) => css.getPropertyValue('--' + k).trim();
      const accent = color('accent'),
        ink = color('ink-muted'),
        border = color('border-strong'),
        panel = color('bg-panel');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      hitPaths = [];
      e.paintUnderlay?.(g, p);
      const point = (n) => ui.dragged?.get(n.id) || n;
      const [left, top] = at(-100, -100),
        [right, bottom] = at(w + 100, h + 100);
      for (const link of edges) {
        if (e.hidden?.(link.from) || e.hidden?.(link.to)) continue;
        const { from, to, c } = link,
          a = point(from),
          b = point(to);
        if (
          Math.min(a.x, b.x) > right ||
          Math.max(a.x, b.x) + width < left ||
          Math.min(a.y, b.y) > bottom ||
          Math.max(a.y, b.y) + height < top
        )
          continue;
        const [x, y] = screen(a.x + width, a.y + height / 2),
          [x2, y2] = screen(b.x, b.y + height / 2);
        const active = ui.selected.has(from.id) || ui.selected.has(to.id) || e.highlightEdge?.(link);
        const stroke = ui.edges?.has(c.id) ? '#c57610' : active ? accent : border;
        if (overview) {
          g.strokeStyle = stroke;
          g.lineWidth = active ? 1.8 : 0.65;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x2, y2);
          g.stroke();
          continue;
        }
        const path = curve(x, y, x2, y2);
        edge(path, x2, y2, stroke, active ? 2 : 1.6);
        hitPaths.push([path, link]);
        const label = e.edgeLabel?.(link) || (c.amount > 1 ? '≥' + c.amount + '级' : '');
        if (label) {
          g.font = '12px system-ui';
          g.textAlign = 'center';
          const tw = g.measureText(label).width + 8;
          g.fillStyle = panel;
          g.fillRect((x + x2 - tw) / 2, (y + y2) / 2 - 9, tw, 18);
          g.fillStyle = active ? accent : ink;
          g.fillText(label, (x + x2) / 2, (y + y2) / 2 + 4);
        }
      }
      if (ui.wire) {
        const { from, x, y } = ui.wire;
        edge(curve(...screen(from.x + width, from.y + height / 2), x, y), x, y, accent, 2);
      }
      const keep = new Set(),
        fragment = document.createDocumentFragment();
      for (const n of e.nodes) {
        const loc = point(n);
        if (loc.x > right || loc.x + width < left || loc.y > bottom || loc.y + height < top || e.hidden?.(n))
          continue;
        const active = ui.selected.has(n.id);
        if (overview) {
          const [x, y] = screen(loc.x, loc.y);
          g.fillStyle = active ? accent : panel;
          g.strokeStyle = active ? accent : ink;
          g.lineWidth = 1;
          g.fillRect(x, y, width * z, height * z);
          g.strokeRect(x, y, width * z, height * z);
          continue;
        }
        let el = rendered.get(n.id);
        if (!el) {
          el = card(n, density);
          rendered.set(n.id, el);
          fragment.append(el);
        }
        keep.add(n.id);
        el.style.transform = `translate(${loc.x}px,${loc.y}px)`;
        el.setAttribute('aria-pressed', String(active));
        el.classList.toggle('pg-target', n.id === ui.target || ui.link === n.id);
        el.classList.toggle('pg-muted', !!e.dim?.(n));
      }
      for (const [key, el] of rendered)
        if (!keep.has(key)) {
          el.remove();
          rendered.delete(key);
        }
      if (fragment.childNodes.length) world.append(fragment);
      const zoomLabel = e.status.querySelector('[data-pg=actual]');
      if (zoomLabel) zoomLabel.textContent = Math.round(z * 100) + '%';
      e.paintOverlay?.(g, p);
    }
    function invalidate() {
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0;
          paint();
        });
    }
    let edgeScope;
    function refresh() {
      edgeScope = e.a.subject;
      dirty = true;
      edges = lines(e.a, e.nodes);
      e.empty.hidden = !!e.nodes.length;
      if (!e.nodes.length) {
        e.empty.innerHTML = e.graph
          ? `<strong>${esc(e.graph.name)}</strong>${note('双击空白处添加成长项，或从胶囊库拖入。')}${row(btn('add', '添加成长项', 'add', '', 'pg-primary'), btn('generate', '从胶囊生成', 'capsule'))}`
          : `<svg class="pg-start" viewBox="0 0 220 84" aria-hidden="true"><path d="M33 42h31q14 0 14-12t14-12h38m-66 24q14 0 14 12t14 12h38m10-48h11q12 0 12 12t12 12h19m-54 24h11q12 0 12-12t12-12" stroke="var(--border-strong)" stroke-width="2.5" fill="none"/><g fill="var(--bg-panel)" stroke="var(--accent)" stroke-width="2">${[
              [26, 42],
              [117, 18],
              [117, 66],
              [196, 42]
            ]
              .map(([x, y]) => `<rect x="${x - 20}" y="${y - 10}" width="40" height="20" rx="10"/>`)
              .join('')}</g></svg>
            <strong>新建第一张成长图</strong>${note('从已有胶囊编排技能、装备和区域解锁。')}
            ${row(btn('new', '新建成长图', 'add', '', 'pg-primary'), btn('sample', '打开沉船示例', 'book'))}
            ${btn('import', '导入成长 JSON', 'json', '', 'pg-quiet')}`;
      }
    }
    Object.assign(e, {
      pose,
      screen,
      at,
      setPose,
      fit,
      center,
      zoom,
      paint,
      invalidate,
      lineAt,
      refreshCards: () => {
        if (edgeScope || e.a.subject) {
          edgeScope = e.a.subject;
          edges = lines(e.a, e.nodes);
        }
        dirty = true;
        invalidate();
      }
    });
    e.syncs.push(refresh);
    e.leaves.push(() => {
      cancelAnimationFrame(frame);
      frame = 0;
    });
    Object.assign(e.actions, {
      fit: () => fit(false),
      zoom: (v) => zoom(+v),
      actual: () => zoom(1 / pose().z)
    });
    new ResizeObserver(invalidate).observe(board);
    new MutationObserver(invalidate).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme']
    });
  });
})();
