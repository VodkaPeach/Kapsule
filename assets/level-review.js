'use strict';
(() => {
  const L = window.LD;
  // Selection keys belong to the input, not the temporary IDs assigned while previewing.
  function reviewEntries(state, c) {
    const X = window.WorkspaceIO,
      { d, m } = c;
    const sources = new Map(),
      conflicts = new Map(),
      entries = new Map();
    const map = (kind, id) => X.token(kind, id);
    for (const f of c.conflicts) {
      if (!conflicts.has(f.owner)) conflicts.set(f.owner, []);
      conflicts.get(f.owner).push(f);
    }
    for (const kind of X.allowed.level) {
      for (const r of d[kind]) sources.set(map(kind, m.resolve(kind, r.id)), { key: map(kind, r.id), row: r });
      for (const id of d.delete?.[kind] || [])
        sources.set(map(kind, m.resolve(kind, id)), { key: map(kind, id), remove: true });
    }
    const itemMap = L.byId([...state.items, ...c.result.items]);
    const objects = L.byId([...state.levelDesign.objects, ...c.result.levelDesign.objects]);
    const areas = (o) => {
      const a = [],
        seen = new Set();
      for (let r = o; r && !seen.has(r.id); r = objects.get(r.areaId)) {
        seen.add(r.id);
        if (r.kind === 'area') a.push(r.id);
      }
      return a;
    };
    const add = (k, id, before, after, title, action) => {
      const local = map(k, id),
        entry = sources.get(local);
      const key = entry?.key || local;
      const issues = conflicts.get(key) || [];
      if (action === '复用' && !issues.length) return;
      const r = after || before;
      if (!r) return;
      const diffKeys = [...new Set([...Object.keys(before || {}), ...Object.keys(after || {})])].filter(
        (a) => X.canonical(before?.[a]) !== X.canonical(after?.[a])
      );
      const moved = before && after && diffKeys.some((a) => ['x', 'y', 'floorId'].includes(a));
      const attrs = before && after && diffKeys.some((a) => !['x', 'y', 'floorId', 'updated'].includes(a));
      const areaKeys = new Set();
      for (const o of [before, after])
        if (o) {
          if (k === 'objects') for (const id of areas(o)) areaKeys.add(id);
          else
            for (const a of [o.areaId, o.from, o.to, o.objectId, o.event?.objectId, o.event?.areaId]) {
              for (const id of areas(objects.get(a))) areaKeys.add(id);
            }
        }
      let name = k === 'objects' ? L.title(r, itemMap) : X.name(r);
      if (k === 'patrols' && !r.name) {
        const o = objects.get(r.objectId);
        if (o) name = L.title(o, itemMap);
      }
      const kind = issues.length ? 'conflict' : !before ? 'add' : !after ? 'remove' : moved ? 'move' : 'edit';
      const selectable = !!entry || c.opt.mode === 'replace';
      entries.set(key, {
        key,
        k,
        id,
        before,
        after,
        kind,
        moved,
        attrs,
        name,
        title,
        action,
        fields: diffKeys,
        areas: [...areaKeys],
        selectable,
        issues
      });
    };
    for (const r of c.changes) add(r.k, r.id, r.before, r.after, r.title, r.action);
    for (const [source, entry] of sources)
      if (!entries.has(entry.key) && conflicts.has(entry.key)) {
        const [k, id] = JSON.parse(source);
        const a = m.original[k].find((r) => r.id === id);
        add(
          k,
          id,
          a,
          entry.remove ? undefined : entry.row,
          X.labels[k] + ' · ' + X.name(a || entry.row),
          entry.remove ? '删除' : '更新'
        );
      }
    return [...entries.values()];
  }
  function planReview(state, raw, opt) {
    const X = window.WorkspaceIO;
    const settings = { ...opt, review: false, reject: [], created: opt.created || {} };
    const original = X.preview(state, raw, settings);
    const rows = reviewEntries(state, original),
      rejected = new Set(opt.reject || []);
    const automatic = new Set();
    let result = original;
    if (rejected.size) {
      const { d, m } = original,
        items = L.byId(d.items),
        queue = [],
        reverse = new Map();
      // Dropping a new parent also drops new contents which cannot be applied without that parent.
      for (const k of X.allowed.level)
        for (const r of d[k]) {
          const owner = X.token(k, r.id);
          if (rejected.has(owner) && !m.hits.get(owner)?.local) queue.push(owner);
          L.refsFor(k, r, items, (kind, id, optional) => {
            if (optional) return;
            const key = X.token(kind, id);
            if (!reverse.has(key)) reverse.set(key, []);
            reverse.get(key).push(owner);
          });
        }
      for (const key of queue)
        for (const owner of reverse.get(key) || []) {
          if (rejected.has(owner)) continue;
          rejected.add(owner);
          automatic.add(owner);
          if (!m.hits.get(owner)?.local) queue.push(owner);
        }
      result = X.preview(state, raw, { ...settings, omit: rejected });
    }
    result.review = { rows, rejected, automatic, proposal: original.result };
    return result;
  }
  function omitRows(d, m, opt) {
    const X = window.WorkspaceIO,
      kept = [];
    for (const k of X.allowed.level) {
      d[k] = d[k].filter((r) => !opt.omit.has(X.token(k, r.id)));
      if (d.delete?.[k]) d.delete[k] = d.delete[k].filter((id) => !opt.omit.has(X.token(k, id)));
    }
    if (opt.mode === 'replace')
      for (const key of opt.omit) {
        const [k, id] = JSON.parse(key);
        if (X.allowed.level.includes(k)) kept.push([k, m.resolve(k, id) || id]);
      }
    return kept;
  }
  Object.assign(L, { planReview, omitRows, reviewEntries });
})();
