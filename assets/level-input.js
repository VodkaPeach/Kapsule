'use strict';
(() => {
  const L = window.LD;
  const { dist, xy, add, sub, rotate, heading, vertices, round, box, rect, hit } = L;
  const pointTools = new Set([
    'polygon',
    'areaPath',
    'polyline',
    'curve',
    'boundaryPath',
    'surface',
    'angle',
    'calibrate',
    'ruler'
  ]);
  const minimum = { polygon: 3, areaPath: 3, boundaryPath: 3, surface: 3, angle: 3 };
  function install(e) {
    const { board, host, ui, actions } = e;
    const pointers = new Map();
    // A long touch can synthesize a click on the newly opened menu at release.
    let suppressClick = false;
    window.addEventListener(
      'pointerdown',
      () => {
        suppressClick = false;
      },
      true
    );
    window.addEventListener(
      'click',
      (ev) => {
        if (suppressClick && ev.detail) {
          ev.preventDefault();
          ev.stopImmediatePropagation();
          suppressClick = false;
        }
      },
      true
    );
    let drag = null,
      pinch = null,
      longPress,
      initialSelection;
    const local = (ev) => {
      const b = board.getBoundingClientRect();
      return [ev.clientX - b.left, ev.clientY - b.top];
    };
    const tool = (key) => {
      if (!e.sc.level) return;
      if (ui.view !== 'plane') e.switchView('plane');
      if (['image', 'background'].includes(key)) return e.loadImage(key);
      cancel(true);
      if (e.startTool?.(key)) return;
      if (key === 'place' && !ui.cap) {
        ui.cap = e.sc.s.items[0]?.id || '';
        if (!ui.cap) {
          ui.tab = 'library';
          host.reveal('left');
          e.left();
          return host.toast('先新建胶囊，或从其他工作区导入');
        }
      }
      ui.tool = key;
      ui.vertices = false;
      ui.drawUse = { wall: '墙体', floor: '可通行空间', room: '可通行空间' }[key] || '普通';
      const group = L.toolGroups.find((g) => g.slice(1).includes(key));
      if (group) ui.subtools[group[0]] = key;
      if (!['select', 'lasso', 'pan', 'calibrate', 'position'].includes(key)) e.select([], false);
      host.dismiss();
      e.render();
      board.focus({ preventScroll: true });
    };
    function clearDrag() {
      clearTimeout(longPress);
      pointers.clear();
      pinch = null;
      drag = null;
      ui.guides = [];
      ui.pan = false;
      board.classList.remove('panning');
    }
    function cancel(silent = false) {
      clearDrag();
      ui.points = [];
      ui.measure = null;
      ui.vertices = false;
      ui.guides = [];
      ui.tool = 'select';
      ui.rulerStart = null;
      e.cancelExtra?.();
      if (!silent) e.render();
    }
    function finish() {
      if (e.finishExtra?.()) return;
      if (pointTools.has(ui.tool) && ui.points.length) {
        const n = minimum[ui.tool] || 2;
        if (ui.points.length < n) return host.toast('至少选择 ' + n + ' 个点');
        e.finishGeometry(ui.tool, ui.points);
        return;
      }
      cancel();
    }
    function snap(p, ev, anchor, ignore) {
      const sc = e.sc,
        level = sc.level,
        z = e.camera().z,
        tol = 6 / z;
      ui.guides = [];
      if (ev.shiftKey && anchor) {
        const dir = 45 * Math.round(heading(anchor, p) / 45);
        p = add(anchor, rotate([dist(anchor, p), 0], dir));
      }
      if (!ui.snap || ev.altKey) return p;
      const opt = ui.snaps,
        q = opt.grid ? p.map((x) => round(Math.round(x / level.grid) * level.grid, 8)) : p.slice();
      const out = q.slice(),
        best = opt.grid ? q.map((v, i) => Math.min(tol, Math.abs(v - p[i]))) : [tol, tol],
        guide = [null, null];
      const near = sc.index.query(L.around(p, Math.max(tol, level.grid * 4)));
      if (near.length > 120) return q;
      function test(point) {
        for (let i = 0; i < 2; i++) {
          const d = Math.abs(point[i] - p[i]);
          if (d < best[i]) {
            best[i] = d;
            out[i] = point[i];
            guide[i] = point;
          }
        }
      }
      for (const o of near) {
        if (ignore?.has(o.id) || o.kind === 'background') continue;
        if (opt.center) test(xy(o));
        const ps = vertices(o);
        if (opt.point) for (const a of ps) test(a);
        if (opt.edge)
          ps.forEach((a, i) => {
            if (!i && L.open(o)) return;
            const q = L.nearest(p, a, ps[(i + ps.length - 1) % ps.length]);
            if (dist(p, q) < tol) test(q);
          });
      }
      for (const pt of guide) if (pt) ui.guides.push([out, pt]);
      if (ev.shiftKey && anchor) {
        const dir = 45 * Math.round(heading(anchor, p) / 45);
        const delta = sub(out, anchor);
        if (dir % 180 === 0) out[1] = anchor[1];
        else if (dir % 90 === 0) out[0] = anchor[0];
        else out[1] = anchor[1] + Math.sign(Math.sin(L.rad(dir))) * Math.abs(delta[0]);
      }
      return out;
    }
    function handles(o, c) {
      if (!L.placed(o)) return [];
      if (ui.vertices && o.points)
        return vertices(o).map((p, i) => ({ kind: 'vertex', i, point: c.screen(p) }));
      const center = c.screen(xy(o)),
        w = Math.max(28, o.w * c.z),
        h = Math.max(28, o.h * c.z);
      const at = (x, y) => add(center, rotate([x, y], o.angle));
      return [
        ...L.corners.map(([x, y], i) => ({ kind: 'scale', i, point: at(x * w, y * h) })),
        { kind: 'rotate', point: at(0, -h / 2 - 28) }
      ];
    }
    function pick(p, c, touch) {
      const tolerance = (touch ? 9 : 4) / c.z;
      if (ui.clip && e.sc.level.boundary && !L.inPoly(p, e.sc.level.boundary)) return;
      const list = e.sc.index.query(L.around(p, Math.max(tolerance, 12 / c.z))).reverse();
      let fallback = null;
      for (const o of list) {
        if ((ui.solo && o.layerId !== ui.solo) || e.sc.locked(o)) continue;
        if (o.kind === 'area' || o.kind === 'room') {
          if (
            hit(o, p, tolerance, true) ||
            (o.kind === 'area' && Math.abs(p[0] - o.x) * c.z < 36 && Math.abs(p[1] - o.y + o.h / 2) * c.z < 22)
          )
            return o;
          if (
            hit(o, p) &&
            (!fallback ||
              fallback.kind === 'background' ||
              L.areaOf(vertices(fallback)) > L.areaOf(vertices(o)))
          )
            fallback = o;
          continue;
        }
        if (o.kind === 'background' || (o.kind === 'polygon' && o.use === '可通行空间')) {
          if (!fallback && hit(o, p)) fallback = o;
          continue;
        }
        if ((o.kind === 'instance' && dist(xy(o), p) * c.z < 10) || hit(o, p, tolerance)) return o;
      }
      return fallback;
    }
    function choose(o, multi) {
      const ids = multi ? new Set(ui.selected) : new Set();
      const list = o.bundle
        ? e.sc.all.filter((a) => a.bundle === o.bundle && !e.sc.locked(a)).map((a) => a.id)
        : [o.id];
      const del = ids.has(o.id);
      for (const id of list)
        if (del) ids.delete(id);
        else ids.add(id);
      ui.vertices = false;
      e.select(ids);
    }
    function down(ev) {
      if (!e.active() || !e.sc?.level || ev.button > 2 || document.querySelector('dialog[open]')) return;
      if (ev.button === 2) return;
      if (e.pointerSpecial?.('down', ev, local(ev))) return;
      ev.preventDefault();
      board.focus({ preventScroll: true });
      board.setPointerCapture(ev.pointerId);
      const c = e.camera(),
        pos = local(ev),
        world = c.world(pos),
        touch = ev.pointerType === 'touch';
      if (!pointers.size) initialSelection = [...ui.selected];
      pointers.set(ev.pointerId, pos);
      clearTimeout(longPress);
      if (pointers.size >= 2) {
        const [a, b] = [...pointers.values()];
        pinch = { distance: dist(a, b) || 1, world: c.world(L.pointAt(a, b, 0.5)), z: c.z };
        drag = null;
        ui.guides = [];
        e.select(initialSelection);
        return;
      }
      if (host.dismiss() && ui.tool === 'select') {
        pointers.clear();
        return;
      }
      const make = (kind, extra = {}) => {
        drag = { kind, start: pos, pos, world, c, touch, tool: ui.tool, pointer: ev.pointerId, ...extra };
      };
      if (ui.pan || ev.button === 1 || ui.tool === 'pan' || e.readOnly?.()) {
        make('pan');
        board.classList.add('panning');
        return;
      }
      if (e.specialDown?.(ev, pos, world)) return;
      if (!['select', 'lasso'].includes(ui.tool)) {
        const p = snap(world, ev, ui.points.at(-1));
        make('draw', { first: p, last: p, ps: [p] });
        e.invalidate();
        return;
      }
      const sel = e.picked(),
        o = sel[0];
      if (sel.length === 1 && !e.sc.locked(o)) {
        const h = handles(o, c).find((h) => dist(h.point, pos) < (touch ? 13 : 8));
        if (h) {
          make(h.kind, { object: o, handle: h, ids: new Set([o.id]) });
          if (h.kind === 'vertex') ui.vertex = h.i;
          e.invalidate();
          return;
        }
      }
      const hitObject = pick(world, c, touch);
      const multi = ev.shiftKey || ui.multi;
      if (hitObject) {
        if (!ui.selected.has(hitObject.id) || multi) choose(hitObject, multi);
        if (!ui.selected.has(hitObject.id)) return;
        const selected = e.editable().map((o) => o.id);
        const ids = new Set(ui.edgeOnly ? selected : e.idsWithContents(selected));
        make('move', { ids, object: hitObject, delta: [0, 0] });
      } else {
        make(ui.tool === 'lasso' ? 'lasso' : 'box', { ps: [world], multi, original: new Set(ui.selected) });
      }
      if (touch)
        longPress = setTimeout(() => {
          if (drag && !drag.moved) {
            clearDrag();
            suppressClick = true;
            actions.menu();
          }
        }, 550);
    }
    function preview(o) {
      if (!drag?.moved || !drag.ids?.has(o.id)) return o;
      if (drag.kind === 'move') return { ...o, x: o.x + drag.delta[0], y: o.y + drag.delta[1] };
      return { ...o, ...drag.patch };
    }
    function move(ev) {
      if (!e.active() || !e.sc?.level) return;
      const pos = local(ev),
        c = e.camera();
      if (e.pointerSpecial?.('move', ev, pos)) return;
      if (pointers.has(ev.pointerId)) pointers.set(ev.pointerId, pos);
      if (pinch) {
        if (pointers.size < 2) return;
        const [a, b] = [...pointers.values()],
          mid = L.pointAt(a, b, 0.5),
          z = L.clamp((pinch.z * dist(a, b)) / pinch.distance, L.minScale, L.maxScale);
        e.setPose({
          x: pinch.world[0] - (mid[0] - c.w / 2) / z,
          y: pinch.world[1] - (mid[1] - c.h / 2) / z,
          z
        });
        return;
      }
      const world = c.world(pos);
      ui.cursor = world;
      if (!drag) {
        if (ui.points.length || ui.tool === 'place' || e.pointerHover?.(world)) e.invalidate();
        else e.status(c);
        return;
      }
      if (drag.pointer !== ev.pointerId) return;
      if (!drag.moved && dist(drag.start, pos) < (drag.touch ? 5 : 2)) return;
      drag.moved = true;
      drag.pos = pos;
      clearTimeout(longPress);
      const o = drag.object;
      if (drag.kind === 'pan') {
        const k = drag.c;
        e.setPose({ x: k.x - (pos[0] - drag.start[0]) / k.z, y: k.y - (pos[1] - drag.start[1]) / k.z, z: k.z });
        return;
      }
      if (drag.kind === 'draw') {
        drag.last = snap(world, ev, drag.first);
        if (['pen', 'brush'].includes(drag.tool) && dist(drag.ps.at(-1), world) * c.z > 2) drag.ps.push(world);
      }
      if (drag.kind === 'move') {
        const dest = snap(add(xy(o), sub(world, drag.world)), ev, xy(o), drag.ids);
        drag.delta = sub(dest, xy(o));
      }
      if (drag.kind === 'rotate') {
        let a = o.angle + heading(xy(o), world) - heading(xy(o), drag.world);
        const step = ev.shiftKey ? 45 : 15;
        if (
          ev.shiftKey ||
          (ui.snap && ui.snaps.angle && !ev.altKey && Math.abs(a - step * Math.round(a / step)) <= 4)
        )
          a = step * Math.round(a / step);
        drag.patch = { angle: round(((a % 360) + 360) % 360, 2) };
      }
      if (drag.kind === 'scale') {
        const delta = rotate(sub(world, drag.world), -o.angle),
          [sx, sy] = L.corners[drag.handle.i];
        const size = (length, v, dir) => {
          const a = length + 4 * v * dir;
          return Math.max(
            0.001,
            ui.snap && ui.snaps.grid && !ev.altKey
              ? Math.round(a / e.sc.level.grid) * e.sc.level.grid
              : round(a)
          );
        };
        let w = size(o.w, delta[0], sx),
          h = size(o.h, delta[1], sy);
        if (ev.shiftKey || o.kind === 'background') {
          const k = Math.abs(w / o.w - 1) > Math.abs(h / o.h - 1) ? w / o.w : h / o.h;
          w = o.w * k;
          h = o.h * k;
        }
        drag.patch = { w, h };
      }
      if (drag.kind === 'vertex') {
        const points = vertices(o);
        points[drag.handle.i] = snap(world, ev, null, drag.ids);
        drag.patch = L.fromPoints(points);
      }
      if (drag.kind === 'lasso' && dist(world, drag.ps.at(-1)) * c.z > 3) drag.ps.push(world);
      e.invalidate();
    }
    function up(ev) {
      if (e.pointerSpecial?.('up', ev, local(ev))) return;
      pointers.delete(ev.pointerId);
      clearTimeout(longPress);
      if (pinch) {
        if (pointers.size === 0) pinch = null;
        return;
      }
      if (!drag || drag.pointer !== ev.pointerId) return;
      const d = drag;
      drag = null;
      board.classList.remove('panning');
      ui.guides = [];
      e.invalidate();
      if (d.kind === 'pan') {
        if (!d.moved) e.panTap?.(d.c.world(d.start), ev);
        return;
      }
      if (e.drawSpecial?.(d, ev)) return;
      if (d.kind === 'draw') {
        const p = d.first;
        if (d.tool === 'place') return e.place(ui.cap, d.moved ? d.last : p);
        if (pointTools.has(d.tool)) {
          if (!ui.points.length && d.moved && d.tool === 'ruler') ui.points.push(p, d.last);
          else if (!ui.points.length || dist(ui.points.at(-1), p) > 1e-6) ui.points.push(p);
          const count = ui.points.length;
          if ((count === 2 && ['calibrate', 'ruler'].includes(d.tool)) || (count === 3 && d.tool === 'angle'))
            finish();
          else e.render();
          return;
        }
        if (['text', 'pin', 'position'].includes(d.tool)) return e.finishGeometry(d.tool, [p]);
        const last = d.moved ? d.last : add(p, [4 * e.sc.level.grid, 3 * e.sc.level.grid]);
        if (dist(p, last) < 0.000001) return;
        return e.finishGeometry(d.tool, d.tool === 'pen' && d.ps.length > 1 ? d.ps : [p, last]);
      }
      if (['box', 'lasso'].includes(d.kind)) {
        const ids = d.multi ? d.original : new Set();
        if (d.moved) {
          const ps = d.kind === 'box' ? rect(box([d.world, d.c.world(d.pos)])) : d.ps;
          for (const o of e.sc.index.query(box(ps)))
            if (!e.sc.locked(o) && (!ui.solo || o.layerId === ui.solo) && L.inPoly(xy(o), ps)) ids.add(o.id);
        }
        e.select(ids);
        return;
      }
      if (!d.moved || !d.ids) return;
      if (K.crossPane('level', d.kind === 'move' && d.ids.size === 1 && d.object?.capsuleId, ev)) return;
      e.edit(() => {
        for (const id of d.ids) {
          const o = e.sc.raw.get(id);
          if (!L.placed(o)) continue;
          if (d.kind === 'move') {
            o.x = round(o.x + d.delta[0], 8);
            o.y = round(o.y + d.delta[1], 8);
          } else Object.assign(o, d.patch);
        }
      });
    }
    board.onpointerdown = down;
    board.onpointermove = move;
    board.onpointerup = up;
    board.onpointercancel = () => {
      clearDrag();
      e.pointerSpecial?.('cancel');
      e.invalidate();
    };
    board.onpointerleave = () => {
      if (!drag) {
        ui.cursor = null;
        e.invalidate();
      }
    };
    board.oncontextmenu = (ev) => {
      ev.preventDefault();
      if (!e.sc.level || ui.view !== 'plane' || e.readOnly?.()) return;
      const c = e.camera(),
        o = pick(c.world(local(ev)), c, false);
      if (o && !ui.selected.has(o.id)) choose(o, false);
      actions.menu();
    };
    board.ondblclick = (ev) => {
      if (e.readOnly?.()) return;
      if (pointTools.has(ui.tool) && ui.points.length >= (minimum[ui.tool] || 2)) finish();
      else if (ui.tool === 'select' && !ui.multi && ui.selected.size) host.reveal('right');
    };
    board.onwheel = (ev) => {
      ev.preventDefault();
      if (e.wheelExtra?.(ev)) return;
      if (!e.sc.level) return;
      e.zoom(Math.exp(-L.clamp(ev.deltaY, -360, 360) * 0.002), local(ev));
    };
    e.useCapsule = (key, point) => {
      if (!e.sc.level) return e.toast('请先在关卡设计中新建或打开一个关卡');
      if (ui.view !== 'plane' || ui.walk || e.busy?.() || e.readOnly?.()) return e.toast('请先回到可编辑的关卡平面图');
      if (point && !board.contains(point.hit)) return e.toast('请把胶囊拖到关卡平面图内');
      const c = e.camera();
      const p = snap(c.world(point ? local(point) : [c.w / 2, c.h / 2]), point || {});
      ui.guides = [];
      e.place(key, p, false);
    };
    board.ondragover = (ev) => {
      ev.preventDefault();
      ev.dataTransfer.dropEffect = ev.dataTransfer.effectAllowed === 'move' ? 'move' : 'copy';
    };
    board.ondrop = (ev) => {
      ev.preventDefault();
      if (!e.sc.level) return;
      if (ui.view !== 'plane' || e.busy?.()) return;
      const raw = ev.dataTransfer.getData('application/x-kapsule'),
        p = snap(e.camera().world(local(ev)), ev);
      ui.guides = [];
      if (raw) {
        let data;
        try {
          data = JSON.parse(raw);
        } catch {
          return;
        }
        if (data.item) e.place(data.item, p, false);
        else e.dropExtra?.(data, p);
      } else if (ev.dataTransfer.files[0]) e.imageFile(ev.dataTransfer.files[0], 'background', p);
    };
    Object.assign(actions, {
      finish,
      cancel: () => cancel(),
      popPoint: () => {
        ui.points.pop();
        e.render();
      }
    });
    Object.assign(e, { tool, finish, cancel, snap, pick, preview, handles, drag: () => drag });
  }
  Object.assign(L, { pointTools });
  L.modules.push(install);
})();
