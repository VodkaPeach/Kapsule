'use strict';
(() => {
  const X = window.WorkspaceIO;
  const { copy, check, adapters, token, baseOf } = X;
  const palette = ['#2563eb', '#0f766e', '#b45309', '#7c3aed', '#be123c', '#0284c7'];
  const tint = (ctx, k, r) => palette[ctx.d[k].indexOf(ctx.d[k].find((a) => a.id === r.id)) % palette.length];
  const color = (k) => (c, r, p) => (p ? r : { color: tint(c, k, r), ...r });
  adapters.groups = color('groups');
  adapters.relationTypes = (c, r, p) =>
    p ? r : { direction: 'forward', dash: 'solid', ...color('relationTypes')(c, r, p) };
  adapters.items = (c, r, p) => {
    if (c.d.workspace === 'level') X.translateLevel('items', r, c.ref);
    else {
      // Behavior may carry only the referenced ranges of a new subject. An existing level remains authoritative.
      if(c.d.workspace==='behavior'&&!p&&r.appearance?.ranges)r.appearance={ranges:r.appearance.ranges};
      else delete r.appearance;
      delete r.engineRefs;
      if (['progression', 'economy', 'behavior'].includes(c.d.workspace)) X.translateLevel('items', r, c.ref);
    }
    if (r.groupId) r.groupId = c.ref('groups', r.groupId);
    return p ? r : { groupId: null, tags: [], attrs: [], notes: '', summary: '', ...r };
  };
  adapters.instances = (c, r, p) => {
    if (r.capsuleId) r.capsuleId = c.ref('items', r.capsuleId);
    return r;
  };
  adapters.edges = (c, r, p) => {
    for (const key of ['from', 'to']) if (r[key]) r[key] = c.ref('instances', r[key]);
    if (r.relationTypeId) {
      const type = c.d.relationTypes.find((t) => t.id === r.relationTypeId);
      if (!r.direction && !p) r.direction = type?.direction || 'forward';
      r.relationTypeId = c.ref('relationTypes', r.relationTypeId);
    }
    return p ? r : { label: '', notes: '', ...r };
  };
  adapters.systems = (c, r, p) => {
    if (r.nodeIds) r.nodeIds = r.nodeIds.map((id) => c.ref('instances', id));
    return p ? r : { notes: '', ...color('systems')(c, r, p) };
  };
  function dependencies(out, a, ids, w) {
    out.items = a.items
      .filter((i) => ids.has(i.id))
      .map((i) => {
        const item = copy(i);
        if (w !== 'mapping') delete item.mappingColor;
        if (w !== 'level') {
          if(w==='behavior'&&item.appearance?.ranges)item.appearance={ranges:item.appearance.ranges};
          else delete item.appearance;
          delete item.engineRefs;
        }
        return item;
      });
    const groups = new Set(out.items.map((i) => i.groupId));
    out.groups = a.groups.filter((g) => groups.has(g.id));
  }
  function graphPart(a, scope, selected, expand = false) {
    const all = scope === 'all',
      ids = new Set(selected);
    const members = new Set(
      scope === 'systems' ? a.systems.filter((s) => ids.has(s.id)).flatMap((s) => s.nodeIds) : selected
    );
    if (expand)
      for (const s of a.systems)
        if (s.nodeIds.some((id) => members.has(id))) s.nodeIds.forEach((id) => members.add(id));
    const instances = a.instances.filter((n) => all || members.has(n.id));
    const edges = a.edges.filter((e) => all || (members.has(e.from) && members.has(e.to)));
    const types = new Set(edges.map((e) => e.relationTypeId));
    const out = {
      instances,
      edges,
      systems: a.systems.filter((s) => all || s.nodeIds.every((id) => members.has(id))),
      relationTypes: a.relationTypes.filter((t) => all || types.has(t.id))
    };
    dependencies(out, a, new Set(all ? a.items.map((i) => i.id) : instances.map((n) => n.capsuleId)), 'graph');
    if (all) out.groups = a.groups;
    return out;
  }
  function exportData(s, w, opt = {}) {
    if (w === 'writing') return window.GW.exportFile(s, opt);
    const scope = opt.scope || 'all',
      ids = opt.ids || [],
      a = X.rows(s);
    check(scope === 'all' || ids.length, '请选择要导出的内容');
    if (w === 'mapping' && !a.plans.length && scope === 'all')
      a.plans.push({ id: 'default-plan', name: '默认方案', scenes: [], bindings: [] });
    const part = X.exporters[w](a, scope, ids, opt, s);
    if (w !== 'level')
      for (const a of part.items || []) {
        if(w!=='behavior')delete a.appearance;
        delete a.engineRefs;
      }
    if (opt.sharedBookmarks && s.workbench?.bookmarks?.length) {
      const marks = window.KapsuleWorkbench.forExport(s, w, scope, part);
      if (marks.length) part.sharedBookmarks = X.copy(marks);
    }
    const source = s.exchange?.source || opt.source;
    const baseline = {};
    for (const k of X.kinds) for (const r of part[k] || []) baseline[token(k, r.id)] = baseOf(r, k);
    return {
      ...X.defaults,
      workspace: w,
      name: s.meta.title,
      scope,
      mode: 'full',
      source,
      ...part,
      baseline
    };
  }
  X.exporters = { graph: (a, scope, ids, opt) => graphPart(a, scope, ids, opt.expand) };
  function graphLayout(ctx) {
    const { out, opt, included } = ctx;
    const all = out.instances;
    const move = new Set(
      all
        .filter(
          (n) =>
            included.instances.has(n.id) &&
            (opt.layout === 'reset' || !Number.isFinite(n.x) || !Number.isFinite(n.y))
        )
        .map((n) => n.id)
    );
    if (!move.size) return;
    const boxes = all.filter((n) => !move.has(n.id));
    const member = new Map(out.systems.flatMap((s) => s.nodeIds.map((id) => [id, s])));
    const outside = all.filter((n) => !member.has(n.id)).map((n) => n.id);
    const by = new Map(all.map((n) => [n.id, n]));
    const arcs = out.edges.map((e) => (e.direction === 'backward' ? [e.to, e.from] : [e.from, e.to]));
    let left = boxes.length ? Math.max(...boxes.map((n) => n.x)) + 500 : 100,
      top = 120,
      row = 0;
    for (const group of [...out.systems, { nodeIds: outside }]) {
      const fixed = group.nodeIds.map((id) => by.get(id)).filter((n) => n && !move.has(n.id));
      const pending = new Set(group.nodeIds.filter((id) => move.has(id)));
      let x = left,
        y = top;
      if (fixed.length && group.id) {
        x = Math.min(...fixed.map((n) => n.x));
        y = Math.max(...fixed.map((n) => n.y)) + 220;
      }
      let bottom = y;
      while (pending.size) {
        const blocked = new Set(arcs.filter(([f]) => pending.has(f)).map(([, t]) => t));
        const layer = [...pending].filter((id) => !blocked.has(id));
        if (!layer.length) layer.push(pending.values().next().value);
        let line = y;
        for (const id of layer) {
          const n = by.get(id);
          while (boxes.some((b) => Math.abs(b.x - x) < 320 && Math.abs(b.y - line) < 180)) line += 200;
          Object.assign(n, { x, y: line });
          boxes.push(n);
          pending.delete(id);
          line += 200;
        }
        bottom = Math.max(bottom, line);
        x += 360;
      }
      if (!fixed.length || !group.id) {
        left = x + 140;
        row = Math.max(row, bottom);
        if (left > 1800) {
          left = 100;
          top = row + 160;
        }
      }
    }
  }
  function separateNew(c, k) {
    if (['file', 'reset'].includes(c.opt.layout)) return;
    const existing = c.m.original[k];
    const added = c.out[k].filter(
      (n) => !existing.some((a) => a.id === n.id) && Number.isFinite(n.x) && Number.isFinite(n.y)
    );
    if (!added.some((n) => existing.some((a) => Math.abs(n.x - a.x) < 300 && Math.abs(n.y - a.y) < 160)))
      return;
    const offset = Math.max(...existing.map((n) => n.x)) + 440 - Math.min(...added.map((n) => n.x));
    for (const n of added) n.x += offset;
  }
  X.layout = (c) => {
    separateNew(c, 'instances');
    separateNew(c, 'phases');
    graphLayout(c);
    X.phaseLayout(c);
  };
  Object.assign(X, { dependencies, graphPart, exportData, tint });
})();
