'use strict';
(() => {
  const E = window.EC,
    { esc } = K;
  const { icon, button, tool, fmt, qty, failed, status } = E.ui;
  const W = 178,
    H = 102;
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const closest = (list, node) =>
    list?.reduce((best, item) => {
      const dist = (a) => (a.x - node.x) ** 2 + (a.y - node.y) ** 2;
      return !best || dist(item) < dist(best) ? item : best;
    }, null);
  function anchors(a, b) {
    const dx = b.x - a.x,
      dy = b.y - a.y;
    // Route diagonal links between rows, clear of the two horizontal ports.
    if (Math.abs(dx) >= W && Math.abs(dy) >= H + 24 && Math.abs(dx) < 2.2 * Math.abs(dy)) {
      const first = { x: a.x + (dx > 0 ? W - 36 : 36), y: a.y + (dy > 0 ? H : 0) };
      const last = { x: b.x + (dx > 0 ? 36 : W - 36), y: b.y + (dy > 0 ? 0 : H) };
      const y = (first.y + last.y) / 2;
      return {
        first,
        last,
        x: (first.x + last.x) / 2,
        y: y - 8,
        path: 'V' + y + ' H' + last.x + ' V' + last.y
      };
    }
    if (Math.abs(dx) >= Math.abs(dy)) {
      const first = { x: a.x + (dx > 0 ? W : 0), y: a.y + H / 2 },
        last = { x: b.x + (dx > 0 ? 0 : W), y: b.y + H / 2 };
      const x = (first.x + last.x) / 2;
      return {
        first,
        last,
        x,
        y: (last.y + first.y) / 2 - 10,
        path: 'H' + x + ' V' + last.y + ' H' + last.x
      };
    }
    const first = { x: a.x + W / 2, y: a.y + (dy > 0 ? H : 0) },
      last = { x: b.x + W / 2, y: b.y + (dy > 0 ? 0 : H) };
    const y = (first.y + last.y) / 2;
    return {
      first,
      last,
      x: (first.x + last.x) / 2 + 6,
      y: y + 4,
      vertical: true,
      path: 'V' + y + ' H' + last.x + ' V' + last.y
    };
  }
  function link(a, b, color, label, ruleId, dashed = false, title = '', route) {
    if (!a || !b) return '';
    const { first: f, x, y, vertical, path } = route || anchors(a, b);
    return (
      '<g data-ec="pick" data-k="ecRules" data-id="' +
      esc(ruleId) +
      '" class="ec-wire ec-c' +
      color +
      '"><title>' +
      esc(title || label) +
      '</title>' +
      '<path d="M' +
      f.x +
      ' ' +
      f.y +
      ' ' +
      path +
      '" stroke="currentColor" stroke-width="1.65" fill="none" marker-end="url(#ec-arrow-' +
      color +
      ')"' +
      (dashed ? ' stroke-dasharray="6 5"' : '') +
      '/>' +
      '<circle cx="' +
      f.x +
      '" cy="' +
      f.y +
      '" r="3.4" fill="var(--bg-panel)" stroke="currentColor" stroke-width="1.7"/>' +
      (label
        ? '<text x="' +
          x +
          '" y="' +
          y +
          '" text-anchor="' +
          (vertical ? 'start' : 'middle') +
          '">' +
          esc(label) +
          '</text>'
        : '') +
      '</g>'
    );
  }
  const markers =
    '<defs>' +
    [0, 1, 2, 3, 4]
      .map(
        (n) =>
          '<marker id="ec-arrow-' +
          n +
          '" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L8 4 0 8Z" fill="var(--ec-c' +
          n +
          ')"/></marker>'
      )
      .join('') +
    '</defs>';
  const visual = (n, v) => {
    const item = n.stockId ? v.sc.m.ecStocks.get(n.stockId) : v.sc.m.ecRules.get(n.ruleId);
    if (n.stockId)
      return item.id === v.sc.model.walletId
        ? 1
        : item.price !== undefined
          ? 2
          : (v.color.get(item.resourceId) ?? 0);
    const leg = item.outputs?.[0] || item.inputs?.[0];
    return leg ? visual({ stockId: leg.stockId }, v) : 3;
  };
  function graphData(v) {
    const { sc, d } = v;
    v.color = new Map(d.ecResources.map((r, i) => [r.id, [0, 1, 2, 4][i % 4]]));
    const occurrences = new Map(),
      nodes = [];
    const all = (v.flowIndex ??= E.edges(sc));
    const view = (v.mapView ??= {});
    const filtered = E.graphSelection(sc, view, all),
      zones = new Map();
    for (const row of filtered) {
      const zone = sc.m.ecZones.get(row.zoneId);
      if (zone) {
        if (!zones.has(zone)) zones.set(zone, []);
        zones.get(zone).push(row);
        if (zone.collapsed) continue;
      }
      const n = { ...row };
      const key = n.stockId ? 's' + n.stockId : 'r' + n.ruleId;
      if (!occurrences.has(key)) occurrences.set(key, []);
      occurrences.get(key).push(n);
      nodes.push(n);
    }
    const positions = new Set(nodes.map((n) => n.x + ',' + n.y));
    const covered = (x, y) =>
      nodes.length > 300
        ? positions.has(x + ',' + y)
        : nodes.some((q) => Math.abs(q.x - x) < W + 12 && Math.abs(q.y - y) < H + 8);
    const links = [],
      external = [];
    const exits = sc.rules.filter((a) => a.kind === 'exit');
    for (const n of nodes) {
      n.color = visual(n, v);
      if (!n.ruleId) continue;
      const rule = sc.m.ecRules.get(n.ruleId),
        event = v.run.events[v.idx]?.id === n.ruleId ? v.run.events[v.idx] : v.eventById.get(n.ruleId);
      if (rule.external) {
        const x = [n.x - 248, n.x + 248, n.x - 496, n.x + 496].find(
          (px) => !covered(px, n.y) && !positions.has(px + ',' + n.y)
        );
        if (x !== undefined) {
          const source = { external: rule.external, ruleId: n.ruleId, color: n.color, x, y: n.y };
          external.push(source);
          positions.add(x + ',' + n.y);
          links.push({
            a: rule.kind === 'consume' ? n : source,
            b: rule.kind === 'consume' ? source : n,
            color: n.color,
            ruleId: n.ruleId,
            label: ''
          });
        }
      }
      if (rule.sourceRuleId) {
        const source = closest(occurrences.get('r' + rule.sourceRuleId), n);
        if (source) links.push({ a: source, b: n, ruleId: rule.id, color: 3, dashed: true, label: '来源' });
      }
      const connected = new Set();
      const lines = all.legs.get(n.ruleId).slice();
      for (const q of event.changes) {
        if (q.income) lines.push({ stockId: q.stockId, side: 'in' });
        if (q.out) lines.push({ stockId: q.stockId, side: 'out' });
      }
      for (const [rows, receive] of [
        [lines.filter((a) => a.side === 'out'), false],
        [lines.filter((a) => a.side === 'in'), true]
      ]) {
        for (const leg of rows || []) {
          const side = receive ? '收入' : '支出';
          const s = closest(occurrences.get('s' + leg.stockId), n);
          if (!s || connected.has(side + leg.stockId)) continue;
          connected.add(side + leg.stockId);
          const req = event.requested?.filter((r) => r.stockId === leg.stockId && r.side === side) || [];
          const amount = req.length ? req.reduce((sum, r) => sum + r.amount, 0) : undefined;
          const change = event.changes.find((a) => a.stockId === leg.stockId);
          const actual = change
            ? receive
              ? change.income
              : change.out
            : amount === undefined
              ? undefined
              : 0;
          const stock = sc.m.ecStocks.get(leg.stockId),
            unit = sc.stockUnit(stock);
          const resource = E.display(sc.m, 'ecResources', sc.m.ecResources.get(stock.resourceId));
          const frequency =
            rule.trigger === 'continuous'
              ? '/秒'
              : rule.period !== undefined
                ? ' 每 ' + sc.readable(rule.period) + ' 秒'
                : '';
          const rate =
            rule.trigger === 'continuous'
              ? leg.amount
              : (actual ?? (lines.length === 1 ? leg.amount : undefined));
          const number =
            rate === undefined
              ? ''
              : typeof rate === 'number'
                ? rate === 0
                  ? '0'
                  : (receive ? '+' : '−') + fmt(rate)
                : sc.readable(rate);
          const text =
            (leg.dependency ? leg.dependency + ' ' : '') + resource + ' ' + number + ' ' + unit + frequency;
          const label =
            view.labels === 'none' ? '' : view.labels === 'full' ? text : leg.dependency || number;
          links.push({
            a: receive ? n : s,
            b: receive ? s : n,
            ruleId: n.ruleId,
            color: visual(s, v),
            dashed: !!leg.dependency,
            title: text + (typeof leg.amount === 'string' ? ' · ' + sc.readable(leg.amount) : ''),
            label
          });
        }
      }
      if (['success', 'failure'].includes(rule.when)) {
        const gate = closest(
          exits.flatMap((r) => occurrences.get('r' + r.id) || []),
          n
        );
        if (gate && (!exits.some((q) => q.passId || q.failId) || rule.kind === 'result'))
          links.push({
            a: gate,
            b: n,
            color: 3,
            ruleId: n.ruleId,
            dashed: true,
            label: rule.when === 'success' ? '成功' : '失败'
          });
      }
      for (const [kind, id] of E.refs('ecRules', rule)) {
        if (
          kind !== 'ecStocks' ||
          connected.has('收入' + id) ||
          connected.has('支出' + id) ||
          rule.lossIds?.includes(id)
        )
          continue;
        const s = closest(occurrences.get('s' + id), n);
        if (s) links.push({ a: s, b: n, ruleId: n.ruleId, color: 3, dashed: true, label: '引用' });
        connected.add('支出' + id);
      }
    }
    return { nodes: [...external, ...nodes], links, occurrences, zones, filtered };
  }
  function nodeHTML(n, v, c) {
    const { sc, frame } = v;
    const isStock = !!n.stockId,
      external = n.external;
    const row = isStock ? sc.m.ecStocks.get(n.stockId) : sc.m.ecRules.get(n.ruleId);
    const kind = isStock ? 'ecStocks' : 'ecRules';
    const name = external || row.name;
    const sel =
      !external && v.sel?.k === kind && v.sel.id === row.id && (!v.sel.nodeId || v.sel.nodeId === n.id);
    const event = isStock
      ? null
      : v.run?.events[v.idx]?.id === row.id
        ? v.run.events[v.idx]
        : v.eventById.get(row.id);
    const current = !external && !isStock && v.idx > 0 && row.id === v.run.events[v.idx]?.id;
    const sym = external
      ? 'source'
      : isStock
        ? sc.model.walletId === row.id
          ? 'wallet'
          : 'stock'
        : E.jobIcon?.(row.kind) || row.kind;
    let detail = '',
      value = '',
      unit = '',
      bar = '',
      flag = '';
    if (external) {
      detail = row.kind === 'consume' ? '外部去向' : '外部来源';
      const leg = row.outputs?.[0] || row.inputs?.[0];
      const stock = sc.m.ecStocks.get(leg?.stockId);
      unit = stock ? E.display(sc.m, 'ecResources', sc.m.ecResources.get(stock.resourceId)) : '';
    } else if (isStock) {
      const res = sc.m.ecResources.get(row.resourceId);
      detail = (row.id === sc.model.walletId ? '结算' : '库存') + ' · ' + E.display(sc.m, 'ecResources', res);
      const count = frame.balances.get(row.id);
      unit = res.unit;
      value = fmt(count);
      if (count == null) flag = '未验证';
      if (row.capacity !== undefined) {
        try {
          const cap = c.number(row.capacity, unit);
          unit = '/ ' + fmt(cap) + ' ' + unit;
          if (cap > 0)
            bar =
              '<span class="ec-gauge"><i style="width:' +
              clamp((100 * count) / cap || 0, 0, 100) +
              '%"></i></span>';
        } catch {
          flag = '容量无效';
        }
      }
    } else {
      detail =
        E.operations[row.kind] +
        ' · ' +
        (event.index ? '第 ' + event.index + ' 步' : E.triggers[row.trigger] || '未触发');
      const req = event.requested?.find((r) => r.side === '收入') || event.requested?.[0];
      if (req) {
        const change = event.changes.find((a) => a.stockId === req.stockId);
        const actual = change ? (req.side === '收入' ? change.income : change.out) : 0;
        value = fmt(event.adjustments?.length ? actual : req.amount);
        unit = req.unit;
        if (event.adjustments?.length) unit += ' · 有调整';
      } else
        unit = event.variable
          ? fmt(event.variable.value)
          : row.kind === 'exit' && event.status === 'done'
            ? '成功撤离'
            : status[event.status];
      if (failed(event)) flag = status[event.status];
      if (event.status === 'failed') {
        value = '';
        unit = status.failed;
      }
    }
    if (n.locked || sc.m.ecZones.get(n.zoneId)?.locked) detail = '锁定 · ' + detail;
    if (n.favorite || row.favorite) detail = '★ ' + detail;
    const title = [name, detail, value, unit, flag, event?.reason].filter(Boolean).join(' · ');
    return (
      '<button type="button" class="ec-node ec-c' +
      n.color +
      (external ? ' ec-external' : '') +
      (current ? ' ec-step-active' : '') +
      (v.connect && n.stockId === v.connect ? ' ec-connecting' : '') +
      '" title="' +
      esc(title) +
      '" aria-label="' +
      esc(title) +
      '" data-ec="pick" data-k="' +
      kind +
      '" data-id="' +
      esc(row.id) +
      '" ' +
      (n.id ? 'data-node="' + esc(n.id) + '" ' : '') +
      'aria-pressed="' +
      sel +
      '" style="left:' +
      n.x +
      'px;top:' +
      n.y +
      'px">' +
      '<span class="ec-mark">' +
      icon(sym) +
      '</span><strong>' +
      esc(name) +
      '</strong><small>' +
      esc(detail) +
      '</small><span class="ec-amount"><b>' +
      esc(value) +
      '</b> ' +
      esc(unit) +
      (flag && unit !== flag ? '<em>' + flag + '</em>' : '') +
      '</span>' +
      bar +
      '</button>'
    );
  }
  function diagram(v, stage, scene, zoom) {
    let data,
      drag = null,
      pose = null,
      pointers = new Map(),
      pinch = null,
      suppressClick = false;
    const local = (x, y) => {
      const r = stage.getBoundingClientRect();
      return { x: x - r.left, y: y - r.top };
    };
    const point = (x, y) => ({ x: (x - pose.x) / pose.z, y: (y - pose.y) / pose.z });
    const center = () => point(stage.clientWidth / 2, stage.clientHeight / 2);
    const pan = () => {
      if (!pose) return;
      scene.style.transform = 'translate(' + pose.x + 'px,' + pose.y + 'px) scale(' + pose.z + ')';
      stage.style.backgroundPosition = pose.x + 'px ' + pose.y + 'px';
      E.moveMap?.(stage, pose);
      const readout = zoom.querySelector('[data-ec=fit]');
      if (readout) readout.textContent = Math.round(pose.z * 100) + '%';
    };
    function fit(id, auto = false) {
      const list = data?.nodes?.filter((n) => !id || n.id === id) || [];
      if (!list.length || !stage.clientWidth) return;
      const x = Math.min(...list.map((n) => n.x)),
        y = Math.min(...list.map((n) => n.y));
      const w = Math.max(...list.map((n) => n.x)) + W - x,
        h = Math.max(...list.map((n) => n.y)) + H - y;
      const full = clamp(Math.min((stage.clientWidth - 44) / w, (stage.clientHeight - 72) / h), 0.18, 1.15);
      const z = auto && full < 0.74 ? 0.82 : full;
      pose = {
        x: Math.max(18, (stage.clientWidth - w * z) / 2) - x * z,
        y: Math.max(data.zones?.size ? 50 : 18, (stage.clientHeight - 30 - h * z) / 2) - y * z,
        z,
        auto,
        overview: !auto && !id
      };
      const current = v.run?.events[v.idx];
      if (auto && current?.id) {
        const n = list.find((a) => a.ruleId === current.id && !a.external);
        if (n) bringIntoView(n);
      }
      pan();
    }
    function bringIntoView(n) {
      const x = n.x * pose.z + pose.x,
        y = n.y * pose.z + pose.y;
      pose.x += clamp(x, 16, stage.clientWidth - W * pose.z - 16) - x;
      pose.y += clamp(y, 12, stage.clientHeight - H * pose.z - 54) - y;
    }
    function scale(mult, x = stage.clientWidth / 2, y = stage.clientHeight / 2) {
      if (!pose) return;
      const p = point(x, y),
        z = clamp(pose.z * mult, 0.18, 2.4);
      pose = { x: x - p.x * z, y: y - p.y * z, z };
      pan();
    }
    const wires = () =>
      data.links
        .map((a) =>
          link(a.a, a.b, a.color, a.label, a.ruleId, a.dashed, a.title, drag?.moved ? null : a.route)
        )
        .join('');
    function render() {
      data = graphData(v);
      E.routeWires(data.nodes, data.links);
      stage.classList.toggle('ec-big-scene', data.nodes.length > 500);
      const c = E.context(v.sc, v.frame.balances, v.frame.variables, v.temporary);
      scene.innerHTML =
        E.zoneHtml(v, data) +
        '<svg class="ec-lines" aria-hidden="true">' +
        markers +
        '<g>' +
        wires() +
        '</g></svg>' +
        data.nodes.map((n) => nodeHTML(n, v, c)).join('');
      zoom.innerHTML =
        tool('out', 'minus', '缩小') +
        button('fit', '100%', { title: '查看全图' }) +
        tool('in', 'add', '放大') +
        tool('fit-all', 'fit', '适应画布') +
        tool('arrange', 'flow', '重新排列展示') +
        E.labUI.button('map-toggle', '整理', '', '', 'aria-expanded="' + !!v.mapView?.open + '"');
      E.drawMap(v, data, stage);
      if (!data.nodes.length && !pose) pose = { x: 0, y: 0, z: 1, auto: true };
      if (!pose || pose.auto) fit(null, true);
      else pan();
    }
    new ResizeObserver(() => {
      if (pose?.auto || !pose) fit(null, true);
      else if (pose?.overview) fit();
    }).observe(stage);
    stage.addEventListener(
      'wheel',
      (e) => {
        if (!pose || e.target.closest('#ec-map-tools,#ec-minimap')) return;
        e.preventDefault();
        const p = local(e.clientX, e.clientY);
        scale(Math.exp(clamp(-e.deltaY * 0.0016, -0.5, 0.5)), p.x, p.y);
      },
      { passive: false }
    );
    const pair = () => {
      const [a, b] = [...pointers.values()];
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(b.x - a.x, b.y - a.y) || 1 };
    };
    function cancel() {
      if (drag?.moved && drag.node) render();
      drag = null;
      pointers.clear();
      pinch = null;
      stage.classList.remove('ec-moving');
    }
    stage.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !pose || e.target.closest('#ec-zoom,#ec-map-tools,#ec-minimap,[data-ec-zone]'))
        return;
      suppressClick = false;
      const p = local(e.clientX, e.clientY);
      pointers.set(e.pointerId, p);
      if (pointers.size > 1) {
        if (drag?.node && drag.moved) render();
        drag = null;
        pinch = pair();
        stage.setPointerCapture(e.pointerId);
        return;
      }
      const el = e.target.closest('[data-node]');
      const candidate = el && data.nodes.find((a) => a.id === el.dataset.node);
      const node = candidate && !E.pinned(v.sc, candidate) ? candidate : null;
      drag = { p, node, el, old: { ...(node || pose) }, id: e.pointerId };
    });
    stage.addEventListener('pointermove', (e) => {
      if (!pointers.has(e.pointerId)) return;
      const p = local(e.clientX, e.clientY);
      pointers.set(e.pointerId, p);
      if (pinch && pointers.size >= 2) {
        const next = pair();
        scale(next.d / pinch.d, pinch.x, pinch.y);
        pose.x += next.x - pinch.x;
        pose.y += next.y - pinch.y;
        pan();
        pinch = next;
        suppressClick = true;
        return;
      }
      if (!drag || drag.id !== e.pointerId) return;
      const dx = p.x - drag.p.x,
        dy = p.y - drag.p.y;
      if (!drag.moved && Math.hypot(dx, dy) < 5) return;
      if (!drag.moved) {
        stage.setPointerCapture(e.pointerId);
        stage.classList.add('ec-moving');
      }
      drag.moved = true;
      suppressClick = true;
      pose.auto = false;
      if (drag.node) {
        const n = drag.node;
        n.x = Math.round(drag.old.x + dx / pose.z);
        n.y = Math.round(drag.old.y + dy / pose.z);
        drag.el.style.left = n.x + 'px';
        drag.el.style.top = n.y + 'px';
        scene.querySelector('.ec-lines>g').innerHTML = wires();
      } else {
        pose.x = drag.old.x + dx;
        pose.y = drag.old.y + dy;
        pan();
      }
    });
    stage.addEventListener('pointerup', (e) => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = null;
      stage.classList.remove('ec-moving');
      if (!drag || drag.id !== e.pointerId) return;
      const { node, moved } = drag;
      drag = null;
      if (node && moved) v.move(node.id, node.x, node.y);
    });
    stage.addEventListener('pointercancel', cancel);
    stage.addEventListener(
      'click',
      (e) => {
        if (suppressClick && e.detail) {
          suppressClick = false;
          e.stopPropagation();
          e.preventDefault();
        }
      },
      true
    );
    const dropArea = stage.parentElement;
    dropArea.addEventListener('dragover', (e) => {
      if (e.dataTransfer.types.includes('application/x-kapsule-item')) e.preventDefault();
    });
    dropArea.addEventListener('drop', (e) => {
      const id = e.dataTransfer.getData('application/x-kapsule-item');
      if (!v.sc.m.items.has(id)) return;
      e.preventDefault();
      const p = local(e.clientX, e.clientY);
      v.addStock(id, pose && !stage.hidden ? point(p.x, p.y) : undefined);
    });
    return {
      fit,
      render,
      scale,
      center,
      dropPoint(ev) {
        if (!ev || !pose || stage.hidden || !stage.contains(ev.hit)) return;
        const p = local(ev.clientX, ev.clientY);
        return point(p.x, p.y);
      },
      capture: () => pose && { ...pose },
      restore(point) {
        cancel();
        pose = point ? { ...point } : null;
      },
      refreshTools() {
        if (data) {
          E.drawMap(v, data, stage);
          pan();
        }
      },
      focusPoint(x, y) {
        if (!pose) return;
        pose = { x: stage.clientWidth / 2 - x * pose.z, y: stage.clientHeight / 2 - y * pose.z, z: pose.z };
        pan();
      },
      reset() {
        v.mapView = {};
        cancel();
        pose = null;
        data = null;
      },
      manual() {
        if (pose) pose.auto = false;
      }
    };
  }
  E.diagram = diagram;
})();
