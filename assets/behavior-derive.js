'use strict';
window.SB.readerModule(() => {
  const B = window.SB;
  const inheritedKinds = [
    'behaviorPlans',
    'machines',
    'behaviorInputs',
    'states',
    'transitions',
    'behaviorSteps',
    'behaviorMarks',
    ...B.copyKinds
  ];
  const meta = new Set(['id', 'baseId', 'baseRef', 'ownFields']);
  for (const k of inheritedKinds) B.extend(k, { baseId: 'ref', ownFields: 'strings' }, { baseId: k });
  const diffKeys = (a = {}, b = {}) =>
    [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !meta.has(k) && !equal(a[k], b[k]));
  function equal(a, b) {
    if (Object.is(a, b)) return true;
    if (typeof a !== 'object' || typeof b !== 'object') return false;
    // Simulation also runs in a worker without the editor's exchange module.
    // Its only structured parameter values are points and ordered lists of object IDs.
    if (B.types.value(a) && B.types.value(b)) {
      if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((v, i) => v === b[i]);
      return a.x === b.x && a.y === b.y;
    }
    return window.WorkspaceIO.canonical(a) === window.WorkspaceIO.canonical(b);
  }
  const detachRow = (r) => {
    delete r.baseId;
    delete r.baseRef;
    delete r.ownFields;
    return r;
  };
  function parents(d, id) {
    const all = B.byId(d.behaviorPlans),
      out = [],
      visited = new Set([id]);
    for (let next = all.get(id)?.baseId; next; next = all.get(next)?.baseId) {
      if (visited.has(next)) throw Error('禁止循环继承 · ' + all.get(next).name);
      if (!all.has(next)) throw Error('缺少父方案');
      out.push(all.get(next));
      visited.add(next);
    }
    return out;
  }
  function family(d, id, kinds = inheritedKinds) {
    const own = B.owners(d);
    return Object.fromEntries(kinds.map((k) => [k, d[k].filter((r) => own.plan(k, r) === id)]));
  }
  function inheritMap(rows) {
    const maps = Object.fromEntries(
      Object.entries(rows).map(([k, list]) => [
        k,
        new Map(list.filter((a) => a.baseId).map((a) => [a.baseId, a.id]))
      ])
    );
    return (k, key) => maps[k]?.get(key) || key;
  }
  function derive(d, id, name) {
    const source = family(d, id);
    if (!source.behaviorPlans.length) throw Error('请先选择父方案');
    const resolve = B.cloneRows(d, source, (k, r, old) => {
      r.baseId = old.id;
      if (k === 'behaviorPlans') {
        r.name = name;
        r.ownFields = ['name'];
      }
    });
    return B.find(d.behaviorPlans, resolve('behaviorPlans', id));
  }
  function origin(d, k, r) {
    if (!r?.baseId) return;
    const parent = B.find(d[k], r.baseId),
      owner = B.owners(d);
    if (!parent) return;
    const plan = B.find(d.behaviorPlans, owner.plan(k, parent));
    const base = B.translate(k, detachRow(structuredClone(parent)), inheritMap(family(d, owner.plan(k, r))));
    base.id = r.id;
    return { parent, plan, base, own: r.ownFields || [], diff: diffKeys(base, r) };
  }
  function restoreFields(d, k, id, fields) {
    const r = B.find(d[k], id),
      base = origin(d, k, r);
    if (!base) throw Error('找不到继承来源');
    const clear = fields || base.own;
    for (const key of clear) {
      if (!Object.hasOwn(B.fields[k], key) || meta.has(key)) throw Error('无效的覆盖字段');
      if (Object.hasOwn(base.base, key)) r[key] = structuredClone(base.base[key]);
      else delete r[key];
    }
    r.ownFields = base.own.filter((key) => !clear.includes(key));
    if (!r.ownFields.length) delete r.ownFields;
  }
  function independent(d, id) {
    for (const list of Object.values(family(d, id))) for (const a of list) detachRow(a);
  }
  // Each derived object has a local identity. Only explicit field differences shadow its source.
  // Process ancestors before descendants so one parent edit reaches all generations atomically.
  function propagate(d, previous, options = {}) {
    if (previous && d.behaviorPlans.some((p) => p.baseRef)) {
      for (const k of inheritedKinds) {
        const before = B.byId(previous[k] || []);
        for (const r of d[k])
          if (r.baseRef) {
            const old = before.get(r.id);
            if (!old?.baseRef || !equal(old.baseRef, r.baseRef)) continue;
            const own = new Set(r.ownFields);
            for (const f of diffKeys(old, r)) own.add(f);
            if (own.size) r.ownFields = [...own];
          }
      }
    }
    const derived = d.behaviorPlans
      .filter((p) => p.baseId)
      .map((p) => ({ p, depth: parents(d, p.id).length }))
      .sort((a, b) => a.depth - b.depth);
    if (!derived.length) return [];
    const before = Object.fromEntries(inheritedKinds.map((k) => [k, B.byId(previous?.[k] || [])]));
    const changes = [];
    for (const { p } of derived) {
      const parent = family(d, p.baseId),
        rows = family(d, p.id);
      const incoming = {};
      for (const k of inheritedKinds) {
        const from = new Set(rows[k].map((r) => r.baseId));
        incoming[k] = parent[k].filter(
          (r) => !from.has(r.id) && !before[k].has(r.id) && before.behaviorPlans.has(p.id)
        );
        for (const source of incoming[k]) {
          const copy = { id: B.id(), baseId: source.id };
          d[k].push(copy);
          rows[k].push(copy);
        }
      }
      const resolve = inheritMap(rows);
      for (const k of inheritedKinds) {
        const sources = B.byId(parent[k]);
        for (const r of rows[k]) {
          if (!r.baseId) continue;
          const source = sources.get(r.baseId),
            old = before[k].get(r.id);
          if (!source) throw Error('继承来源与父方案不符 · ' + B.labels[k] + ' ' + (r.name || r.id));
          const translated = B.translate(k, detachRow(structuredClone(source)), resolve);
          const local = new Set(r.ownFields || []);
          const removed = new Set((old?.ownFields || []).filter((f) => !local.has(f)));
          if (old && old.baseId === r.baseId)
            for (const key of diffKeys(old, r)) {
              if (removed.has(key)) continue;
              if (!equal(r[key], translated[key])) local.add(key);
            }
          if (local.size) r.ownFields = [...local];
          else delete r.ownFields;
          const changed = diffKeys(r, translated).filter((f) => !local.has(f));
          if (!changed.length) continue;
          if (!old && options.verify && Object.keys(r).length > 2)
            throw Error('派生内容与父方案不一致，请确认覆盖字段 · ' + (r.name || r.id));
          for (const f of changed) {
            if (Object.hasOwn(translated, f)) r[f] = translated[f];
            else delete r[f];
          }
          changes.push({ k, id: r.id, sourceId: source.id, planId: p.id, fields: changed });
        }
      }
    }
    return changes;
  }
  function differences(before, after) {
    const list = [];
    for (const k of B.historyKinds) {
      const prev = B.byId(before[k] || []),
        next = B.byId(after[k] || []);
      for (const id of new Set([...prev.keys(), ...next.keys()])) {
        const a = prev.get(id),
          b = next.get(id),
          fields = diffKeys(a, b);
        if (!a || !b || fields.length || a.baseId !== b.baseId || !equal(a.ownFields, b.ownFields))
          list.push({ k, id, from: a, to: b, fields, op: !a ? '新增' : !b ? '移除' : '修改' });
      }
    }
    return list;
  }
  function usersOf(s, id) {
    const d = s.behavior,
      bindings = d.behaviorBindings.filter((a) => a.planId === id),
      caps = B.byId(s.items);
    const objects = s.levelDesign.objects.filter(
      (o) =>
        o.kind === 'instance' &&
        bindings.some((b) => b.capsuleId === o.capsuleId) &&
        B.activePlans(s, o).some((p) => p.id === id)
    );
    return {
      bindings,
      capsules: bindings.map((b) => caps.get(b.capsuleId)?.title || b.capsuleRef?.name).filter(Boolean),
      objects
    };
  }
  function impact(s, planId, after) {
    const d = s.behavior,
      changes = after ? differences(d, after) : [],
      index = B.owners(d),
      next = B.owners(after || d);
    const affected = new Map();
    for (const c of changes) {
      const p = c.to ? next.plan(c.k, c.to) : index.plan(c.k, c.from);
      if (!affected.has(p)) affected.set(p, []);
      affected.get(p).push(c);
    }
    const ids = new Set([planId]),
      entries = [];
    for (const id of ids) {
      const p = B.find(d.behaviorPlans, id);
      if (!p) continue;
      for (const r of d.behaviorPlans) if (r.baseId === id) ids.add(r.id);
      for (const step of d.behaviorSteps) if (step.runPlanId === id) ids.add(index.plan('behaviorSteps', step));
      const uses = usersOf(s, id),
        edits = affected.get(id) || [];
      const protectedInstances = [],
        changedInstances = [];
      for (const o of uses.objects) {
        const local = d.behaviorOverrides.find((a) => a.objectId === o.id && !a.objectSource);
        const changed = edits.some(
          (a) =>
            a.k !== 'behaviorInputs' ||
            !a.fields.every((key) => key === 'value') ||
            !local?.values?.some((x) => x.inputId === a.id)
        );
        (changed || !after ? changedInstances : protectedInstances).push(o);
      }
      entries.push({
        plan: p,
        ...uses,
        edits,
        changedInstances,
        protectedInstances,
        affected: !after || !!edits.length,
        direct: planId === id
      });
    }
    return entries;
  }
  function dependencyList(d, id) {
    const plan = B.find(d.behaviorPlans, id),
      charts = d.machines.filter((m) => m.planId === id);
    return {
      plan,
      parents: parents(d, id),
      derived: d.behaviorPlans.filter((p) => p.baseId === id),
      charts: charts.map((m) => ({ m, calls: B.calledBy(d, m.id) })),
      conditions: d.behaviorConditions.filter((c) => c.planId === id && !c.parentId)
    };
  }
  B.integrity.push(({ behavior: d }, maps, check) => {
    const own = B.owners(d);
    for (const p of d.behaviorPlans) if (p.baseId) parents(d, p.id);
    for (const k of inheritedKinds) {
      const paired = new Set();
      for (const r of d[k]) {
        if (r.baseRef) {
          check(
            maps.behaviorPlans.get(own.plan(k, r))?.baseRef?.source === r.baseRef.source,
            '待解析的继承记录必须和父方案来自同一来源'
          );
          check(
            (r.ownFields || []).every((f) => Object.hasOwn(B.fields[k], f) && !meta.has(f)),
            '无效的派生字段'
          );
          continue;
        }
        if (!r.baseId) {
          check(!r.ownFields?.length, '未继承的内容不能声明覆盖字段');
          continue;
        }
        const id = own.plan(k, r),
          parent = maps.behaviorPlans.get(id)?.baseId;
        check(parent && own.plan(k, maps[k].get(r.baseId)) === parent, '派生内容不属于直接父方案');
        const key = JSON.stringify([id, r.baseId]);
        check(!paired.has(key), '派生内容重复对应同一来源');
        paired.add(key);
        check(
          (r.ownFields || []).every((f) => Object.hasOwn(B.fields[k], f) && !meta.has(f)),
          '无效的派生字段'
        );
      }
    }
  });
  B.cleanups.push((d, removed, gone) => {
    for (const k of inheritedKinds) for (const r of d[k]) if (gone(k, r.baseId)) detachRow(r);
  });
  B.scopedRows.push(({ a, out, scope, plans, all, wholePlan, opt, source }, phase) => {
    if (phase === 'before' && wholePlan && !all && !opt.independent && !opt.omitParents)
      for (const id of plans) for (const p of parents(a, id)) plans.add(p.id);
    if (phase !== 'end' || all) return;
    for (const k of inheritedKinds) {
      const included = new Set(out[k].map((r) => r.id));
      for (const r of out[k])
        if ((r.baseId || r.baseRef) && (opt.independent || (r.baseId && !included.has(r.baseId)))) {
          if (opt.omitParents && !opt.independent && scope === 'behaviorPlans') {
            const origin = B.find(a[k], r.baseId);
            r.baseRef = { source, key: r.baseId, name: origin?.name || B.labels[k] + ' · ' + r.baseId };
            delete r.baseId;
            continue;
          }
          if (k === 'behaviorPlans' && opt.independent) {
            const from = r.baseRef?.name || B.find(a.behaviorPlans, r.baseId)?.name;
            if (from) r.notes = [r.notes, '独立导出自「' + from + '」的派生方案。'].filter(Boolean).join('\n');
          }
          detachRow(r);
        }
    }
  });
  Object.assign(B, {
    inheritedKinds,
    parents,
    family,
    derive,
    origin,
    restoreFields,
    independent,
    propagate,
    differences,
    impact,
    dependencyList,
    usersOf,
    detachRow,
    diffKeys,
    equal
  });
  B.generation.push(
    '派生方案及其继承内容用 baseId 指向同一集合中直接父方案的原项，ownFields 仅列明本项主动覆盖的字段。省略的覆盖沿用父方案。不得构造继承环。'
  );
});
