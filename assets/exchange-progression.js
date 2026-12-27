'use strict';
(() => {
  const X = window.WorkspaceIO,
    P = window.PG;
  const { check, copy, token } = X;
  const keys = P.collections;
  // A missing external target keeps the original reference, never a looser condition.
  function prepareProgression(d) {
    check(!d.delete?.items?.length && !d.delete?.groups?.length, '成长文件不能删除共享胶囊或分组');
    const refs = new Set();
    if (d.growthRefs !== undefined) {
      check(Array.isArray(d.growthRefs), 'growthRefs 应为列表');
      for (const r of d.growthRefs) {
        check(
          r &&
            ['items', 'levels', 'objects', ...keys].includes(r.kind) &&
            X.validId(r.id) &&
            P.valid(r.name) &&
            (r.source === undefined || X.validId(r.source)) &&
            !refs.has(token(r.kind, r.id)),
          'growthRefs 需要唯一的对象身份和名称'
        );
        refs.add(token(r.kind, r.id));
      }
    }
    for (const k of keys) {
      X.index((d[k] ??= []), k);
      for (const r of d[k])
        if (Object.hasOwn(r, 'unset')) {
          check(
            d.mode === 'delta' &&
              Array.isArray(r.unset) &&
              r.unset.every((f) => P.optionalFields?.[k]?.includes(f) && !Object.hasOwn(r, f)),
            '只能在增量中移除未同时赋值的可选字段'
          );
        }
    }
    if (d.mode === 'full') {
      if (d.scope !== 'all' && d.scope !== 'selection')
        check(d[d.scope].length, '请选择' + P.labels[d.scope]);
      const paths = new Set(
        d.growthPaths.filter((p) => p.purpose !== 'active' && !p.at).map((p) => p.itemId)
      );
      for (const n of d.growthItems) {
        if (!n.graphId && d.growthGraphs.length === 1) n.graphId = d.growthGraphs[0].id;
        if (!paths.has(n.id)) d.growthPaths.push({ id: n.id, itemId: n.id });
      }
    }
    P.prepareExtra?.(d);
  }
  function translateGrowth(k, r, ref, full = r) {
    const owner = P.owners[k];
    if (owner && r[owner[0]]) r[owner[0]] = ref(owner[1], r[owner[0]]);
    const t = P.target(k, full);
    if (t && r[t[0]]) r[t[0]] = ref(t[1], r[t[0]]);
    P.translateExtra?.(k, r, ref, full);
    return r;
  }
  for (const k of keys)
    X.adapters[k] = (c, r, prev) => {
      const full = { ...(prev || P.defaults[k]()), ...r };
      const t = P.target(k, full);
      if (k === 'growthChecks' && r.pathId) {
        if (!c.ref.maybe('growthPaths', r.pathId)) {
          const key = r.pathId,
            name = c.d.growthRefs?.find((v) => v.kind === 'growthPaths' && v.id === key)?.name || key;
          r.pendingPath = { key, name, source: c.m.source };
          r.pathId = '';
          c.warnings.push('指定路线的途径待解析 · ' + name);
        } else if (prev?.pendingPath) r.pendingPath = null;
      }
      if (k === 'growthEffects' && r.requirePathId) {
        if (!c.ref.maybe('growthPaths', r.requirePathId)) {
          const key = r.requirePathId,
            name = c.d.growthRefs?.find((v) => v.kind === 'growthPaths' && v.id === key)?.name || key;
          r.pendingGate = { key, name, source: c.m.source };
          r.requirePathId = '';
          c.warnings.push('再次领取前置待解析 · ' + name);
        } else if (prev?.pendingGate) r.pendingGate = null;
      }
      if (t && r[t[0]]) {
        const [key, kind] = t,
          value = r[key];
        const hint = c.d.growthRefs?.find((a) => a.kind === kind && a.id === value);
        let resolved = c.ref.maybe(kind, value);
        if (!resolved && hint?.source && ['objects', 'levels'].includes(kind))
          resolved = c.exchange.links.find(
            (l) => l.source === hint.source && l.kind === kind && l.key === value
          )?.id;
        if (resolved && !c.included[kind].has(resolved) && !c.positions[kind].has(resolved)) resolved = null;
        if (
          resolved &&
          kind === 'objects' &&
          c.out.objects[c.positions.objects.get(resolved)]?.kind !== 'area'
        )
          resolved = null;
        if (!resolved) {
          r.pending = { key: value, name: hint?.name || value, source: hint?.source || c.m.source };
          r[key] = '';
        } else if (prev?.pending) r.pending = null;
        translateGrowth(
          k,
          r,
          (type, id) => (type === kind && id === value ? resolved : c.ref(type, id)),
          full
        );
      } else translateGrowth(k, r, c.ref, full);
      if (!prev) r = { ...P.defaults[k](), ...r };
      return r;
    };
  function growthOwners(k, r, a) {
    const ids = [];
    while (r) {
      ids.push(r.id);
      if (!P.owners[k]) break;
      const [key, kind] = P.owners[k];
      r = a[kind].get(r[key]);
      k = kind;
    }
    return ids;
  }
  function growthImpact(c, k, prev, users) {
    if (
      !['items', 'growthItems', 'growthCurves', 'growthShared', 'growthTracks', 'growthStats'].includes(k) ||
      !c.s.progression
    )
      return;
    const a = (c.growthIndex ??= P.index(c.s));
    if (k === 'growthCurves') {
      for (const { r, item, k: kind } of a.curveUsers(prev.id))
        if (!c.included[kind].has(r.id))
          users.push((item?.name || r.name || a.caption('growthTracks', r.trackId)) + ' · ' + P.labels[kind]);
    }
    if (k === 'growthShared')
      for (const n of a.ruleUsers(prev.id)) if (!c.included.growthItems.has(n.id)) users.push(n.name);
    if (k === 'growthStats')
      for (const r of a.d.growthEffects)
        if (r.kind === 'stat' && r.key === prev.name && !c.included.growthEffects.has(r.id))
          users.push(a.caption('growthItems', r.itemId));
    for (const entry of a.uses(k, prev.id)) {
      if (c.included[entry.k].has(entry.r.id)) continue;
      users.push(P.referenceName(a, entry));
    }
  }
  function removeGrowthRows(c, remove) {
    const { out, d, included, opt } = c;
    if (!out.growthGraphs?.length && !out.growthItems?.length && !keys.some((k) => out[k].length)) return;
    if (d.workspace === 'progression' && opt.mode === 'replace' && d.scope === 'growthGraphs') {
      const within = P.dependents(out, { growthGraphs: included.growthGraphs });
      for (const k of keys) for (const id of within[k] || []) if (!included[k].has(id)) remove[k].add(id);
    }
    P.dependents(out, remove);
    if (!Object.values(remove).some((ids) => ids.size)) return;
    for (const entry of P.walkRemoval(P.index(out), remove).pending) {
      if (!entry.pendingField) continue;
      const { r, kind, key, pendingField } = entry;
      const name = out[kind].find((x) => x.id === r[key])?.name || r[key];
      r[pendingField] = { source: c.exchange.source, name, key: r[key] };
      r[key] = '';
      c.warnings.push('指定路线的途径待解析 · ' + name);
    }
    const impact = P.removal(out, remove, c.exchange.source);
    impact.rows.forEach((entry, i) => {
      if (!remove[entry.k].has(entry.r.id)) c.warnings.push(impact.lines[i]);
    });
    impact.apply();
  }
  function place(rows, moving, a) {
    if (!moving.size) return;
    let x = rows.reduce((v, n) => (moving.has(n.id) ? v : Math.max(v, n.x + 264)), 0);
    const indegree = new Map(),
      children = new Map();
    for (const n of rows) if (moving.has(n.id)) indegree.set(n.id, 0);
    for (const id of indegree.keys())
      for (const p of a.paths(id))
        for (const r of a.conditions(p.id)) {
          if (r.kind !== 'item' || !indegree.has(r.targetId)) continue;
          indegree.set(id, indegree.get(id) + 1);
          if (!children.has(r.targetId)) children.set(r.targetId, []);
          children.get(r.targetId).push(id);
        }
    let layer = [...indegree.keys()].filter((k) => !indegree.get(k));
    while (indegree.size) {
      if (!layer.length) layer = [indegree.keys().next().value];
      const next = [];
      layer.forEach((id, i) => {
        Object.assign(a.growthItems.get(id), { x, y: i * 152 });
        indegree.delete(id);
        for (const k of children.get(id) || [])
          if (indegree.has(k)) {
            indegree.set(k, indegree.get(k) - 1);
            if (!indegree.get(k)) next.push(k);
          }
      });
      x += 264;
      layer = next;
    }
  }
  function finishProgression(c) {
    if (c.d.workspace !== 'progression') return;
    const a = P.index(c.out);
    for (const g of c.out.growthGraphs) {
      const rows = a.nodes(g.id);
      const moving = new Set(
        rows
          .filter(
            (n) =>
              c.included.growthItems.has(n.id) &&
              (c.opt.layout === 'reset' || !Number.isFinite(n.x) || !Number.isFinite(n.y))
          )
          .map((n) => n.id)
      );
      place(rows, moving, a);
    }
    for (const map of a.links.values())
      for (const v of map.get('') || []) {
        if (v.r.pending && c.included[v.k].has(v.r.id))
          c.warnings.push('待解析 · ' + P.referenceName(a, v) + ' · 来源 ' + v.r.pending.source);
      }
    P.finishExtra?.(c);
  }
  function exportProgression(a, scope, ids, opt, s) {
    const out = {},
      graphIds = new Set(ids);
    const nodes = new Set(
      scope === 'growthGraphs' ? a.growthItems.filter((n) => graphIds.has(n.graphId)).map((n) => n.id) : ids
    );
    const included = P.dependents(a, { growthItems: nodes });
    if (scope !== 'growthGraphs') {
      graphIds.clear();
      for (const n of a.growthItems) if (nodes.has(n.id)) graphIds.add(n.graphId);
    }
    included.growthGraphs = graphIds;
    if (scope === 'growthGraphs') P.dependents(a, included);
    for (const k of keys) out[k] = a[k].filter((r) => scope === 'all' || included[k]?.has(r.id));
    P.exportExtra?.(a, scope, ids, opt, s, out);
    const index = P.index(a),
      needed = new Set(),
      hints = new Map();
    const content = Object.fromEntries(keys.map((k) => [k, new Set(out[k].map((r) => r.id))]));
    for (const k of keys)
      for (const r of out[k]) {
        if (k === 'growthEffects' && r.requirePathId && !content.growthPaths.has(r.requirePathId)) {
          const key = r.requirePathId;
          hints.set(token('growthPaths', key), {
            kind: 'growthPaths',
            id: key,
            name: index.caption('growthPaths', key) || key
          });
        }
        const t = P.target(k, r);
        if (!t || !r[t[0]]) continue;
        const [field, kind] = t,
          key = r[field];
        if (kind === 'items') needed.add(key);
        else if (!content[kind]?.has(key))
          hints.set(token(kind, key), { kind, id: key, name: index.caption(kind, key) || key });
      }
    for (const row of out.growthRuns || [])
      for (const binding of row.bindings)
        if (binding.kind === 'items' && index.items.has(binding.id)) needed.add(binding.id);
    for (const key of needed)
      for (const attr of index.items.get(key)?.attrs || [])
        if (attr.type === 'capsule' && attr.value) needed.add(attr.value);
    X.dependencies(out, a, needed, 'progression');
    if (hints.size) out.growthRefs = [...hints.values()];
    return out;
  }
  X.exporters.progression = exportProgression;
  Object.assign(X, {
    prepareProgression,
    translateGrowth,
    growthImpact,
    growthOwners,
    removeGrowthRows,
    finishProgression
  });
  P.place = place;
})();
