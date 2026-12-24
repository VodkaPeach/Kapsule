'use strict';
(() => {
  const X = window.WorkspaceIO;
  const { copy, check, token } = X;
  function branch(loops, ids, tree) {
    const set = new Set(ids);
    if (tree === 'family') {
      for (const id of set) {
        const parent = loops.find((l) => l.id === id)?.parent;
        if (parent) set.add(parent);
      }
    }
    if (tree === 'family' || tree === 'children')
      for (const id of set) for (const l of loops) if (l.parent === id) set.add(l.id);
    return set;
  }
  X.exporters.cycle = (a, scope, ids, opt, s) => {
    const all = scope === 'all',
      selected = branch(a.loops, ids, opt.tree);
    const loops = a.loops.filter((l) => all || selected.has(l.id));
    const pick = (k) => a[k].filter((r) => all || loops.some((l) => l[k].includes(r.id)));
    const phases = pick('phases'),
      flows = pick('flows');
    const systemIds = new Set(phases.flatMap((p) => p.systems));
    const attachments = (opt.attachments || []).filter((id) => systemIds.has(id));
    const part = attachments.length ? X.graphPart(a, 'systems', attachments) : {};
    const refs = new Map();
    function add(kind, id, name) {
      refs.set(token(kind, id), { kind, id, name: name || id });
    }
    for (const id of systemIds) add('system', id, a.systems.find((x) => x.id === id)?.name);
    for (const l of loops)
      if (l.parent && !loops.some((r) => r.id === l.parent))
        add('parent', l.parent, a.loops.find((r) => r.id === l.parent)?.name);
    for (const p of s.exchange?.pending || []) {
      const owner = (p.kind === 'system' ? phases : loops).find((r) => r.id === p.owner);
      if (!owner) continue;
      add(p.kind, p.key, p.name);
      if (p.kind === 'system') owner.systems.push(p.key);
      else owner.parent = p.key;
    }
    const out = { ...part, loops, phases, flows, refs: [...refs.values()] };
    if (attachments.length) out.attachments = attachments;
    const items = new Set([
      ...phases.flatMap((p) => p.capsules),
      ...flows.flatMap((f) => f.media),
      ...(part.items || []).map((i) => i.id)
    ]);
    X.dependencies(out, a, items, 'cycle');
    return out;
  };
  X.attach = (d, opt) => {
    const selected = d.attachments.filter((id) => opt.attachments?.includes(id));
    const graph = X.graphPart(d, 'systems', selected);
    const ids = new Set([
      ...d.phases.flatMap((p) => p.capsules || []),
      ...d.flows.flatMap((f) => f.media || []),
      ...graph.items.map((i) => i.id)
    ]);
    X.dependencies(graph, d, ids, 'cycle');
    Object.assign(d, graph);
  };
  X.bindReference = (exchange, pending, id) => {
    const { source, key } = pending,
      kind = pending.kind === 'system' ? 'systems' : 'loops';
    const link = exchange.links.find((l) => l.source === source && l.kind === kind && l.key === key);
    if (!link) exchange.links.push({ source, kind, key, id, base: {}, reference: true });
    else if (link.reference) link.id = id;
  };
  function external(c, owner, kind, id) {
    const k = kind === 'system' ? 'systems' : 'loops';
    const key = token(kind, id);
    const info = c.d.refs?.find((r) => r.kind === kind && r.id === id);
    const found = c.m.resolve(k, id);
    if (found && (c.included[k].has(found) || c.out[k].some((a) => a.id === found))) return found;
    const name = info?.name || id;
    const options = c.out[k];
    const suggestion = options.filter((r) => r.name === name);
    const selection = c.opt.matches?.[key] ?? (suggestion.length === 1 ? suggestion[0].id : '');
    if (!c.choices.some((r) => r.t === key))
      c.choices.push({ t: key, r: { id, name }, k, candidates: options, selection, pending: true });
    if (selection) {
      X.bindReference(c.exchange, { source: c.m.source, key: id, kind }, selection);
      return selection;
    }
    c.warnings.push(name + ' · 待关联' + (kind === 'system' ? '封闭系统' : '父环路'));
    if (!c.exchange.pending.some((p) => p.owner === owner && p.key === id && p.kind === kind))
      c.exchange.pending.push({ source: c.m.source, owner, key: id, kind, name });
    return '';
  }
  X.adapters.phases = (c, r, p) => {
    const owner = c.ref('phases', r.id);
    if (r.systems) {
      c.exchange.pending = c.exchange.pending.filter((a) => a.owner !== owner || a.kind !== 'system');
      r.systems = r.systems.map((id) => external(c, owner, 'system', id)).filter(Boolean);
    }
    if (r.capsules) r.capsules = r.capsules.map((id) => c.ref('items', id));
    return p ? r : { kind: 'normal', systems: [], capsules: [], ...r };
  };
  X.adapters.flows = (c, r, p) => {
    for (const k of ['from', 'to']) if (r[k]) r[k] = c.ref('phases', r[k]);
    if (r.media) r.media = r.media.map((id) => c.ref('items', id));
    return p ? r : { label: '', sign: '→', media: [], ...r };
  };
  X.adapters.loops = (c, r, p) => {
    if ('parent' in r) {
      const owner = c.ref('loops', r.id);
      c.exchange.pending = c.exchange.pending.filter((a) => a.owner !== owner || a.kind !== 'parent');
      if (r.parent) r.parent = external(c, owner, 'parent', r.parent);
    }
    if (r.start) r.start = c.ref('phases', r.start);
    for (const key of ['phases', 'flows', 'defaults'])
      if (r[key]) r[key] = r[key].map((id) => c.ref(key === 'phases' ? 'phases' : 'flows', id));
    return p
      ? r
      : {
          level: '微',
          parent: '',
          color: X.tint(c, 'loops', r),
          start: r.phases?.[0] || '',
          phases: [],
          flows: [],
          defaults: [],
          ...r
        };
  };
  X.finishCycle = (c) => {
    const a = c.out;
    c.exchange.pending = c.exchange.pending.filter((p) =>
      (p.kind === 'system' ? a.phases : a.loops).some((r) => r.id === p.owner)
    );
    for (const pending of c.exchange.pending.slice()) {
      const system = pending.kind === 'system',
        kind = system ? 'systems' : 'loops';
      const target = (system ? a.phases : a.loops).find((r) => r.id === pending.owner);
      if (!target) continue;
      const choices = a[kind].filter((r) => r.id !== target.id);
      const t = token('pending', pending.owner + ':' + pending.key);
      const like = choices.filter((r) => r.name === pending.name && c.included[kind].has(r.id));
      if (!like.length && !c.opt.matches?.[t]) continue;
      const selection = c.opt.matches?.[t] ?? (like.length === 1 ? like[0].id : '');
      c.choices.push({
        t,
        k: kind,
        r: { name: pending.name },
        candidates: choices,
        pending: true,
        selection
      });
      if (!selection) continue;
      if (system) target.systems = [...new Set([...target.systems, selection])];
      else target.parent = selection;
      X.bindReference(c.exchange, pending, selection);
      c.exchange.pending.splice(c.exchange.pending.indexOf(pending), 1);
    }
    for (const l of a.loops) {
      if (!c.included.loops.has(l.id)) continue;
      check(!l.start || l.phases.includes(l.start), l.name + ' 起点不在环路内');
      const fs = l.flows.map((id) => a.flows.find((r) => r.id === id));
      check(
        fs.every((f) => f && l.phases.includes(f.from) && l.phases.includes(f.to)) &&
          l.defaults.every((id) => l.flows.includes(id)),
        l.name + ' 流转端点或默认分支无效'
      );
    }
    for (const f of a.flows)
      if (c.included.flows.has(f.id))
        check(
          [f.from, f.to].every((id) => a.phases.some((p) => p.id === id)),
          '流转端点不存在'
        );
  };
  function arrange(cycle, move) {
    const placed = cycle.phases.filter((p) => !move.has(p.id));
    const start = placed.length ? Math.max(...placed.map((p) => p.x)) + 460 : 80;
    let x = start;
    const layers = ['微', '中', '外'];
    for (const l of [...cycle.loops].sort((a, b) => layers.indexOf(a.level) - layers.indexOf(b.level))) {
      const path = new Set(),
        steps = cycle.flows.filter((f) => l.flows.includes(f.id));
      let at = l.start || l.phases[0];
      while (at && !path.has(at)) {
        path.add(at);
        const out = steps.filter((f) => f.from === at);
        at = (out.find((f) => l.defaults.includes(f.id)) || out[0])?.to;
      }
      const order = [...new Set([...path, ...l.phases])]
        .map((id) => cycle.phases.find((p) => p.id === id))
        .filter(Boolean);
      const radius = Math.max(210, order.length * 65) + Math.max(0, layers.indexOf(l.level)) * 55;
      const anchor = order.find((p) => placed.includes(p));
      const cx = anchor ? anchor.x + radius + 80 : x + radius,
        cy = anchor ? anchor.y + radius : 120 + radius;
      for (const [i, p] of order.entries()) {
        if (!move.delete(p.id)) continue;
        const angle = (i * 2 * Math.PI) / order.length - (order.length === 2 ? Math.PI : Math.PI / 2);
        const r = radius + (p.kind === 'exit' ? 200 : !path.has(p.id) ? 120 : 0);
        p.x = Math.round(cx + Math.cos(angle) * r);
        p.y = Math.round(cy + Math.sin(angle) * r);
        while (
          placed.some(
            (b) =>
              Math.abs(p.x - b.x) < 280 &&
              Math.abs(p.y - b.y) < 130 + 22 * ((p.systems?.length || 0) + (b.capsules?.length || 0))
          )
        )
          p.y += 170;
        placed.push(p);
      }
      x += radius * 2 + 440;
    }
    let y = 80;
    for (const p of cycle.phases)
      if (move.has(p.id)) {
        p.x = x;
        p.y = y;
        y += 180;
      }
  }
  X.arrange = arrange;
  X.phaseLayout = (c) => {
    const move = new Set(
      c.out.phases
        .filter(
          (p) =>
            c.included.phases.has(p.id) &&
            (!Number.isFinite(p.x) ||
              !Number.isFinite(p.y) ||
              (c.opt.layout === 'reset' &&
                !c.out.loops.some((l) => !c.included.loops.has(l.id) && l.phases.includes(p.id))))
        )
        .map((p) => p.id)
    );
    if (move.size) arrange(c.out, move);
  };
})();
