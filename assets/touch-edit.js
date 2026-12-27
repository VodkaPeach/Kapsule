'use strict';
(() => {
  const { touch: T, ui, esc, update, redraw } = K;
  const stage = K.$('#device-viewport');
  const corners = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1]
  ];
  const cursors = ['ew', 'nwse', 'ns', 'nesw'];
  const fmt = (v) => Number(v.toFixed(2));
  const transform = (n) => `translate(${n.x} ${n.y}) rotate(${n.angle})`;
  let drag = null,
    ignoreClick = false;

  // Non-scaling strokes keep the grip legible even on a zoomed-out phone layout.
  function handle(n, [x, y]) {
    const angle = n.angle + x * y * 45;
    const cursor = cursors[((Math.round(angle / 45) % 4) + 4) % 4] + '-resize';
    return `<g transform="translate(${(x * n.w) / 2} ${(y * n.h) / 2})">
      <path d="M0 0l.01 0" stroke-linecap="square" vector-effect="non-scaling-stroke" stroke-width="10"/>
      <path d="M0 0l.01 0" stroke-linecap="square" vector-effect="non-scaling-stroke" stroke="white" stroke-width="7"/>
      <rect data-resize="${x},${y}" x="-3" y="-3" width="6" height="6" fill="transparent" stroke="transparent"
        stroke-width="12" vector-effect="non-scaling-stroke" style="cursor:${cursor}"><title>拖动调整大小，Shift 等比例，Alt / ⌥ 从中心缩放</title></rect>
    </g>`;
  }
  T.frames = (c, all, primary = T.owner(c, ui.key)) => {
    const ids = new Set(T.selected(c, primary).map((n) => T.viewId(c,n)));
    const frames = all
      .filter((n) => !n.hidden && ids.has(n.id))
      .map(
        (n) =>
          `<g data-frame="${esc(n.id)}" transform="${transform(n)}">
        <rect x="${-n.w / 2}" y="${-n.h / 2}" width="${n.w}" height="${n.h}" vector-effect="non-scaling-stroke" ${n.locked ? 'stroke-dasharray="4 3"' : ''}/>
        ${n.id === T.viewId(c,primary) && !n.locked ? corners.map((pair) => handle(n, pair)).join('') : ''}
      </g>`
      );
    return '<g class="touch-frames" fill="none" pointer-events="none">' + frames.join('') + '</g>';
  };

  // Measure the drag in the control's unrotated axes, from the original pointer
  // position. Switching modifiers midway always recomputes from the same geometry.
  function resized(a, corner, dx, dy, proportional, centered) {
    const [sx, sy] = corner;
    const angle = (a.angle * Math.PI) / 180,
      cos = Math.cos(angle),
      sin = Math.sin(angle);
    const mx = sx * (dx * cos + dy * sin) * (centered ? 2 : 1);
    const my = sy * (dy * cos - dx * sin) * (centered ? 2 : 1);
    const min = Math.min(8, a.w, a.h);
    let w, h;
    if (proportional) {
      const factor = Math.max(min / Math.min(a.w, a.h), 1 + (mx * a.w + my * a.h) / (a.w * a.w + a.h * a.h));
      w = a.w * factor;
      h = a.h * factor;
    } else {
      w = Math.max(min, a.w + Math.round(mx));
      h = Math.max(min, a.h + Math.round(my));
    }
    if (centered) return { w, h };
    const ox = (sx * (w - a.w)) / 2,
      oy = (sy * (h - a.h)) / 2;
    return { w, h, x: a.x + ox * cos - oy * sin, y: a.y + ox * sin + oy * cos };
  }

  function clearSelection() {
    ui.multi = [];
    ui.key = '';
    redraw();
  }
  K.touchClick = (e) => {
    if ((ignoreClick && ui.view === 'touch') || e.target.closest('[data-resize]')) return true;
    const el = e.target.closest('[data-node]');
    if (!el) {
      if (ui.view !== 'touch') return false;
      clearSelection();
      return true;
    }
    const id = el.dataset.node;
    if (e.shiftKey && ui.view === 'touch') {
      const current = T.owner(K.ctx, ui.key);
      const key = T.viewId(K.ctx,current);
      const list = new Set(ui.multi?.includes(key) ? ui.multi : current ? [key] : []);
      if (list.has(id)) list.delete(id);
      else list.add(id);
      ui.multi = [...list];
      ui.key = ui.multi.at(-1) || '';
      redraw();
      return true;
    }
    ui.multi = [id];
    if (!e.target.closest('[data-key]')) {
      K.show('touch', null, id);
      return true;
    }
    return false;
  };

  const editable = n => {
    const a = T.project(n, T.screen(K.ctx));
    return !a.hidden && !a.locked;
  };
  function translate(a, delta, targets, snap, device) {
    const guides = [];
    const patch = {};
    for (const axis of ['x', 'y']) {
      const offset = delta[axis];
      const raw = a[axis] + offset;
      let value = a[axis] + Math.round(offset);
      if (snap && offset) {
        let distance = 6;
        value = Math.round(raw / 10) * 10;
        for (const point of targets) {
          const gap = Math.abs(raw - point[axis]);
          if (gap < distance) {
            distance = gap;
            value = point[axis];
          }
        }
        if (distance < 6)
          guides.push(axis === 'x' ? 'M' + value + ' 0V' + device.h : 'M0 ' + value + 'H' + device.w);
      }
      patch[axis] = value - a[axis];
    }
    return { patch, guides };
  }
  function moveBy(c, entries, offset) {
    const d = T.screen(c);
    for (const [n, a] of entries) T.store(n, window.UID.changed(a, { x: a.x + offset.x, y: a.y + offset.y }), d, c);
  }

  stage.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !e.isPrimary || drag) return;
    ignoreClick = false;
    if (ui.view !== 'touch') return;
    const el = e.target.closest('[data-node],[data-frame]');
    if (!el) return;
    const c = K.ctx,
      d = T.screen(c),
      n = T.owner(c, el.dataset.node || el.dataset.frame);
    if (!n || !editable(n)) {
      e.target.setPointerCapture(e.pointerId);
      return;
    }
    const svg = el.ownerSVGElement,
      start = T.coords(svg, e);
    const corner = e.target.dataset.resize?.split(',').map(Number);
    const moving = corner ? [n] : T.selected(c, n).filter(editable);
    const entries = moving.map((v) => [v, T.project(v, d)]);
    const a = T.project(n, d);
    const targets = [
      { x: d.w / 2, y: d.h / 2 },
      ...T.nodes(c)
        .filter((v) => !moving.includes(v) && !T.project(v, d).hidden)
        .map((v) => T.project(v, d))
    ];
    const elements = new Map([...svg.querySelectorAll('[data-node]')].map((el) => [el.dataset.node, el]));
    const feedback = document.createElement('output');
    feedback.className = 'touch-feedback';
    if (corner) ignoreClick = true;
    const capture = corner ? svg : e.target;
    const abort = new AbortController();
    const options = { signal: abort.signal };
    let current = e,
      changed = false,
      patch,
      started = false;
    function preview(mod) {
      if (!started) return;
      const point = T.coords(svg, current);
      let x = point.x - start.x,
        y = point.y - start.y;
      let guides = [];
      const proportional = n.ratio || mod.shiftKey;
      if (corner) {
        patch = resized(a, corner, x, y, proportional, mod.altKey);
        changed = Object.keys(patch).some((k) => Math.abs(a[k] - patch[k]) > 1e-6);
        const size = fmt(patch.w) + ' × ' + fmt(patch.h);
        const output = K.$('.touch-size output');
        if (output) output.textContent = size;
        feedback.textContent = size + (proportional ? '　等比例' : '') + (mod.altKey ? '　从中心' : '');
      } else {
        if (mod.shiftKey) {
          if (Math.abs(x) >= Math.abs(y)) y = 0;
          else x = 0;
        }
        ({ patch, guides } = translate(a, { x, y }, targets, ui.snap && !mod.altKey, d));
        changed = !!(patch.x || patch.y);
        feedback.textContent =
          'X ' + fmt(a.x + patch.x) + '　Y ' + fmt(a.y + patch.y) + (mod.shiftKey ? '　单轴' : '');
      }
      const edited = new Map();
      for (const [v, b] of entries) {
        const value = corner ? { ...b, ...patch } : { ...b, x: b.x + patch.x, y: b.y + patch.y };
        edited.set(v, value);
        const g = elements.get(b.id);
        if (!corner) g.setAttribute('transform', transform(value));
        else {
          // Render actual dimensions so the font and independent hit area do not stretch.
          g.outerHTML = T.node(c, value);
          elements.set(
            b.id,
            [...svg.querySelectorAll('[data-node]')].find((el) => el.dataset.node === b.id)
          );
        }
      }
      const all = T.nodes(c).map((v) => edited.get(v) || T.project(v, d));
      svg.querySelector('.touch-frames').outerHTML = T.frames(c, all, n);
      svg.querySelector('[data-overlay]').innerHTML =
        T.overlay(c, all, d) +
        guides
          .map(
            (path) =>
              `<path class="snap-line" d="${path}" pointer-events="none" vector-effect="non-scaling-stroke"/>`
          )
          .join('');
      const box = stage.getBoundingClientRect();
      const left = current.clientX - box.left,
        top = current.clientY - box.top;
      feedback.style.left = Math.max(4, Math.min(left + 16, box.width - feedback.offsetWidth - 4)) + 'px';
      feedback.style.top =
        Math.max(4, Math.min(top > 54 ? top - 44 : top + 20, box.height - feedback.offsetHeight - 4)) + 'px';
    }
    function finish(commit) {
      abort.abort();
      drag = null;
      feedback.remove();
      stage.classList.remove('transforming');
      if (capture.hasPointerCapture(e.pointerId)) capture.releasePointerCapture(e.pointerId);
      if (!started || K.ctx !== c || !svg.isConnected) return;
      ignoreClick = true;
      if (!commit || !changed) return redraw();
      if (!corner && K.crossPane('mapping', moving.length === 1 && n.capsuleId, current)) {
        if (K.ctx === c) redraw();
        return;
      }
      ui.key = T.viewId(c,n);
      if (!ui.multi?.includes(ui.key)) ui.multi = [ui.key];
      update(() => {
        if (corner) T.store(n, window.UID.changed(a, patch), d, c);
        else moveBy(c, entries, patch);
      });
    }
    const cancel = () => finish(false);
    drag = { cancel, preview };
    capture.setPointerCapture(e.pointerId);
    capture.addEventListener(
      'pointermove',
      (ev) => {
        if (ev.pointerId !== e.pointerId) return;
        if (!started) {
          if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 3) return;
          if (T.blocked(c, moving, corner ? ['x', 'y', 'w', 'h'] : ['x', 'y'])) {
            ignoreClick = true;
            return cancel();
          }
          started = true;
          stage.append(feedback);
          stage.classList.add('transforming');
        }
        current = ev;
        preview(ev);
      },
      options
    );
    capture.addEventListener(
      'pointerup',
      (ev) => {
        if (ev.pointerId !== e.pointerId) return;
        current = ev;
        preview(ev);
        finish(true);
      },
      options
    );
    for (const type of ['pointercancel', 'lostpointercapture'])
      capture.addEventListener(
        type,
        (ev) => {
          if (ev.pointerId === e.pointerId) cancel();
        },
        options
      );
    window.addEventListener('blur', cancel, options);
    stage.addEventListener(
      'wheel',
      (ev) => {
        ev.preventDefault();
        ev.stopImmediatePropagation();
      },
      { capture: true, passive: false, signal: abort.signal }
    );
  });

  T.cancelGesture = () => drag?.cancel();
  K.panels.push(T.cancelGesture);
  const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  function key(e) {
    if (drag) {
      if (e.key === 'Escape') {
        e.preventDefault();
        drag.cancel();
      } else if (e.key === 'Shift' || e.key === 'Alt') drag.preview(e);
      else if (e.metaKey || e.ctrlKey) drag.cancel();
      return;
    }
    if (
      e.type !== 'keydown' ||
      !K.acceptsKey('mapping', e) ||
      ui.view !== 'touch' ||
      !stage.offsetWidth ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      document.querySelector('dialog[open]') ||
      e.target.closest('input,select,textarea,[contenteditable],summary,[role=separator]')
    )
      return;
    const c = K.ctx,
      n = T.owner(c, ui.key);
    if (!n) return;
    if (e.key === 'Escape') return clearSelection();
    if (!Object.hasOwn(arrows, e.key) || !editable(n)) return;
    e.preventDefault();
    const [x, y] = arrows[e.key],
      step = e.shiftKey ? 10 : 1;
    const moving = T.selected(c).filter(editable);
    if (T.blocked(c, moving, x ? ['x'] : ['y'])) return;
    const entries = moving.map((v) => [v, T.project(v, T.screen(c))]);
    update(() => moveBy(c, entries, { x: x * step, y: y * step }));
  }
  window.addEventListener('keydown', key);
  window.addEventListener('keyup', key);
})();
