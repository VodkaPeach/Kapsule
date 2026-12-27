'use strict';
(() => {
  const B = window.SB;
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  function install(e) {
    const { board, ui, host, actions: A } = e,
      pointers = new Map();
    let drag = null,
      hold = 0,
      lastTap = null,
      wheel = 0;
    const hit = (p, touch = false) => B.hit(e.geo(), e.world(p), e.pose().z, touch);
    function clear() {
      clearTimeout(hold);
      drag = null;
      e.drag = null;
      e.marquee = null;
      e.wire = null;
      e.guides = [];
      board.style.cursor = '';
      e.invalidate();
    }
    function cancel() {
      clear();
      pointers.clear();
      ui.from = '';
      ui.placing = null;
      ui.tool = 'select';
      e.closeMenu?.();
      lastTap = null;
    }
    const pick = (target, plus = false) => {
      if (!target) return e.select();
      if (target.kind === 'behaviorMarks') return e.select([], [], target.id);
      const nodes = target.kind === 'states',
        set = new Set(plus ? (nodes ? ui.ids : ui.lines) : []);
      if (plus && set.has(target.id)) set.delete(target.id);
      else set.add(target.id);
      if (nodes) e.select([...set]);
      else e.select([], [...set]);
    };
    function menu(p) {
      const target = hit(p);
      if (target && !ui.ids.has(target.id) && !ui.lines.has(target.id) && ui.mark !== target.id) pick(target);
      if (!target) e.select();
      const rect = board.getBoundingClientRect();
      e.context(target, e.world(p), p[0] + rect.left, p[1] + rect.top);
    }
    function down(ev) {
      if (ev.button > 1 || !e.machine) return;
      if (document.activeElement !== board) board.focus({ preventScroll: true });
      const p = e.point(ev),
        touch = ev.pointerType === 'touch',
        world = e.world(p);
      pointers.set(ev.pointerId, p);
      board.setPointerCapture(ev.pointerId);
      if (pointers.size > 1) {
        clear();
        lastTap = null;
        const [a, b] = [...pointers.values()];
        drag = { mode: 'pinch', p: mid(a, b), gap: Math.max(1, dist(a, b)), pose: e.pose() };
        return;
      }
      const o = hit(p, touch),
        map = e.miniPoint(p);
      let mode = map
        ? 'minimap'
        : ev.button === 1 || ui.space
          ? 'pan'
          : ui.tool !== 'select'
            ? 'tool'
            : o?.port
              ? 'wire'
              : o?.kind === 'states'
                ? 'move'
                : o?.kind === 'transitions'
                  ? 'edge'
                  : o
                    ? 'mark'
                    : touch && !ui.multi
                      ? 'pan'
                      : 'marquee';
      const plus = ui.multi || ev.shiftKey || ev.metaKey || ev.ctrlKey;
      const ids = ui.ids.has(o?.id) ? new Set(ui.ids) : new Set(o ? [o.id] : []);
      drag = { mode, target: o, p, world, pose: e.pose(), plus, ids, duplicate: ev.altKey, moved: false };
      if (mode === 'minimap') e.setPose({ ...e.pose(), x: map[0], y: map[1] });
      if (touch)
        hold = setTimeout(() => {
          if (drag && !drag.moved && pointers.size === 1) {
            clear();
            menu(p);
          }
        }, 520);
    }
    function motion(delta, ids) {
      const [initial] = ids,
        n = e.sc.stateMap.get(initial);
      let [x, y] = delta;
      e.guides = [];
      if (!n) return [0, 0];
      if (ui.snap) {
        x = Math.round((n.x + x) / 20) * 20 - n.x;
        y = Math.round((n.y + y) / 20) * 20 - n.y;
      }
      if (ui.guides) {
        const tol = 5 / e.pose().z;
        let gx = null,
          gy = null;
        for (const r of e.sc.states)
          if (!ids.has(r.id)) {
            if (gx === null && Math.abs(n.x + x - r.x) < tol) {
              x = r.x - n.x;
              gx = r;
            }
            if (gy === null && Math.abs(n.y + y - r.y) < tol) {
              y = r.y - n.y;
              gy = r;
            }
          }
        if (gx)
          e.guides.push([
            [gx.x, gx.y],
            [gx.x, n.y + y + 80]
          ]);
        if (gy)
          e.guides.push([
            [gy.x, gy.y],
            [n.x + x + 160, gy.y]
          ]);
      }
      return [Math.round(x), Math.round(y)];
    }
    function move(ev) {
      if (!pointers.has(ev.pointerId) || !drag) return;
      const p = e.point(ev);
      pointers.set(ev.pointerId, p);
      const d = drag;
      if (d.mode === 'pinch') {
        if (pointers.size < 2) return;
        const [a, b] = [...pointers.values()],
          m = mid(a, b),
          start = d.pose;
        const z = Math.max(0.01, Math.min(2.6, (start.z * dist(a, b)) / d.gap));
        const cx = board.clientWidth / 2,
          cy = board.clientHeight / 2;
        e.setPose({
          z,
          x: start.x + (d.p[0] - cx) / start.z - (m[0] - cx) / z,
          y: start.y + (d.p[1] - cy) / start.z - (m[1] - cy) / z
        });
        return;
      }
      if (!d.moved && dist(p, d.p) < (ev.pointerType === 'touch' ? 7 : 4)) return;
      clearTimeout(hold);
      d.moved = true;
      lastTap = null;
      const q = e.world(p),
        delta = [(p[0] - d.p[0]) / d.pose.z, (p[1] - d.p[1]) / d.pose.z];
      if (d.mode === 'pan') {
        board.style.cursor = 'grabbing';
        e.setPose({ ...d.pose, x: d.pose.x - delta[0], y: d.pose.y - delta[1] });
      } else if (d.mode === 'minimap') {
        const pt = e.miniPoint(p);
        if (pt) e.setPose({ ...d.pose, x: pt[0], y: pt[1] });
      } else if (d.mode === 'move') {
        d.delta = motion(delta, d.ids);
        e.drag = new Map();
        for (const key of d.ids) {
          const n = e.sc.stateMap.get(key);
          if (n && (!n.locked || d.duplicate)) e.drag.set(key, { x: n.x + d.delta[0], y: n.y + d.delta[1] });
        }
        board.style.cursor = 'move';
      } else if (
        d.mode === 'wire' ||
        (d.mode === 'tool' && ui.tool === 'connect' && d.target?.kind === 'states')
      ) {
        e.wire = [d.target.port || B.center(d.target.r), q];
      } else if (d.mode === 'marquee') {
        e.marquee = {
          x: Math.min(d.world[0], q[0]),
          y: Math.min(d.world[1], q[1]),
          w: Math.abs(delta[0]),
          h: Math.abs(delta[1])
        };
      } else if (d.mode === 'edge') {
        const points = d.target.r.points;
        e.wire = [points[0], q, points.at(-1)];
      }
      e.invalidate();
    }
    function endpoint(from, p) {
      const to = hit(p, true);
      if (to?.kind === 'states') e.connect(from, to.id);
      else {
        const [x, y] = e.world(p);
        e.addAt([x - 96, y - 50], from);
      }
    }
    function tap(o, p, plus) {
      const [x, y] = e.world(p);
      if (ui.tool === 'place') return e.addAt([x - 96, y - 50], '', ui.placing || {});
      if (ui.tool === 'bend' && e.edges.length) {
        e.edit((d) => {
          for (const t of d.transitions) if (ui.lines.has(t.id)) (t.bends ??= []).push([x, y]);
          ui.tool = 'select';
        });
        return;
      }
      if (ui.tool === 'capsule') return e.dropCapsule(ui.placing, o);
      if (ui.tool === 'connect' || ui.from) {
        if (ui.from) return endpoint(ui.from, p);
        if (o?.kind === 'states') {
          ui.from = o.id;
          pick(o);
          return;
        }
        return e.toast('请点选一个起始状态');
      }
      if (lastTap && performance.now() - lastTap.time < 350 && lastTap.id === o?.id && dist(lastTap.p, p) < 12) {
        lastTap = null;
        if (!o) return e.addAt([x - 96, y - 50]);
        if (o.kind === 'transitions') return e.quick(o.id);
        if (o.kind === 'states' && o.r.n.linkId) return e.goto(ui.planId, o.r.n.linkId, true);
        if (o.kind === 'behaviorMarks' && o.r.m.kind === 'zone') return A.collapse(o.id);
        return A.rename(o.id);
      }
      if (o?.port) {
        ui.from = o.id;
        ui.tool = 'connect';
        pick(o);
        return;
      }
      lastTap = { time: performance.now(), p, id: o?.id };
      if (!o && B.mini() && host.dismiss()) return;
      pick(o, plus);
    }
    function up(ev) {
      if (!pointers.delete(ev.pointerId)) return;
      const d = drag;
      if (!d) return;
      const p = e.point(ev),
        rect = e.marquee,
        hasDrag = e.drag?.size,
        wire = e.wire;
      clear();
      if (d.mode === 'pinch' || d.mode === 'minimap' || (d.mode === 'pan' && d.moved)) {
        e.remember();
        return;
      }
      if (!d.moved) {
        if (ev.button === 0 && !ui.space) tap(d.target, p, d.plus);
        return;
      }
      if (d.mode === 'move' && d.delta && hasDrag) {
        if (K.crossPane('behavior', d.ids.size === 1 && e.sc.stateMap.get([...d.ids][0])?.capsuleId, ev)) {
          e.render();
          return;
        }
        e.select([...d.ids]);
        e.move(d.ids, d.delta, d.duplicate);
      } else if (d.mode === 'wire' || (d.mode === 'tool' && wire)) endpoint(d.target.id, p);
      else if (d.mode === 'marquee' && rect) {
        const set = new Set(d.plus ? ui.ids : []);
        for (const a of e.geo().nodes) if (B.intersects(rect, a)) set.add(a.n.id);
        e.select([...set]);
      } else if (d.mode === 'edge') {
        const q = e.world(p);
        e.edit((data) => {
          const t = B.find(data.transitions, d.target.id);
          const ix = t.bends?.findIndex((a) => dist(a, d.world) * e.pose().z < 12) ?? -1;
          if (ix >= 0) t.bends[ix] = q;
          else (t.bends ??= []).push(q);
          ui.ids.clear();
          ui.lines = new Set([t.id]);
          ui.detail = '';
        });
      } else if (d.mode === 'mark') {
        const q = e.world(p);
        e.edit((data) => {
          const m = B.find(data.behaviorMarks, d.target.id);
          m.x += q[0] - d.world[0];
          m.y += q[1] - d.world[1];
        });
      }
    }
    board.addEventListener('pointerdown', down);
    board.addEventListener('pointermove', move);
    board.addEventListener('pointerup', up);
    board.addEventListener('pointercancel', cancel);
    board.addEventListener('contextmenu', (ev) => {
      ev.preventDefault();
      if (ev.pointerType !== 'touch') {
        clear();
        menu(e.point(ev));
      }
    });
    board.addEventListener(
      'wheel',
      (ev) => {
        ev.preventDefault();
        if (ev.shiftKey || (Math.abs(ev.deltaX) > 1 && !ev.ctrlKey)) {
          const p = e.pose();
          e.setPose({
            x: p.x + (ev.deltaX || ev.deltaY) / p.z,
            y: p.y + (ev.deltaX ? ev.deltaY : 0) / p.z,
            z: p.z
          });
        } else e.zoom(Math.exp(-ev.deltaY * 0.0016), e.point(ev));
        clearTimeout(wheel);
        wheel = setTimeout(e.remember, 140);
      },
      { passive: false }
    );
    e.useCapsule = (id, point) => {
      if (!e.machine || e.view || ui.view !== 'graph') return host.toast('请先打开要配置的状态机画布');
      if (point && !board.contains(point.hit)) return host.toast('请拖到行为画布内的状态、转换或空白处');
      const target = point ? hit(e.point(point)) :
        e.nodes[0] ? {kind:'states',id:e.nodes[0].id} :
        e.edges[0] ? {kind:'transitions',id:e.edges[0].id} : null;
      e.dropCapsule(id, target);
    };
    board.ondragover = (ev) => {
      if (e.machine) ev.preventDefault();
    };
    board.ondrop = (ev) => {
      ev.preventDefault();
      const payload = e.dragging;
      e.dragging = null;
      if (!payload || !e.machine) return;
      const p = e.point(ev),
        [x, y] = e.world(p);
      if (payload.type === 'node') e.addAt([x - 96, y - 50], '', { [payload.key]: true });
      if (payload.type === 'capsule') e.dropCapsule(payload.key, hit(p));
    };
    window.addEventListener('keydown', (ev) => {
      if (!K.acceptsKey('behavior', ev)) return;
      if (!e.active() || document.querySelector('dialog[open],#app[inert]') || ev.isComposing) return;
      const editing = ev.target.closest?.('input,textarea,select,[contenteditable=true]');
      const key = ev.key.toLowerCase(),
        mod = ev.metaKey || ev.ctrlKey;
      if (editing) {
        if (key === 'escape') {
          if (ev.target.tagName === 'INPUT' || ev.target.tagName === 'TEXTAREA')
            ev.target.value = ev.target.defaultValue;
          ev.target.blur();
        }
        if (key === 'enter' && ev.target.tagName === 'INPUT') {
          ev.preventDefault();
          ev.target.blur();
        }
        return;
      }
      if (key === 'escape') {
        if (e.closeMenu()) return;
        if (host.dismiss()) return;
        if (ui.tool !== 'select' || drag || ui.from) {
          cancel();
          e.render();
          return;
        }
        if (ui.bottom) {
          ui.bottom = '';
          e.render();
          return;
        }
        e.select();
        return;
      }
      if (e.view && !(mod && key === 'k')) return e.view.key?.(ev, key, mod);
      if (key === ' ' && ev.target.tagName !== 'BUTTON') {
        ev.preventDefault();
        ui.space = true;
        return;
      }
      if (mod && key === 'k') {
        ev.preventDefault();
        A.search();
        return;
      }
      if (!e.machine) return;
      if (mod && ['a', 'c', 'v', 'd'].includes(key)) {
        ev.preventDefault();
        A[{ a: 'selectAll', c: 'copy', v: 'paste', d: 'duplicate' }[key]]();
        return;
      }
      if (mod || ev.altKey) return;
      if (key === 'v' || key === 'c') {
        e.tool(key === 'v' ? 'select' : 'connect');
        return;
      }
      if (key === 'f') {
        e.fit([...ui.ids]);
        return;
      }
      if (key === 'n') {
        A.add();
        return;
      }
      if (key === 'delete' || key === 'backspace') {
        ev.preventDefault();
        A.remove();
        return;
      }
      if (key === 'f2' && e.nodes.length === 1) {
        ev.preventDefault();
        A.rename(e.nodes[0].id);
        return;
      }
      if (key === 'enter' && ev.target.tagName !== 'BUTTON' && ui.bottom === 'run' && !ui.run?.pending) {
        ev.preventDefault();
        A.step();
        return;
      }
      if (key.startsWith('arrow') && ui.ids.size && ev.target.getAttribute?.('role') !== 'separator') {
        ev.preventDefault();
        const delta = ev.shiftKey ? 10 : 1;
        e.move(ui.ids, [
          key === 'arrowleft' ? -delta : key === 'arrowright' ? delta : 0,
          key === 'arrowup' ? -delta : key === 'arrowdown' ? delta : 0
        ]);
      }
    });
    window.addEventListener('keyup', (ev) => {
      if (ev.key === ' ') ui.space = false;
    });
    window.addEventListener('blur', () => {
      if (e.active()) {
        ui.space = false;
        clear();
        pointers.clear();
      }
    });
    e.cancel = cancel;
  }
  B.modules.push(install);
})();
