'use strict';
window.UID.readerModule(() => {
  const U = window.UID;
  const modes = {
    free: '自由定位',
    row: '横向',
    column: '纵向',
    grid: '网格',
    wrap: '自动换行',
    ring: '环形'
  };
  const align = { start: 0, center: 0.5, end: 1 };
  function intersect(a, b) {
    if (!a || !b) return a || b;
    const x = Math.max(a.x, b.x),
      y = Math.max(a.y, b.y);
    return {
      x,
      y,
      w: Math.max(0, Math.min(a.x + a.w, b.x + b.w) - x),
      h: Math.max(0, Math.min(a.y + a.h, b.y + b.h) - y)
    };
  }
  function positions(items, box, s) {
    const gap = s.gap || 0,
      pad = s.padding || 0,
      factor = align[s.align] ?? 0;
    const x = box.x + pad,
      y = box.y + pad,
      w = Math.max(0, box.w - pad * 2),
      h = Math.max(0, box.h - pad * 2);
    const output = new Map();
    const put = (m, x, y) => output.set(m.id, { x, y });
    if (s.mode === 'ring') {
      const radius =
        s.radius || Math.max(0, (Math.min(w, h) - Math.max(...items.map((m) => Math.max(m.w, m.h)))) / 2);
      items.forEach((m, i) => {
        const angle = ((s.angle || 0) * Math.PI) / 180 + (i * 2 * Math.PI) / items.length;
        put(m, x + w / 2 + radius * Math.sin(angle), y + h / 2 - radius * Math.cos(angle));
      });
    } else if (s.mode === 'grid') {
      const cell = s.cell || Math.max(...items.map((m) => m.w));
      const cols = s.columns || Math.max(1, Math.floor((w + gap) / (cell + gap)));
      const cw = (w + gap) / cols - gap,
        ch = Math.max(...items.map((m) => m.h));
      items.forEach((m, i) =>
        put(
          m,
          x + (i % cols) * (cw + gap) + m.w / 2 + factor * (cw - m.w),
          y + Math.floor(i / cols) * (ch + gap) + m.h / 2 + factor * (ch - m.h)
        )
      );
    } else if (s.mode === 'column') {
      let top = y;
      for (const item of items) {
        put(item, x + item.w / 2 + (w - item.w) * factor, top + item.h / 2);
        top += item.h + gap;
      }
    } else {
      let left = x,
        top = y,
        high = 0;
      for (const item of items) {
        if (s.mode === 'wrap' && left > x && left + item.w > x + w) {
          top += high + gap;
          left = x;
          high = 0;
        }
        put(item, left + item.w / 2, top + item.h / 2 + (s.mode === 'row' ? (h - item.h) * factor : 0));
        high = Math.max(item.h, high);
        left += item.w + gap;
      }
    }
    return output;
  }
  function arrangeChild(c, n, a, parent, d, clean, depth) {
    const rule = parent.arrange;
    if (parent.clipBox || rule?.clip)
      a.clipBox = intersect(
        parent.clipBox,
        rule?.clip ? { x: parent.x, y: parent.y, w: parent.w, h: parent.h } : null
      );
    if (!rule || a.hidden) return;
    if (rule.mode !== 'free') {
      const key = U.scrollKey?.(n) ?? n.parentId;
      let spots = c.arranged?.get(key);
      if (!spots) {
        const family = U.nodeOwner(c, n)
          .nodes.filter((m) => m.parentId === n.parentId && U.exists(c, m))
          .map((m) => U.project(c, m, d, clean, depth, parent))
          .filter((m) => !m.hidden);
        spots = positions(family, parent, rule);
        c.arranged?.set(key, spots);
      }
      Object.assign(a, spots.get(n.id));
      a.arranged = true;
    }
    const scroll = c.settings.scroll?.[U.scrollKey?.(n) ?? n.parentId] ?? rule.scroll ?? 0;
    if (rule.mode === 'row') a.x -= scroll;
    else a.y -= scroll;
    const [l, t, r, b] = U.bounds(a);
    a.overflow =
      l < parent.x - 0.01 ||
      t < parent.y - 0.01 ||
      r > parent.x + parent.w + 0.01 ||
      b > parent.y + parent.h + 0.01;
  }
  // Keep offscreen rows in the layout so keyboard focus can scroll them back into view.
  function visibleBounds(a, padding = 0) {
    const b = U.bounds(a),
      clip = a.clipBox;
    if (!clip) return b;
    const left = Math.max(clip.x, b[0] - padding),
      top = Math.max(clip.y, b[1] - padding);
    const right = Math.min(clip.x + clip.w, b[2] + padding),
      bottom = Math.min(clip.y + clip.h, b[3] + padding);
    if (right > left && bottom > top) return [left, top, right, bottom];
  }
  function clipSVG(a, key, body) {
    const box = a.clipBox;
    if (!box) return body;
    return `<defs><clipPath id="${key}"><rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}"/></clipPath></defs><g clip-path="url(#${key})">${body}</g>`;
  }
  U.presenters = [];
  U.composers = [];
  function compose(c, d = U.screen(c)) {
    c.arranged = new Map();
    try {
      delete c.readings;
      delete c.worlds;
      const rows = U.visibleNodes(c)
        .map((n, i) => ({ n, i, id: U.viewId(c, n), a: U.project(c, n, d) }))
        .map((r) => {
          for (const fn of U.presenters) fn(c, r, d);
          return r;
        });
      for (const fn of U.composers) fn(c, rows, d);
      return rows.sort((a, b) => (a.a.z ?? a.i) - (b.a.z ?? b.i));
    } finally {
      delete c.arranged;
    }
  }
  U.validators.push((state) => {
    for (const n of U.allNodes(state))
      if (n.arrange) {
        const r = n.arrange;
        U.check(
          n.type === '容器' &&
            Object.hasOwn(modes, r.mode) &&
            Object.hasOwn(align, r.align || 'start') &&
            ['gap', 'cell', 'padding', 'radius', 'scroll', 'columns'].every(
              (k) => r[k] == null || (Number.isFinite(r[k]) && r[k] >= 0)
            ) &&
            Number.isInteger(r.columns || 0) &&
            Number.isFinite(r.angle || 0),
          '容器排列无效'
        );
      }
  });
  Object.assign(U, { modes, arrangeChild, visibleBounds, clipSVG, compose });
});
