'use strict';
(() => {
  const L = window.LD;
  const { btn, ib, select, row, note, primary, divider, dismiss, compact, dist, pointAt } = L;
  const line = (g, a, b) => {
    g.beginPath();
    g.moveTo(...a);
    g.lineTo(...b);
    g.stroke();
  };
  function arrow(g, a, b, size = 7) {
    const v = Math.atan2(b[1] - a[1], b[0] - a[0]);
    g.save();
    g.translate(...b);
    g.rotate(v);
    g.beginPath();
    g.moveTo(-size, -size * 0.55);
    g.lineTo(0, 0);
    g.lineTo(-size, size * 0.55);
    g.closePath();
    g.fill();
    g.restore();
  }
  function pill(g, x, y, str, t, color, size = 11) {
    g.font = '500 ' + size + 'px system-ui,sans-serif';
    const half = Math.ceil(g.measureText(str).width * 0.5) + 6;
    g.beginPath();
    g.roundRect(x - half, y - 10, half * 2, 20, 5);
    g.fillStyle = t.paper;
    g.fill();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = color;
    g.fillText(str, x, y);
    return half;
  }
  function networkNodes(list, drag) {
    return list.map((n, i) => {
      const at =
        drag?.node?.id === n.id && drag.next
          ? drag.next
          : n.row.node || n.initial || [(i % 3) * 14, Math.floor(i / 3) * 9];
      return { ...n, x: at[0], y: at[1], w: 9, h: 4, angle: 0 };
    });
  }
  function renderNetwork(g, c, opt, graph, active, drag) {
    const { t } = opt;
    g.save();
    g.fillStyle = t.bg;
    g.fillRect(0, 0, c.w, c.h);
    if (opt.grid) L.grid(g, { level: { grid: 1, major: 5 } }, c, t);
    const scale = L.clamp(c.z / 16, 0.64, 1.3),
      w = 142 * scale,
      h = 62 * scale;
    const nodes = networkNodes(graph.nodes, drag).map((n) => ({ ...n, p: c.screen([n.x, n.y]), w, h }));
    const byId = L.byId(nodes);
    const links = [],
      seen = new Map();
    for (const link of graph.links) {
      const a = byId.get(link.from),
        b = byId.get(link.to);
      if (!a || !b) continue;
      const key = JSON.stringify([a.id, b.id].sort());
      const ordinal = seen.get(key) || 0;
      seen.set(key, ordinal + 1);
      const [x, y] = a.p,
        [u, v] = b.p;
      const middle = pointAt(a.p, b.p, 0.5),
        offset = ordinal ? (ordinal % 2 ? 1 : -1) * Math.ceil(ordinal / 2) * 44 : 0;
      const length = Math.hypot(u - x, v - y) || 1;
      middle[0] -= (offset * (v - y)) / length;
      middle[1] += (offset * (u - x)) / length;
      const edge = (p) =>
        pointAt(
          p,
          middle,
          Math.min(
            0.97,
            1 / Math.max(Math.abs(middle[0] - p[0]) / (w / 2), Math.abs(middle[1] - p[1]) / (h / 2), 1)
          )
        );
      const p = edge(a.p),
        q = edge(b.p),
        color = link.id === active ? t.blue : link.off ? t.edge : link.accent ? t.focus : t.edge;
      g.strokeStyle = g.fillStyle = color;
      g.lineWidth = link.id === active ? 2.8 : 1.6;
      if (link.off || link.accent) g.setLineDash([6, 4]);
      line(g, p, middle);
      line(g, middle, q);
      g.setLineDash([]);
      arrow(g, middle, q, 9);
      if (!link.oneWay) arrow(g, middle, p, 9);
      const half = pill(g, ...middle, link.name, t, color, Math.max(10, Math.round(11 * scale)));
      links.push({ ...link, p: middle, half });
    }
    for (const n of nodes) {
      const [x, y] = n.p,
        left = x - w / 2,
        top = y - h / 2,
        focus = n.id === active;
      g.save();
      g.beginPath();
      g.roundRect(left, top, w, h, 8);
      g.fillStyle = t.paper;
      g.fill();
      g.strokeStyle = focus ? t.blue : t.line;
      g.lineWidth = focus ? 2.5 : 1.4;
      if (n.pending) g.setLineDash([5, 3]);
      g.stroke();
      g.clip();
      g.fillStyle = n.color || t.focus;
      g.fillRect(left, top, 5, h);
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillStyle = t.ink;
      g.font = '600 ' + Math.max(11, 14 * scale) + 'px system-ui,sans-serif';
      g.fillText(n.name, left + 13 * scale, y - 9 * scale, w - 23 * scale);
      g.fillStyle = t.edge;
      g.font = Math.max(9, 11 * scale) + 'px system-ui,sans-serif';
      g.fillText(n.sub || '', left + 13 * scale, y + 12 * scale, w - 21 * scale);
      g.restore();
    }
    if (!nodes.length)
      L.text(g, graph.empty || '请在工具栏中创建第一个节点', c.w / 2, c.h / 2, 13, t.edge, t.bg);
    g.restore();
    return { nodes, links };
  }
  function install(e) {
    const { ui, actions, changes, board, host } = e;
    const views = (e.netViews = {});
    const def = () => views[ui.view];
    let pointer = null,
      pinch = null;
    const fingers = new Map();
    const reset = () => {
      pointer = pinch = null;
      fingers.clear();
      ui.connectFrom = '';
    };
    L.hook(e, 'cancelExtra', reset);
    e.views = () =>
      select(
        'view',
        '关卡视图',
        [['plane', '平面'], ...Object.entries(views).map(([k, v]) => [k, v.name])],
        ui.view,
        '',
        true
      );
    function switchView(view, id) {
      if (view !== 'plane' && !views[view]) return;
      const current = e.picked(true)[0];
      e.onViewChange?.(view);
      e.cancel(true);
      host.dismiss();
      const chosen = ui.graphId;
      ui.graphId =
        id ||
        (view === 'topology' && current?.kind === 'area' ? current.id : view === 'world' ? ui.levelId : '');
      ui.view = view;
      if (view === 'plane' && chosen && e.sc.d.objects.some((o) => o.id === chosen && o.kind === 'area'))
        return e.locate(chosen);
      e.render();
      board.focus({ preventScroll: true });
    }
    e.switchView = switchView;
    changes.view = switchView;
    actions.view = (v) => switchView(v);
    e.defaultCamera = (w, h) => {
      if (!def()) return;
      const nodes = networkNodes(def().graph().nodes);
      const p = L.fit(nodes, w, h, compact() ? 18 : 65, 1);
      p.z = L.clamp(p.z, 6, 17);
      if (compact() && w < 520 && nodes.length >= 2) p.z = Math.min(12, Math.max(7, p.z));
      return p;
    };
    e.paintView = (g, c, opt) => {
      if (!def()) return false;
      e.graphHits = renderNetwork(g, c, opt, def().graph(), ui.graphId, pointer);
      return true;
    };
    e.viewOptions = () =>
      def() &&
      def().controls() +
        ib('fit', 'fit', '适应视图') +
        '<span class="ld-fill"></span>' +
        btn('view', '平面', 'map', 'plane') +
        ib('right', 'sliders', '编辑属性');
    e.viewRight = () =>
      def() &&
      divider(def().title || def().name, dismiss()) +
        '<div class="ld-scroll ld-padded">' +
        def().inspector(ui.graphId) +
        '</div>';
    e.viewPalette = () => def() && def().palette?.();
    e.viewStatus = () => def()?.summary?.();
    e.viewTouch = () =>
      def() &&
      btn('view', '平面', 'map', 'plane') +
        def().touch() +
        btn('fit', '适应', 'fit') +
        btn('right', '属性', 'sliders');
    actions.arrange = () => {
      if (!def()) return;
      const { nodes } = def().graph();
      if (!nodes.length) return;
      e.edit(
        () =>
          nodes.forEach((n, i) => {
            n.row.node = n.initial || [(i % 3) * 14, Math.floor(i / 3) * 9];
          }),
        '已整理节点，平面布局不变'
      );
      e.fit([]);
    };
    const selectId = (id) => {
      ui.graphId = id;
      if (ui.connectFrom && id && ui.connectFrom !== id) {
        const from = ui.connectFrom;
        ui.connectFrom = '';
        def().connect?.(from, id);
      }
      e.render();
    };
    actions.node = selectId;
    e.specialKey = (ev, key, mod) => {
      if (!def()) return false;
      if (mod) return ['d', 'c', 'v', 'g', 'a'].includes(key);
      if (key === 'f') e.fit([]);
      else if (key === 'escape') {
        if (!host.dismiss()) {
          if (ui.connectFrom || ui.graphId) {
            ui.connectFrom = '';
            ui.graphId = '';
            e.render();
          } else switchView('plane');
        }
      } else if (key === 'delete' || key === 'backspace') def().remove?.(ui.graphId);
      else if (key === 'enter' && ui.graphId) def().edit?.(ui.graphId);
      else if (
        !['v', 'r', 'o', 'l', 'p', 't', 'm', ' ', 'arrowleft', 'arrowup', 'arrowright', 'arrowdown'].includes(
          key
        )
      )
        return false;
      return true;
    };
    e.pointerSpecial = (type, ev, p) => {
      if (!def()) return false;
      if (type === 'cancel') {
        reset();
        return true;
      }
      const c = e.camera();
      const id = ev.pointerId;
      if (type === 'down') {
        ev.preventDefault();
        if (host.dismiss()) return true;
        board.setPointerCapture(id);
        board.focus({ preventScroll: true });
        fingers.set(id, p);
        if (fingers.size >= 2) {
          const [a, b] = [...fingers.values()];
          pinch = { world: c.world(pointAt(a, b, 0.5)), dist: dist(a, b) || 1, z: c.z };
          pointer = null;
          return true;
        }
        const { nodes, links } = e.graphHits || { nodes: [], links: [] };
        const hit = (n, w, h) => Math.abs(p[0] - n.p[0]) <= w && Math.abs(p[1] - n.p[1]) <= h;
        const node = nodes.findLast((n) => hit(n, n.w / 2, n.h / 2)),
          link = links.findLast((n) => hit(n, n.half, 14));
        pointer = { id, p, c, node, link };
        return true;
      }
      if (!fingers.has(id)) return true;
      fingers.set(id, p);
      if (type === 'move') {
        if (pinch && fingers.size >= 2) {
          const [a, b] = [...fingers.values()],
            mid = pointAt(a, b, 0.5),
            z = L.clamp((pinch.z * dist(a, b)) / pinch.dist, 3, 70);
          e.setPose({
            x: pinch.world[0] - (mid[0] - c.w / 2) / z,
            y: pinch.world[1] - (mid[1] - c.h / 2) / z,
            z
          });
        } else if (pointer?.id === id && dist(p, pointer.p) > 3) {
          const [dx, dy] = L.sub(p, pointer.p).map((n) => n / c.z);
          pointer.moved = true;
          if (pointer.node && !pointer.node.fixed)
            pointer.next = [pointer.node.x + dx, pointer.node.y + dy].map((n) => L.round(n, 3));
          else e.setPose({ x: pointer.c.x - dx, y: pointer.c.y - dy, z: c.z });
          e.invalidate();
        }
        return true;
      }
      fingers.delete(id);
      if (!fingers.size) pinch = null;
      const a = pointer;
      pointer = null;
      if (a?.id !== id) return true;
      if (a.next) {
        ui.graphId = a.node.id;
        e.edit(
          () => {
            a.node.row.node = a.next;
          },
          '',
          false
        );
      } else if (!a.moved) selectId(a.node?.id || a.link?.id || '');
      return true;
    };
    e.wheelExtra = (ev) => {
      if (!def()) return false;
      const c = e.camera(),
        box = board.getBoundingClientRect();
      const z = L.clamp(c.z * Math.exp(-L.clamp(ev.deltaY, -360, 360) * 0.002), 3, 80);
      e.zoom(z / c.z, [ev.clientX - box.left, ev.clientY - box.top]);
      return true;
    };
  }
  Object.assign(L, { netLine: line, arrow, pill, renderNetwork, networkNodes });
  L.modules.push(install);
})();
