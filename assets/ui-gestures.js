'use strict';
(() => {
  const U = window.UID,
    { $ } = K;
  const clamp = (x, a, b) => Math.max(a, Math.min(x, b));
  const xy = (e) => ({ x: e.clientX, y: e.clientY });
  const rotate = (x, y, angle) => {
    const r = (angle * Math.PI) / 180;
    return { x: x * Math.cos(r) - y * Math.sin(r), y: y * Math.cos(r) + x * Math.sin(r) };
  };
  const bounds = U.bounds;
  function gestures(E) {
    const {
      s,
      stage,
      board,
      area,
      selected,
      logical,
      fitBoard,
      frameChange,
      pick,
      redraw,
      refresh,
      actions
    } = E;
    const points = new Map();
    let drag,
      pinch,
      held,
      space = false;
    const zoom = (factor, at) => {
      const next = clamp(s.zoom * factor, 0.16, 8),
        b = stage.getBoundingClientRect();
      const f = 1 - next / s.zoom;
      if (at) {
        s.panX += (at.x - b.x - b.width / 2 - s.panX) * f;
        s.panY += (at.y - b.y - b.height / 2 - s.panY) * f;
      }
      s.zoom = next;
      fitBoard();
    };
    const span = () => {
      const [a, b] = points.values();
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)) };
    };
    function cancel() {
      clearTimeout(held);
      points.clear();
      pinch = null;
      const reset = drag?.moved;
      drag = null;
      space = false;
      if (reset && !area.hidden) refresh();
    }
    function start(e) {
      if (E.eventStart?.(e)) return;
      if (s.player || e.target.closest('button,select,input,#ui-empty') || ![0, 1].includes(e.button)) return;
      e.preventDefault();
      stage.focus({ preventScroll: true });
      points.set(e.pointerId, xy(e));
      stage.setPointerCapture(e.pointerId);
      if (points.size > 1) {
        clearTimeout(held);
        if (drag?.moved) refresh();
        pinch = span();
        drag = null;
        return;
      }
      const pos = logical(e.clientX, e.clientY),
        id =
          e.target.closest('[data-ui-node]')?.dataset.uiNode || e.target.closest('[data-ring]')?.dataset.ring;
      const grip = e.target.dataset.grip;
      const more = s.multi || e.shiftKey || e.ctrlKey || e.metaKey;
      let mode =
        space || s.mode === 'pan' || e.button === 1
          ? 'pan'
          : s.pending
            ? 'place'
            : grip
              ? 'resize'
              : id
                ? 'move'
                : 'box';
      if (mode === 'move' || mode === 'resize') {
        if (!s.selected.includes(id) || (more && !grip)) pick([id], more);
        if (s.selected.length === 0 || !s.selected.includes(id) || E.row(id).a.locked) mode = 'choose';
        frameChange();
      }
      const picked = selected().filter((r) => !r.a.locked && E.onScreen(r.a)),
        keys = new Set(picked.map((r) => r.id));
      drag = {
        id,
        pos,
        mode,
        start: xy(e),
        pan: { x: s.panX, y: s.panY },
        more,
        grip,
        points: [],
        moving: picked.filter((r) => !keys.has(E.parentKey(r.n))),
        moved: false,
        pointer: e.pointerId
      };
      if (mode === 'move') {
        const box = U.viewport(E.d, {});
        const targets = [
          { x: box.x + box.w / 2, y: box.y + box.h / 2, w: box.w, h: box.h },
          ...E.rows.filter((r) => !keys.has(r.id) && E.onScreen(r.a)).map((r) => r.a)
        ];
        drag.targets = [...['x', 'y']].map((axis, i) =>
          targets.flatMap((a) => [a[axis], bounds(a)[i], bounds(a)[i + 2]])
        );
      }
      if (e.pointerType === 'touch' && id && mode !== 'pan')
        held = setTimeout(() => {
          drag = null;
          points.clear();
          redraw();
          actions.menu();
        }, 520);
    }
    function resize(a, pos, grip, ratio) {
      const { x, y, w, h, angle } = a;
      if (grip === 'rotate') {
        const before = Math.atan2(drag.pos.y - y, drag.pos.x - x);
        const after = Math.atan2(pos.y - y, pos.x - x);
        const degrees = angle + ((((after - before) * 180) / Math.PI + 540) % 360) - 180;
        return { angle: Math.round(degrees / (ratio ? 15 : 1)) * (ratio ? 15 : 1) };
      }
      const [sx, sy] = grip.split(',').map(Number);
      const delta = rotate(pos.x - drag.pos.x, pos.y - drag.pos.y, -angle);
      let width = Math.max(4, w + sx * delta.x),
        height = Math.max(4, h + sy * delta.y);
      if (a.ratio || ratio) {
        if (Math.abs(width / w - 1) > Math.abs(height / h - 1)) height = (width * h) / w;
        else width = (height * w) / h;
      }
      const center = rotate((sx * (width - w)) / 2, (sy * (height - h)) / 2, angle);
      return { x: x + center.x, y: y + center.y, w: width, h: height };
    }
    function move(e) {
      if (!points.has(e.pointerId)) return;
      points.set(e.pointerId, xy(e));
      if (pinch && points.size > 1) {
        const next = span();
        s.panX += next.x - pinch.x;
        s.panY += next.y - pinch.y;
        zoom(next.d / pinch.d, next);
        pinch = next;
        return;
      }
      if (!drag || drag.pointer !== e.pointerId) return;
      const x = e.clientX - drag.start.x,
        y = e.clientY - drag.start.y;
      if (!drag.moved && Math.hypot(x, y) < 3) return;
      drag.moved = true;
      clearTimeout(held);
      if (drag.mode === 'pan') {
        s.panX = drag.pan.x + x;
        s.panY = drag.pan.y + y;
        return fitBoard();
      }
      const pos = logical(e.clientX, e.clientY),
        lines = $('#ui-lines');
      if (drag.mode === 'box') {
        const left = Math.min(drag.pos.x, pos.x),
          top = Math.min(drag.pos.y, pos.y);
        const w = Math.abs(drag.pos.x - pos.x),
          h = Math.abs(drag.pos.y - pos.y);
        lines.innerHTML = `<rect x="${left}" y="${top}" width="${w}" height="${h}" class="ui-box-select"/>`;
        drag.points = E.rows
          .filter(({ a }) => E.onScreen(a) && a.x >= left && a.x <= left + w && a.y >= top && a.y <= top + h)
          .map((r) => r.id);
        return;
      }
      if (!['move', 'resize'].includes(drag.mode) || !drag.moving.length) return;
      let dx = pos.x - drag.pos.x,
        dy = pos.y - drag.pos.y;
      const { a } = drag.moving[0];
      let guides = '';
      if (drag.mode === 'move' && s.snap && !e.altKey) {
        [dx, dy] = [dx, dy].map((delta, i) => {
          const key = i ? 'y' : 'x';
          let nearest = 5 / E.scale,
            line,
            offset = 0;
          for (const v of [a[key], bounds(a)[i], bounds(a)[i + 2]])
            for (const p of drag.targets[i]) {
              const dist = p - v - delta;
              if (Math.abs(dist) < nearest) {
                line = p;
                nearest = Math.abs(dist);
                offset = dist;
              }
            }
          if (line != null)
            guides += `<path class="ui-snap" d="${i ? 'M0 ' + line + 'h' + E.d.w : 'M' + line + ' 0v' + E.d.h}"/>`;
          return delta + offset;
        });
      }
      lines.innerHTML = guides;
      drag.changes = drag.moving.map(({ n, a }) => [
        n,
        drag.mode === 'resize' ? resize(a, pos, drag.grip, e.shiftKey) : { x: a.x + dx, y: a.y + dy }
      ]);
      for (const [n, patch] of drag.changes) {
        const a = E.row(E.key(n)).a;
        const next = { ...a, ...patch };
        const selector = CSS.escape(E.key(n));
        const transform = `translate(${next.x} ${next.y}) rotate(${next.angle}) scale(${next.w / a.w} ${next.h / a.h})`;
        board.querySelector('[data-ui-node="' + selector + '"]')?.setAttribute('transform', transform);
        board.querySelector('[data-ring="' + selector + '"]')?.setAttribute('transform', transform);
      }
    }
    function end(e) {
      clearTimeout(held);
      points.delete(e.pointerId);
      if (points.size < 2) pinch = null;
      if (!drag || drag.pointer !== e.pointerId) return;
      const done = drag;
      drag = null;
      $('#ui-lines').innerHTML = '';
      if (done.mode === 'place') {
        const p = logical(e.clientX, e.clientY);
        if (p.x >= 0 && p.y >= 0 && p.x <= E.d.w && p.y <= E.d.h)
          s.pending.action
            ? E.actions[s.pending.action](s.pending.id, null, p)
            : E.insert(s.pending.type, p, s.pending.capsuleId);
      } else if (done.mode === 'box') {
        pick(done.points, done.more);
        redraw();
      } else if (done.changes) {
        if (done.mode === 'move' && K.crossPane('ui', done.changes.length === 1 && done.changes[0][0].capsuleId, e)) {
          refresh();
          return;
        }
        const changes = done.changes
          .map(([n, v]) => [n, U.changed(E.row(E.key(n)).a, v)])
          .filter(([, v]) => Object.keys(v).length);
        if (!E.apply(changes)) refresh();
      } else if (done.mode !== 'pan') {
        if (done.mode === 'move' && !done.more && s.selected.length > 1) pick([done.id]);
        redraw();
      }
    }
    stage.addEventListener('pointerdown', start);
    stage.addEventListener('pointermove', move);
    stage.addEventListener('pointerup', end);
    stage.addEventListener('pointercancel', cancel);
    stage.addEventListener('lostpointercapture', (e) => {
      if (points.has(e.pointerId)) cancel();
    });
    stage.addEventListener(
      'wheel',
      (e) => {
        if (s.walk || s.player || e.altKey) {
          const p = logical(e.clientX, e.clientY);
          const panel = [...E.rows]
            .reverse()
            .find(
              ({ a }) =>
                a.arrange?.clip && !a.hidden && Math.abs(p.x - a.x) < a.w / 2 && Math.abs(p.y - a.y) < a.h / 2
            );
          if (panel) {
            e.preventDefault();
            const { a, n } = panel,
              key = n.pageId ? U.pageKey(n.pageId, n.id) : n.id,
              axis = a.arrange.mode === 'row' ? 'x' : 'y',
              size = axis === 'x' ? 'w' : 'h';
            const old = s.scroll?.[key] ?? a.arrange.scroll ?? 0;
            const end = E.rows
              .filter((r) => r.a.parentId === n.id && r.n.pageId === n.pageId && !r.a.hidden)
              .reduce((max, r) => Math.max(max, r.a[axis] + r.a[size] / 2 + old), 0);
            const next = Math.max(
              0,
              Math.min(end - a[axis] - a[size] / 2 + (a.arrange.padding || 0), old + e.deltaY / E.scale)
            );
            if (s.walk) {
              E.walkCommand({ type: 'browse', scroll: { [key]: next } });
              return;
            }
            (s.scroll ??= Object.create(null))[key] = next;
            E.draw();
            return;
          }
          if (s.player || s.walk) return;
        }
        e.preventDefault();
        zoom(Math.exp(-e.deltaY * 0.0015), xy(e));
      },
      { passive: false }
    );
    stage.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (s.view !== 'canvas') return;
      const id = e.target.closest('[data-ui-node]')?.dataset.uiNode;
      if (id && !s.selected.includes(id)) E.show([id]);
      if (!s.player && e.pointerType !== 'touch') actions.menu();
    });
    const editableCanvas = () => s.view === 'canvas' && !s.player && !s.walk;
    E.useCapsule = (id, point) => {
      if (!editableCanvas()) return E.host.toast('请回到可编辑的界面画布再放置胶囊');
      const p = point && logical(point.clientX, point.clientY);
      if (p && (!point.hit.closest('#ui-board,#ui-empty') || p.x < 0 || p.y < 0 || p.x > E.d.w || p.y > E.d.h))
        return E.host.toast('请将胶囊拖到设备画面内');
      E.capsule(id, p || undefined);
    };
    const type = 'application/x-kapsule-interface';
    $('#ui-left').addEventListener('dragstart', (e) => {
      const b = e.target.closest('[draggable="true"]');
      if (b) e.dataTransfer.setData(type, JSON.stringify([b.dataset.ui, b.dataset.id]));
    });
    board.addEventListener('dragover', (e) => {
      if (e.dataTransfer.types.includes(type)) e.preventDefault();
    });
    board.addEventListener('drop', (e) => {
      const data = e.dataTransfer.getData(type);
      if (!data || !editableCanvas()) return;
      e.preventDefault();
      let payload;
      try {
        payload = JSON.parse(data);
      } catch {
        return;
      }
      if (!Array.isArray(payload)) return;
      const [kind, id] = payload,
        pt = logical(e.clientX, e.clientY);
      if (['placeComponent', 'placeAsset'].includes(kind)) E.actions[kind]?.(id, null, pt);
      if (kind === 'capsule') E.capsule(id, pt);
      if (kind === 'piece' && Object.hasOwn(U.library, id)) E.insert(id, pt);
    });
    window.addEventListener('keydown', (e) => {
      if (!K.acceptsKey('ui', e)) return;
      if (
        area.hidden ||
        document.querySelector('dialog[open]') ||
        e.target.closest('input,textarea,select,[contenteditable],[role=separator]')
      )
        return;
      if (E.onKey?.(e)) return;
      if (e.key === 'Escape') {
        if (drag) return cancel();
        if (s.player) return actions.player();
        if (s.pending) return actions.cancel();
        if (area.classList.contains('ui-full')) return actions.full();
        if (!E.host.dismiss()) E.show([]);
        return;
      }
      if (s.player || s.view !== 'canvas') return;
      if (e.code === 'Space' && !e.target.closest('button')) {
        e.preventDefault();
        space = true;
      }
      if (!s.selected.length) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        actions.duplicate();
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        actions.remove();
      }
      const delta = { ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowDown: [0, 1] }[e.key];
      if (!Array.isArray(delta)) return;
      e.preventDefault();
      const [dx, dy] = delta,
        step = e.shiftKey ? 10 : 1;
      E.apply(
        selected()
          .filter((r) => !r.a.locked && E.onScreen(r.a) && !s.selected.includes(E.parentKey(r.n)))
          .map(({ n, a }) => [n, dx ? { x: a.x + dx * step } : { y: a.y + dy * step }])
      );
    });
    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space') space = false;
    });
    window.addEventListener('blur', cancel);
    Object.assign(E, { cancel, zoom });
  }
  U.gestures = gestures;
})();
