'use strict';
(() => {
  const L = window.LD;
  const { xy, add, sub, rotate, vertices, rect, box } = L;
  function install(e) {
    const { ui, actions, host, board } = e;
    e.paintSelection = (g, c, opt) => {
      const { t } = opt,
        drag = e.drag(),
        sc = e.sc;
      g.save();
      g.lineWidth = 1.5;
      g.lineJoin = 'round';
      g.strokeStyle = t.blue;
      const line = (ps, closed = false) => {
        if (ps.length > 1) g.stroke(new Path2D(L.path(ps, closed)));
      };
      const globe = (ps) => ps.map(c.screen);
      const marks = (ps, color = t.blue, rad = 3) => {
        for (const [x, y] of ps) {
          g.fillStyle = color;
          g.beginPath();
          g.arc(x, y, rad, 0, Math.PI * 2);
          g.fill();
        }
      };
      const caption = (p, label) => L.text(g, label, p[0] + 10, p[1] - 12, 12, t.ink, t.paper, 'left');
      if (drag?.moved && drag.ids) {
        g.save();
        g.globalAlpha = 0.78;
        for (const id of drag.ids) {
          const o = sc.map.get(id);
          if (o && L.placed(o)) L.drawOne(g, e.preview(o), sc, c, opt);
        }
        g.restore();
      }
      if (drag?.moved && drag.kind === 'draw') {
        const ps = drag.tool === 'pen' ? drag.ps : [drag.first, drag.last];
        if (
          [
            'room',
            'rect',
            'ellipse',
            'area',
            'wall',
            'line',
            'note',
            'arrow',
            'dimension',
            'floor',
            'pen'
          ].includes(drag.tool)
        ) {
          const data = e.drawing(drag.tool, ps);
          L.drawOne(g, { ...data, opacity: 0.75 }, sc, c, opt);
          caption(drag.pos, L.fmt(data.w) + ' × ' + L.fmt(data.h) + ' ' + sc.level.unit);
        } else if (drag.tool === 'boundary') line(rect(box([drag.start, drag.pos])), true);
        else line(globe(ps));
      }
      if (drag?.moved && ['box', 'lasso'].includes(drag.kind)) {
        const ps = drag.kind === 'box' ? rect(box([drag.start, drag.pos])) : globe(drag.ps);
        const path = new Path2D(L.path(ps, true));
        g.fillStyle = t.blue + '17';
        g.fill(path);
        g.stroke(path);
      }
      if (ui.tool === 'place' && ui.cap && ui.cursor) {
        const item = sc.items.get(ui.cap);
        const p = ui.cursor;
        if (item)
          L.drawOne(
            g,
            sc.data({ kind: 'instance', x: p[0], y: p[1], capsuleId: item.id, opacity: 0.5 }),
            sc,
            c,
            opt
          );
      }
      if (ui.points.length || ui.measure) {
        const ps = ui.points.length ? [...ui.points, ...(ui.cursor ? [ui.cursor] : [])] : ui.measure.ps;
        const tool = ui.points.length ? ui.tool : ui.measure.tool;
        const pts = globe(ps);
        line(pts, ['polygon', 'areaPath', 'surface', 'boundaryPath'].includes(tool));
        marks(pts);
        if (ps.length >= 2 && ['ruler', 'surface', 'angle', 'calibrate'].includes(tool))
          caption(pts.at(-1), e.measure(tool, ps));
      }
      const picked = e.picked();
      for (const original of picked) {
        const o = e.preview(original);
        if (!L.placed(o) || o.hidden || sc.layerMap.get(o.layerId)?.hidden) continue;
        const center = c.screen(xy(o)),
          hs = e.handles(o, c);
        g.save();
        g.strokeStyle = t.blue;
        if (ui.vertices && o.points) line(globe(vertices(o)), !L.open(o));
        else
          line(
            hs.slice(0, 4).map((h) => h.point),
            true
          );
        if (picked.length === 1 && !sc.locked(o)) {
          if (!ui.vertices || !o.points) line([L.pointAt(hs[0].point, hs[1].point, 0.5), hs.at(-1).point]);
          for (const h of hs) {
            const [x, y] = h.point,
              r = L.compact() ? 6 : 4;
            g.fillStyle = h.i === ui.vertex && h.kind === 'vertex' ? t.blue : t.paper;
            g.beginPath();
            if (h.kind === 'rotate') g.arc(x, y, r + 1.5, 0, Math.PI * 2);
            else g.rect(x - r, y - r, r * 2, r * 2);
            g.fill();
            g.stroke();
          }
          if (drag?.moved && drag.patch)
            caption(drag.pos, drag.kind === 'rotate' ? L.fmt(o.angle) + '°' : L.fmt(o.w) + ' × ' + L.fmt(o.h));
        }
        g.restore();
      }
      g.save();
      g.setLineDash([4, 3]);
      g.strokeStyle = t.focus;
      for (const [a, b] of ui.guides) {
        if (L.dist(a, b) < 0.0001) continue;
        line(globe([a, b]));
        caption(c.screen(L.pointAt(a, b, 0.5)), L.fmt(L.dist(a, b)) + ' ' + sc.level.unit);
      }
      g.restore();
      if (c.w > 200 && c.h > 120) {
        const length = 10 ** Math.floor(Math.log10(80 / c.z));
        const units = [5, 2, 1].find((k) => k * length * c.z <= 90) * length;
        const w = units * c.z,
          x = 14,
          y = c.h - 16;
        g.strokeStyle = t.edge;
        line([
          [x, y - 5],
          [x, y],
          [x + w, y],
          [x + w, y - 5]
        ]);
        L.text(g, L.fmt(units, 5) + ' ' + sc.level.unit, x, y - 14, 11, t.ink, t.bg, 'left');
      }
      g.restore();
    };
    const editableTarget = (target) => target.closest('input,textarea,select,[contenteditable=true],#guide');
    window.addEventListener('keydown', (ev) => {
      if (!K.acceptsKey('level', ev)) return;
      if (
        !e.active() ||
        document.querySelector('dialog[open]') ||
        K.$('#app').inert ||
        !K.$('#guide').hidden ||
        editableTarget(ev.target) ||
        ev.isComposing
      )
        return;
      const k = ev.key.toLowerCase(),
        mod = ev.metaKey || ev.ctrlKey;
      if (e.specialKey?.(ev, k, mod)) {
        ev.preventDefault();
        return;
      }
      if (!e.sc.level) return;
      let action;
      if (mod) {
        action = {
          d: 'duplicate',
          c: 'copy',
          v: 'paste',
          g: ev.shiftKey ? 'unbundle' : 'bundle',
          k: 'find',
          a: 'selectAll'
        }[k];
        if (!action || !actions[action] || (action === 'paste' && !ui.clipboard)) return;
      } else {
        const tool = { v: 'select', r: 'rect', o: 'ellipse', p: 'polygon', l: 'line', t: 'text', m: 'ruler' }[
          k
        ];
        if (tool) {
          ev.preventDefault();
          e.tool(tool);
          return;
        }
        if (k === ' ') {
          ev.preventDefault();
          ui.pan = true;
          board.classList.add('panning');
          return;
        }
        if (k === 'escape') {
          ev.preventDefault();
          if (host.dismiss()) return;
          if (e.drag() || ui.tool !== 'select' || ui.vertices || ui.measure) return e.cancel();
          e.select([]);
          return;
        }
        if (k.startsWith('arrow') && ui.selected.size) {
          const v = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k];
          if (!v) return;
          ev.preventDefault();
          const step = (ev.shiftKey ? 10 : ev.altKey ? 0.1 : 1) * e.sc.level.grid;
          const ids = ui.edgeOnly
            ? e.editable().map((o) => o.id)
            : e.idsWithContents(e.editable().map((o) => o.id));
          if (ids.length)
            e.edit(() => {
              for (const id of ids) {
                const o = e.sc.raw.get(id);
                if (L.placed(o)) {
                  o.x = L.round(o.x + v[0] * step, 8);
                  o.y = L.round(o.y + v[1] * step, 8);
                }
              }
            });
          return;
        }
        action = { delete: 'remove', backspace: 'remove', f: 'fit', enter: 'finish' }[k];
      }
      if (action) {
        ev.preventDefault();
        actions[action]();
      }
    });
    window.addEventListener('keyup', (ev) => {
      if (ev.key === ' ') {
        ui.pan = false;
        board.classList.remove('panning');
      }
    });
    window.addEventListener('blur', () => {
      if (e.active() && e.drag()) e.cancel();
    });
    actions.selectAll = () => e.select(e.sc.visible.filter((o) => !e.sc.locked(o)).map((o) => o.id));
  }
  L.modules.push(install);
})();
