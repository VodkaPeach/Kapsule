'use strict';
window.UID.readerModule(() => {
  const U = window.UID;
  const vectors = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
  const pageId = (r) => r.n.pageId || '';
  const actionable = (a) => !a.hidden && !a.disabled && (!a.transparent || a.interaction?.transparent);
  const enabled = (r) => actionable(r.a) && !r.a.transparent && r.a.interaction?.focus;
  const spot = (a) => [a.x, a.y];
  const dist = (a, b) => Math.hypot(a.x - b[0], a.y - b[1]);
  function nextNode(rows, r, dir, loop = false) {
    const [dx, dy] = vectors[dir],
      manual = r.a.interaction?.directions?.[dir];
    const specified = manual && rows.find((v) => v.n.id === manual);
    if (specified) return specified;
    const group = r.a.interaction?.group;
    const same = rows.filter((v) => v !== r && (v.a.interaction?.group || '') === (group || ''));
    let winner,
      score = Infinity,
      far,
      wrap = Infinity;
    for (const v of same) {
      const x = v.a.x - r.a.x,
        y = v.a.y - r.a.y;
      const along = x * dx + y * dy,
        across = Math.abs(y * dx - x * dy);
      const value = Math.hypot(along, across) + across * 1.75;
      if (along > 0.5 && value < score) {
        score = value;
        winner = v;
      }
      if (along < -0.5 && along + across * 4 < wrap) {
        wrap = along + across * 4;
        far = v;
      }
    }
    return winner || (loop && far) || null;
  }
  function initial(rows, page, frame) {
    const chosen = (id) => id && rows.find((v) => v.n.id === id);
    return (
      chosen(frame.focus) ||
      (frame.last && rows.slice().sort((a, b) => dist(a.a, frame.last) - dist(b.a, frame.last))[0]) ||
      rows.find((v) => v.a.interaction?.cancel) ||
      chosen(page?.defaultNode) ||
      rows[0]
    );
  }
  function walkContext(c, w) {
    const scroll = Object.assign(Object.create(null), ...w.stack.map((f) => f.scroll));
    return {
      ...c,
      settings: {
        ...c.settings,
        flowId: w.flowId,
        walk: w,
        preview: w.preview,
        runtime: w.runtime,
        components: w.components,
        scroll,
        page: '',
        view: 'preview'
      }
    };
  }
  function walkFrame(c, w) {
    return (
      U.openFrames(walkContext(c, w))
        .reverse()
        .find((f) => !U.pageOf(c, f.pageId)?.passive) || w.stack[0]
    );
  }
  function canPass(p, capsuleId) {
    if (!p || p.input === 'pass') return true;
    const listed = !!capsuleId && p.allow?.some((a) => a.capsuleId === capsuleId);
    if (p.input === 'allow') return !!listed;
    if (p.input === 'deny') return !listed;
    return !p.input && p.passive;
  }
  function blocked(c, w, scope = '', capsuleId = '') {
    for (const f of U.openFrames(walkContext(c, w)).reverse()) {
      if (f.pageId === scope) return null;
      const p = U.pageOf(c, f.pageId);
      if (p && !canPass(p, capsuleId)) return p;
    }
    return { name: '入口未打开' };
  }
  const scrollKey = (n) => (n.pageId ? U.pageKey(n.pageId, n.parentId) : n.parentId);
  function reveal(c, f, r) {
    const { a, n } = r,
      clip = a.clipBox;
    if (!clip || !n.parentId) return;
    const parent = U.find(U.nodeOwner(c, n).nodes, n.parentId);
    const horizontal = parent?.arrange?.mode === 'row';
    const [l, t, end, b] = U.bounds(a);
    const start = horizontal ? l - clip.x : t - clip.y;
    const stop = horizontal ? end - clip.x - clip.w : b - clip.y - clip.h;
    const key = scrollKey(n),
      old = f.scroll[key] ?? parent?.arrange?.scroll ?? 0;
    if (start < 0 || stop > 0)
      Object.defineProperty(f.scroll, key, {
        value: Math.max(0, old + (start < 0 ? start : stop)),
        writable: true,
        enumerable: true,
        configurable: true
      });
  }
  function focus(c, w, dir, id) {
    const frame = walkFrame(c, w),
      p = U.pageOf(c, frame.pageId);
    const cc = walkContext(c, w);
    const local = () => U.compose(cc).filter((r) => pageId(r) === frame.pageId);
    let rows = local();
    const tabs = [...new Set(rows.map((r) => r.a.interaction?.tab).filter(Boolean))];
    if (tabs.length && (!tabs.includes(frame.tab) || dir === 'next' || dir === 'prev')) {
      frame.tab = !tabs.includes(frame.tab)
        ? tabs[0]
        : tabs[(tabs.indexOf(frame.tab) + (dir === 'next' ? 1 : -1) + tabs.length) % tabs.length];
      rows = local();
    }
    rows = rows.filter(enabled);
    let r = initial(rows, p, frame);
    if (id) r = rows.find((v) => v.n.id === id) || r;
    if (r && Object.hasOwn(vectors, dir)) r = nextNode(rows, r, dir, p?.loop) || r;
    frame.focus = r?.n.id || '';
    if (r) {
      frame.last = spot(r.a);
      if (dir || id || r.a.overflow) reveal(cc, frame, r);
    }
    w.components = { ...w.overrides };
    for (const item of w.stack) {
      if (item.focus && item === frame) {
        const key = item.pageId ? U.pageKey(item.pageId, item.focus) : item.focus;
        w.components[key] = { flags: [...(w.overrides?.[key]?.flags || []), '聚焦'] };
      }
    }
    return r;
  }
  function arrows(c, p) {
    const cc = { ...c, settings: { ...c.settings, walk: null, page: p?.id || '', runtime: null } };
    const rr = U.compose(cc).filter((r) => enabled(r) && pageId(r) === (p?.id || ''));
    return rr.map((r) => {
      const tab = r.a.interaction?.tab;
      const list = rr.filter((v) => !tab || !v.a.interaction?.tab || v.a.interaction.tab === tab);
      const to = {};
      for (const dir in vectors) {
        const other = nextNode(list, r, dir, p?.loop);
        if (other) to[dir] = other;
      }
      return { r, to };
    });
  }
  function unreachable(c, p) {
    const nodes = arrows(c, p),
      rows = nodes.map(({ r }) => r);
    const start = initial(rows, p, {});
    const edges = new Map(nodes.map(({ r, to }) => [r, Object.values(to)]));
    const seen = new Set([start]);
    for (const tab of new Set(rows.map((v) => v.a.interaction?.tab).filter(Boolean)))
      seen.add(
        initial(
          rows.filter((v) => v.a.interaction?.tab === tab),
          p,
          {}
        )
      );
    for (const r of seen) for (const next of edges.get(r) || []) seen.add(next);
    return rows.filter((r) => !seen.has(r)).map((r) => r.n);
  }
  Object.assign(U, {
    vectors,
    walkContext,
    walkFrame,
    canPass,
    blocked,
    actionable,
    focus,
    nextNode,
    scrollKey,
    arrows,
    unreachable
  });
});
