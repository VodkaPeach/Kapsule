'use strict';
(() => {
  const X = window.WorkspaceIO,
    B = window.SB;
  const { check, token } = X;
  const layout = [
    'x',
    'y',
    'bends',
    'curve',
    'expanded',
    'locked',
    'collapsed',
    'zoom',
    'w',
    'h',
    ...B.layoutKeys
  ];
  const optional = Object.fromEntries(
    B.collections.map((k) => [k, Object.keys(B.fields[k]).filter((f) => !B.needs[k].includes(f))])
  );
  function prepareBehavior(d) {
    check(!d.delete?.items?.length && !d.delete?.groups?.length, '行为文件不能彻底删除胶囊或分组');
    for (const k of B.collections)
      if (d[k] !== undefined) {
        check(Array.isArray(d[k]), k + ' 应为列表');
        if (d.mode === 'delta')
          check(
            d[k].every((r) => X.validId(r?.id)),
            B.labels[k] + ' 增量需要稳定标识'
          );
      }
    if (d.behaviorPartial!==undefined)check(d.behaviorPartial===true&&d.mode==='full'&&d.scope==='behaviorPlans','局部方案文件只允许完整内容合并');
    if (d.mode === 'full' && d.scope === 'selection')
      check(B.selectionKeys(d).length, '请选择要导出的状态、节点、规则或时序内容');
  }
  function checkBehaviorRow(d, k, r) {
    const { unset, ...v } = r;
    if (unset !== undefined)
      check(
        d.mode === 'delta' &&
          Array.isArray(unset) &&
          new Set(unset).size === unset.length &&
          unset.every((f) => optional[k].includes(f) && !Object.hasOwn(v, f)),
        B.labels[k] + ' 的 unset 应只列出未同时写入的可选字段'
      );
    B.validateRow(k, v, true);
    if (d.mode === 'full')
      for (const key of B.needs[k])
        if (B.sceneKinds.includes(k) || !['x', 'y'].includes(key)) check(key in r, k + '[' + r.id + '] 缺少 ' + key);
  }

  for (const k of B.collections)
    X.adapters[k] = (c, r, prev) => {
      if (k === 'states' || k === 'behaviorMarks') {
        if (!prev && (!Number.isFinite(r.x) || !Number.isFinite(r.y))) {
          r.x ??= 0;
          r.y ??= 0;
          if (k === 'states') (c.arrange ??= new Set()).add(c.ref(k, r.id));
        }
      }
      if(B.archiveKinds.includes(k)&&(r.data||r.identities))B.importIdentities(r,prev,(kind,id)=>c.m.resolve(kind,id));
      if (k === 'behaviorVersions' && r.data)
        r.data = B.mapVersion(r.data, (kind, id) => c.m.resolve(kind, id) || id);
      B.translate(k, r, (kind, key) => (kind === 'objects' ? key : c.ref(kind, key)));
      if (k === 'behaviorOverrides' && r.values) {
        // Inputs have already been merged, including the unchanged ones absent from a delta.
        const inputs = (c.behaviorInputs ??= B.byId(c.out.behaviorInputs));
        for (const v of B.overrideCapsules(r, inputs)) v.value = c.ref('items', v.value);
      }
      for (const [key, field] of B.hints(k))
        if (r[key]) {
          const id = key==='baseRef'?null:externalMatch(c, B.references[k][field], r[key]);
          if (id || prev?.[field]) {
            delete r[key];
            if (id) r[field] = id;
            else delete r[field];
          }
        }
      if ((k === 'behaviorOverrides' || k === 'behaviorLinks') && r.objectId) {
        const source = r.objectSource || c.m.source;
        const local = !r.capsuleRef && objectMatch(c, source, r.objectId);
        if (local) {
          r.objectId = local;
          delete r.objectSource;
        } else {
          r.objectSource = source;
          c.warnings.push((k === 'behaviorLinks' ? '移动目标' : '实例覆盖') + '待解析 · ' + r.objectId + '。未导入对应的关卡实例，保留原始身份。');
        }
      }
      return r;
    };
  function externalMatch(c, kind, { source, key }) {
    const id =
      source === c.exchange.source
        ? key
        : source === c.m.source
          ? c.m.resolve(kind, key)
          : c.exchange.links.find((a) => a.kind === kind && a.source === source && a.key === key && !a.range)?.id;
    return id && (c.included[kind].has(id) || c.positions[kind].has(id)) && !c.skipped[kind].has(id) ? id : null;
  }
  function objectMatch(c, source, key) {
    if (source === c.s.exchange?.source && c.out.objects.some((o) => o.id === key)) return key;
    const id = c.exchange.links.find((l) => l.source === source && l.kind === 'objects' && l.key === key)?.id;
    return id && c.out.objects.some((o) => o.id === id) ? id : null;
  }
  function behaviorOwners(k, r, maps) {
    const machineId =
      k === 'machines'
        ? r.id
        : r.machineId || maps.states.get(r.stateId)?.machineId || maps.transitions.get(r.transitionId)?.machineId;
    const planId = k === 'behaviorPlans' ? r.id : r.planId || maps.machines.get(machineId)?.planId;
    return [planId, machineId, r.stateId, r.from, r.to].filter(Boolean);
  }
  function behaviorImpact(c, k, r, users) {
    if (k !== 'items') return;
    const names = new Set();
    for (const u of B.usage(c.out, r.id)) {
      if (
        c.d.workspace === 'behavior' &&
        ((c.d.scope === 'all' && c.d.mode === 'full') || c.included[u.k].has(u.r.id))
      )
        continue;
      names.add(B.find(c.out.behaviorPlans, u.planId)?.name || '关卡实例覆盖');
    }
    if (names.size) users.push('行为方案 · ' + [...names].join('、'));
  }

  function removeBehaviorRows(c, remove) {
    const { out, d, opt, included } = c;
    if (opt.mode === 'replace' && d.workspace === 'behavior' && d.scope === 'behaviorPlans') {
      const owner = B.owners(out);
      for (const k of B.collections)
        for (const r of out[k]) {
          const p =
            owner.plan(k, r) || (k === 'behaviorOverrides' ? B.defaultPlan(out, r.capsuleId, r.capsuleRef) : '');
          if (included.behaviorPlans.has(p) && !included[k].has(r.id)) remove[k].add(r.id);
        }
    }
    if (remove.items.size) {
      for (const id of remove.items) {
        const used = B.usage(out, id);
        if (used.length)
          c.warnings.push('解除 ' + used.length + ' 处行为引用 · ' + X.name(B.find(out.items, id)));
      }
      for (const k of ['behaviorBindings', 'behaviorOverrides'])
        for (const r of out[k]) if (remove.items.has(r.capsuleId)) remove[k].add(r.id);
      B.detach({ ...out }, remove.items);
    }
    for (const r of out.behaviorOverrides)
      if (!r.objectSource && remove.objects.has(r.objectId)) remove.behaviorOverrides.add(r.id);
    // Mark descendants for the common deletion preview, while repairing optional references in surviving rows.
    if (B.collections.some((k) => remove[k].size)) B.remove({ ...out }, remove);
  }
  function finishBehavior(c) {
    const { out, d, opt, included } = c;
    const waiting = B.resolveParents(out,(k,ref)=>externalMatch(c,k,ref));
    for (const { r, field, ref, kind } of B.pending(out)) {
      if(field==='baseId')continue;
      const id = externalMatch(c, kind, ref);
      if (!r[field] && id) r[field] = id;
      if (!r[field]) waiting.add(ref.name);
    }
    if (waiting.size && d.workspace === 'behavior')
      c.warnings.push('外部引用待解析 · ' + [...waiting].join('、') + '。可在「查找引用」中指定对应对象。');
    // A resolved live field takes precedence over its old external hint.
    for (const { r, field, hint } of B.pending(out)) if (r[field]) delete r[hint];
    if (d.workspace === 'behavior') {
      const defaults = new Map();
      const requested=new Map(d.behaviorBindings.filter(b=>b.primary).map(b=>[c.m.resolve('behaviorBindings',b.id),b.id]));
      for (const b of out.behaviorBindings)
        if (b.primary) {
          const subject = B.subjectKey(b),
            prev = defaults.get(subject);
          if (!prev) {
            defaults.set(subject, b);
            continue;
          }
          const incoming = requested.has(b.id) ? b : prev,
            local = incoming === b ? prev : b;
          check(!requested.has(local.id), '同一行为主体不能有多个默认方案');
          const remote = X.conflict(
            c,
            token('default', requested.get(incoming.id)||incoming.id),
            '默认方案 · ' + (X.name(B.find(out.items, b.capsuleId)) || b.capsuleRef?.name),
            X.name(B.find(out.behaviorPlans, local.planId)),
            X.name(B.find(out.behaviorPlans, incoming.planId))
          );
          (remote ? local : incoming).primary = false;
          defaults.set(subject, remote ? incoming : local);
        }
      B.restoreDefaults(out);
      for (const m of out.machines) {
        const ids = new Set(
          out.states
            .filter(
              (n) =>
                n.machineId === m.id &&
                (c.arrange?.has(n.id) || (opt.layout === 'reset' && included.states.has(n.id)))
            )
            .map((r) => r.id)
        );
        if (ids.size) B.arrange(B.scene(out, m.id), ids);
      }
      const changedPlans = new Set();
      const owners = B.owners(out);
      for (const a of c.changes)
        if (a.action !== '复用' && X.behavior.includes(a.k)) {
          const p = owners.plan(a.k, a.after || a.before);
          if (p) changedPlans.add(p);
        }
      for (const p of changedPlans) {
        const users = out.behaviorBindings.filter((b) => b.planId === p && !included.behaviorBindings.has(b.id));
        if (users.length)
          c.warnings.push(
            '方案「' +
              X.name(B.find(out.behaviorPlans, p)) +
              '」同时用于 ' +
              users.map((b) => X.name(B.find(out.items, b.capsuleId)) || b.capsuleRef?.name).join('、')
          );
      }
    }
    for (const r of out.behaviorOverrides)
      if (r.objectSource) {
        const id = objectMatch(c, r.objectSource, r.objectId);
        if (
          id &&
          B.find(out.objects, id)?.capsuleId === r.capsuleId &&
          !out.behaviorOverrides.some((a) => !a.objectSource && a.objectId === id)
        ) {
          r.objectId = id;
          delete r.objectSource;
        }
      }
    for (const r of out.behaviorLinks)
      if (r.objectSource) {
        const id = objectMatch(c, r.objectSource, r.objectId);
        if (id) {
          r.objectId = id;
          delete r.objectSource;
        }
      }
    // Keep malformed incoming edits visible to validation. Repair only previously saved dependants.
    const before = new Map(out.behaviorOverrides.map((r) => [r.id, X.canonical(r)]));
    const inherited = B.propagate(out, c.m.original, { verify: true });
    if (inherited.length)
      c.warnings.push(
        '派生方案将同步更新 · ' +
          [...new Set(inherited.map((a) => B.find(out.behaviorPlans, a.planId).name))].join('、') +
          '（' +
          inherited.length +
          ' 项）'
      );
    const keep = included.behaviorOverrides;
    B.reconcile({ behavior: out, levelDesign: out }, keep, included.behaviorLinks);
    const removed = before.size - out.behaviorOverrides.length;
    const changed = out.behaviorOverrides.filter((r) => before.get(r.id) !== X.canonical(r)).length;
    if (removed || changed)
      c.warnings.push('方案或实例变化将清除已失效的覆盖 · 移除 ' + removed + ' 处，调整 ' + changed + ' 处。');
  }
  function exportBehavior(a, scope, ids, opt, s) {
    const all = scope === 'all',
      keys = new Set(ids);
    const out = B.empty();
    const plans = new Set(),
      machines = new Set(),
      inputs = new Set();
    if (scope === 'behaviorPlans') ids.forEach((id) => plans.add(id));
    if (scope === 'machines') ids.forEach((id) => machines.add(id));
    if (scope === 'selection') for (const r of a.states) if (keys.has(r.id)) machines.add(r.machineId);
    if (scope === 'behaviorInputs')
      for (const i of a.behaviorInputs)
        if (keys.has(i.id)) {
          inputs.add(i.id);
          plans.add(i.planId);
        }
    const wholePlan = all || scope === 'behaviorPlans' || scope === 'behaviorScenes' || B.testScopes.includes(scope);
    const source = s.exchange?.source || opt.source || (out.source = X.uid());
    const scopeData = {source, a, out, plans, machines, inputs, wholePlan, all, scope, keys, opt, s };
    for (const fn of B.scopedRows) fn(scopeData, 'before');
    for (const m of a.machines)
      if (all || machines.has(m.id) || (wholePlan && plans.has(m.planId))) {
        machines.add(m.id);
        plans.add(m.planId);
      }
    out.machines = a.machines.filter((m) => machines.has(m.id));
    out.behaviorPlans = a.behaviorPlans.filter((r) => all || plans.has(r.id));
    out.states = a.states.filter((n) => machines.has(n.machineId) && (scope !== 'selection' || keys.has(n.id)));
    const states = new Set(out.states.map((r) => r.id));
    out.transitions = a.transitions.filter((t) => states.has(t.from) && states.has(t.to));
    const transitions = new Set(out.transitions.map((r) => r.id));
    out.behaviorSteps = a.behaviorSteps.filter((r) =>
      r.stateId ? states.has(r.stateId) : transitions.has(r.transitionId)
    );
    out.behaviorMarks = a.behaviorMarks.filter((r) => machines.has(r.machineId) && scope !== 'selection');
    out.behaviorReviews = a.behaviorReviews.filter((r) => machines.has(r.machineId) && scope !== 'selection');
    for (const r of [...out.transitions, ...out.behaviorSteps])
      for (const key of ['eventId', 'inputId', 'compareId']) if (r[key]) inputs.add(r[key]);
    for (const fn of B.scopedRows) fn(scopeData, 'select');
    for (const k of B.collections)
      for (const r of out[k])
        for (const [f, kind] of Object.entries(B.references[k]))
          if (f !== 'baseId' && kind === 'behaviorInputs' && r[f]) inputs.add(r[f]);
    out.behaviorInputs = a.behaviorInputs.filter((r) => inputs.has(r.id) || (wholePlan && plans.has(r.planId)));
    if (wholePlan) {
      out.behaviorBindings = a.behaviorBindings.filter((b) => all || plans.has(b.planId));
      out.behaviorOverrides = a.behaviorOverrides.filter(
        (o) => all || plans.has(o.planId || B.defaultPlan(a, o.capsuleId, o.capsuleRef))
      );
    }
    if (!all) for (const r of out.behaviorOverrides) if (r.plans) r.plans = r.plans.filter((id) => plans.has(id));
    for (const fn of B.scopedRows) fn(scopeData, 'end');
    B.cutCalls(scopeData);
    B.omitExtras(scopeData);
    const hold = (r, field, targets) => {
      const key = r[field];
      r[field === 'capsuleId' ? 'capsuleRef' : 'chartRef'] = {
        source,
        key,
        name: X.name(targets.get(key)) || key
      };
      r[field] = '';
    };
    const charts = B.byId(a.machines),
      nodes = B.byId(a.states);
    for (const p of out.behaviorPlans) if (p.mainId && !machines.has(p.mainId)) hold(p, 'mainId', charts);
    for (const m of out.machines) if (m.initialId && !states.has(m.initialId)) hold(m, 'initialId', nodes);
    for (const n of out.states) if (n.linkId && !machines.has(n.linkId)) hold(n, 'linkId', charts);
    const used = new Set(),
      exclude = new Set(opt.snapshot || opt.origin ? [] : opt.excludeCapsules);
    const items = B.byId(a.items);
    for (const k of B.collections)
      for (const r of out[k]) if (r.capsuleId && !exclude.has(r.capsuleId)) used.add(r.capsuleId);
    for (const r of out.behaviorSenses) if (r.targetCapsuleId) used.add(r.targetCapsuleId);
    for (const i of out.behaviorInputs) if (i.kind === 'capsule' && i.value) used.add(i.value);
    const definitions = B.byId(out.behaviorInputs);
    for (const r of out.behaviorOverrides)
      for (const v of B.overrideCapsules(r, definitions)) used.add(v.value);
    for (const id of used)
      for (const v of items.get(id)?.attrs || []) if (v.type === 'capsule' && v.value) used.add(v.value);
    for (const k of B.collections)
      for (const r of out[k]) if (r.capsuleId && !used.has(r.capsuleId)) hold(r, 'capsuleId', items);
    X.dependencies(out, a, used, 'behavior');
    for (const a of out.items)
      if (a.appearance && !out.behaviorSenses.some((r) => r.rangeId && (!r.capsuleId || r.capsuleId === a.id)))
        delete a.appearance;
    return out;
  }
  Object.assign(X, {
    behaviorLayout: layout,
    behaviorPosition: (k,key) => B.collections.includes(k) && !B.sceneKinds.includes(k) && !B.testKinds.includes(k) && layout.includes(key),
    behaviorOptional: optional,
    prepareBehavior,
    checkBehaviorRow,
    behaviorOwners,
    behaviorImpact,
    removeBehaviorRows,
    finishBehavior
  });
  X.exporters.behavior = exportBehavior;
})();
