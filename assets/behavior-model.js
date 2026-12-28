'use strict';
(function behaviorModel() {
  const B = (window.SB = {});
  B.readerModules = [behaviorModel];
  B.readerModule = (factory) => {
    B.readerModules.push(factory);
    factory();
  };
  const { id, byId } = window.LD;
  const labels = {
    behaviorPlans: '行为方案',
    machines: '图表',
    behaviorInputs: '事件与参数',
    states: '状态',
    transitions: '转换',
    behaviorSteps: '执行步骤',
    behaviorMarks: '画布标记',
    behaviorBindings: '行为主体',
    behaviorOverrides: '实例覆盖',
    behaviorReviews: '行为检查记录'
  };
  const collections = Object.keys(labels);
  const empty = () => Object.fromEntries(collections.map((k) => [k, []]));
  const find = (rows, key) => rows.find((r) => r.id === key);
  const byOrder = (a, b) => (a.order || 0) - (b.order || 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const ordered = (rows) => rows.slice().sort(byOrder);
  const append = (rows, r) => {
    const a = { id: id(), ...r };
    rows.push(a);
    return a;
  };
  function machine(d, p, name, kind = 'state') {
    const m = append(d.machines, {
      planId: p.id,
      name,
      initialId: '',
      order: d.machines.length,
      ...(kind === 'state' ? {} : { kind })
    });
    if (!p.chartRef) p.mainId ||= m.id;
    return m;
  }
  function plan(d, name, kind = 'state') {
    const p = append(d.behaviorPlans, { name });
    machine(d, p, kind === 'state' ? '主状态图' : name, kind);
    return p;
  }
  function state(d, machineId, name, x = 0, y = 0, extra = {}) {
    const m = find(d.machines, machineId);
    const a = append(d.states, { machineId, name, x, y, ...extra });
    if (!m.chartRef) m.initialId ||= a.id;
    return a;
  }
  function input(d, planId, name, kind = 'event', value = B.initialValue(kind)) {
    return append(d.behaviorInputs, { planId, name, kind, ...(kind === 'event' ? {} : { value }) });
  }
  function event(d, planId, name) {
    if (!name.trim()) return '';
    return (
      d.behaviorInputs.find((a) => a.planId === planId && a.kind === 'event' && a.name === name.trim()) ||
      input(d, planId, name.trim())
    ).id;
  }
  function transition(d, a, b, extra = {}) {
    if (a.machineId !== b.machineId) throw Error('转换两端应属于同一张状态图');
    const order = 1 + d.transitions.reduce((n, t) => (t.from === a.id ? Math.max(n, t.order || 0) : n), 0);
    return append(d.transitions, {
      machineId: a.machineId,
      from: a.id,
      to: b.id,
      trigger: 'event',
      condition: 'always',
      priority: 50,
      order,
      ...extra
    });
  }
  function step(d, owner, when, text = '', capsuleId = '') {
    const order =
      1 +
      d.behaviorSteps.reduce(
        (n, s) => (s.when === when && (s.stateId || s.transitionId) === owner ? Math.max(n, s.order || 0) : n),
        0
      );
    const key = when === 'effect' ? 'transitionId' : 'stateId';
    return append(d.behaviorSteps, { [key]: owner, when, text, capsuleId, order, kind: 'describe' });
  }
  function scene(d, machineId, planId = '') {
    const machine = find(d.machines, machineId);
    const plan = find(d.behaviorPlans, machine?.planId || planId);
    const own = (r) => r.machineId === machineId;
    const states = d.states.filter(own),
      transitions = d.transitions.filter(own);
    const stateMap = byId(states),
      edgeMap = byId(transitions);
    const inputs = d.behaviorInputs.filter((i) => i.planId === plan?.id);
    const steps = ordered(
      d.behaviorSteps.filter((r) => (r.stateId ? stateMap.has(r.stateId) : edgeMap.has(r.transitionId)))
    );
    const outgoing = new Map(),
      incoming = new Map(),
      actions = new Map();
    const add = (m, key, v) => {
      if (!m.has(key)) m.set(key, []);
      m.get(key).push(v);
    };
    for (const t of transitions) {
      add(outgoing, t.from, t);
      add(incoming, t.to, t);
    }
    for (const s of steps) add(actions, s.when + ':' + (s.stateId || s.transitionId), s);
    return {
      design: d,
      machine,
      plan,
      states,
      transitions,
      steps,
      inputs,
      stateMap,
      edgeMap,
      inputMap: byId(inputs),
      outgoing,
      incoming,
      marks: d.behaviorMarks.filter(own),
      actions: (owner, when) => actions.get(when + ':' + owner) || []
    };
  }

  function bind(d, capsuleId, planId) {
    const all = d.behaviorBindings.filter((a) => a.capsuleId === capsuleId);
    return (
      all.find((a) => a.planId === planId) ||
      append(d.behaviorBindings, { capsuleId, planId, primary: !all.length })
    );
  }
  const subjectKey = (r) =>
    r.capsuleRef ? JSON.stringify([r.capsuleRef.source, r.capsuleRef.key]) : JSON.stringify([r.capsuleId]);
  const chartFields = {
    behaviorPlans: 'mainId',
    machines: 'initialId',
    states: 'linkId',
    behaviorSteps: 'targetId',
    behaviorNodes: 'targetId',
    behaviorCells: 'targetId'
  };
  const hints = (k) =>
    [
      ['capsuleRef', 'capsuleId'],
      ['chartRef', chartFields[k]],
      ['entryRef', 'entryId'],
      ['portRef', 'portId'],
      ['baseRef', 'baseId']
    ].filter(([hint]) => B.fields[k][hint]);
  function pending(d) {
    const rows = [];
    for (const k of collections) {
      const fields = hints(k);
      for (const r of d[k])
        for (const [hint, field] of fields)
          if (r[hint]) rows.push({ k, r, field, hint, ref: r[hint], kind: references[k][field] });
    }
    return rows;
  }
  function makeDefault(d, binding) {
    for (const b of d.behaviorBindings)
      if (subjectKey(b) === subjectKey(binding)) b.primary = b.id === binding.id;
  }
  function defaultPlan(d, capsuleId, capsuleRef) {
    const all = d.behaviorBindings.filter((a) =>
      capsuleRef ? subjectKey(a) === subjectKey({ capsuleRef }) : capsuleId && a.capsuleId === capsuleId
    );
    return (all.find((a) => a.primary) || all[0])?.planId;
  }
  // Coordinates, routes and trigger receivers stay in the level. Only explicit differences are stored here.
  function effective(s, o) {
    const d = s.behavior,
      local = d.behaviorOverrides.find((r) => !r.objectSource && r.objectId === o.id);
    const inherited = defaultPlan(d, o.capsuleId);
    const selected = B.activePlans(s, o),
      p = selected.find((p) => p.id === local?.planId) || selected.find((p) => p.id === inherited) || selected[0];
    const m = find(d.machines, p?.mainId);
    const initialId = local?.initialId || m?.initialId || '';
    const values = new Map(
      d.behaviorInputs.filter((r) => r.planId === p?.id && r.kind !== 'event').map((r) => [r.id, r.value])
    );
    for (const i of d.behaviorInputs)
      if (i.planId === p?.id && i.scope === 'attribute') values.set(i.id, B.attribute(s, i, o).value);
    for (const v of local?.values || []) if (values.has(v.inputId)) values.set(v.inputId, v.value);
    return { local, inherited, plan: p, machine: m, initialId, values };
  }
  function override(s, o, fields) {
    const d = s.behavior,
      prev = d.behaviorOverrides.find((r) => !r.objectSource && r.objectId === o.id);
    const { planId, initialId, values, plans: active } = fields;
    d.behaviorOverrides = d.behaviorOverrides.filter((r) => r.objectSource || r.objectId !== o.id);
    if (
      !planId &&
      !initialId &&
      !values?.length &&
      !active &&
      !fields.walk &&
      !(fields.walk === false && d.behaviorLinks.some((a) => a.overrideId === prev?.id))
    ) {
      if (prev) d.behaviorLinks = d.behaviorLinks.filter((a) => a.overrideId !== prev.id);
      return;
    }
    const r = { objectId: o.id, capsuleId: o.capsuleId };
    if (fields.walk != null) r.walk = fields.walk;
    if (active) r.plans = [...active];
    if (planId) r.planId = planId;
    if (initialId) r.initialId = initialId;
    if (values?.length) r.values = structuredClone(values);
    if (prev) r.id = prev.id;
    return append(d.behaviorOverrides, r);
  }
  function copyOverrides(d, ids) {
    for (const r of d.behaviorOverrides.slice())
      if (!r.objectSource && ids.has(r.objectId)) {
        const copy = append(d.behaviorOverrides, {
          ...structuredClone(r),
          id: id(),
          objectId: ids.get(r.objectId)
        });
        for (const a of d.behaviorLinks.filter((a) => a.overrideId === r.id)) {
          const link = append(d.behaviorLinks, { ...structuredClone(a), id: id(), overrideId: copy.id });
          if (!a.objectSource && a.objectId && ids.has(a.objectId)) link.objectId = ids.get(a.objectId);
        }
      }
  }
  function reconcile(s, keep, keepLinks) {
    const d = s.behavior,
      objects = byId(s.levelDesign.objects);
    for (const { r, field, hint } of pending(d)) if (r[field]) delete r[hint];
    if (!d?.behaviorOverrides.length) return d && B.repairLinks(s, keepLinks);
    const inputs = byId(d.behaviorInputs),
      states = byId(d.states);
    d.behaviorOverrides = d.behaviorOverrides.filter((r) => {
      if (keep?.has(r.id)) return true;
      const o = objects.get(r.objectId);
      if (!r.objectSource && (!o?.capsuleId || o.capsuleId !== r.capsuleId)) return false;
      if (r.planId && !d.behaviorBindings.some((b) => subjectKey(b) === subjectKey(r) && b.planId === r.planId))
        return false;
      const p = find(d.behaviorPlans, r.planId || defaultPlan(d, r.capsuleId, r.capsuleRef));
      if (!p) return false;
      if (r.initialId && states.get(r.initialId)?.machineId !== p.mainId) delete r.initialId;
      if (r.values) {
        r.values = r.values.filter(
          (a) =>
            inputs.get(a.inputId)?.planId === p.id &&
            !['attribute', 'public', 'shared'].includes(inputs.get(a.inputId).scope) &&
            B.accepts(inputs.get(a.inputId), a.value)
        );
        if (!r.values.length) delete r.values;
      }
      if (r.plans)
        r.plans = r.plans.filter((id) =>
          d.behaviorBindings.some((b) => subjectKey(b) === subjectKey(r) && b.planId === id)
        );
      return r.planId || r.initialId || r.values || r.plans || r.walk != null;
    });
    B.repairLinks(s, keepLinks);
  }
  // Field-level references are shared by copying, schema validation and workspace exchange.
  const references = {
    behaviorPlans: { mainId: 'machines' },
    machines: { planId: 'behaviorPlans', initialId: 'states' },
    behaviorInputs: { planId: 'behaviorPlans', capsuleId: 'items' },
    states: { machineId: 'machines', linkId: 'machines', capsuleId: 'items' },
    transitions: {
      machineId: 'machines',
      from: 'states',
      to: 'states',
      eventId: 'behaviorInputs',
      inputId: 'behaviorInputs',
      compareId: 'behaviorInputs',
      secondsId: 'behaviorInputs',
      capsuleId: 'items'
    },
    behaviorSteps: {
      stateId: 'states',
      transitionId: 'transitions',
      inputId: 'behaviorInputs',
      capsuleId: 'items'
    },
    behaviorMarks: { machineId: 'machines' },
    behaviorBindings: { planId: 'behaviorPlans', capsuleId: 'items' },
    behaviorOverrides: { capsuleId: 'items', planId: 'behaviorPlans', initialId: 'states', objectId: 'objects' },
    behaviorReviews: { machineId: 'machines', stateId: 'states', transitionId: 'transitions' }
  };
  // Only capsule-typed parameters are library references. Text values may look like object IDs.
  function overrideCapsules(r, inputs) {
    return (r.values || []).filter((v) => v.value && inputs.get(v.inputId)?.kind === 'capsule');
  }
  function translate(k, r, resolve) {
    for (const [key, target] of Object.entries(references[k])) if (r[key]) r[key] = resolve(target, r[key], key);
    for (const transform of B.translators) transform(k, r, resolve);
    if (k === 'behaviorOverrides' && r.values)
      for (const v of r.values) v.inputId = resolve('behaviorInputs', v.inputId, 'inputId');
    if (k === 'behaviorMarks' && r.members) r.members = r.members.map((a) => resolve('states', a, 'members'));
    return r;
  }
  function owners(d) {
    const machine = new Map(d.machines.map((m) => [m.id, m.planId]));
    const state = byId(d.states),
      edge = byId(d.transitions);
    const chart = (k, r) =>
      k === 'machines'
        ? r.id
        : r.machineId || state.get(r.stateId)?.machineId || edge.get(r.transitionId)?.machineId;
    return { chart, plan: (k, r) => (k === 'behaviorPlans' ? r.id : r.planId || machine.get(chart(k, r))) };
  }
  function usage(d, capsuleId) {
    const used = [],
      inputs = byId(d.behaviorInputs),
      index = owners(d);
    for (const k of collections)
      if (references[k].capsuleId)
        for (const r of d[k])
          if (
            r.capsuleId === capsuleId ||
            r.targetCapsuleId === capsuleId ||
            (k === 'behaviorOverrides' && overrideCapsules(r, inputs).some((v) => v.value === capsuleId)) ||
            (k === 'behaviorInputs' && r.kind === 'capsule' && r.value === capsuleId)
          )
            used.push({
              k,
              r,
              planId:
                index.plan(k, r) || (k === 'behaviorOverrides' ? defaultPlan(d, r.capsuleId, r.capsuleRef) : ''),
              machineId: index.chart(k, r)
            });
    return used;
  }
  function restoreDefaults(d) {
    const groups = new Set(d.behaviorBindings.filter((r) => r.primary).map(subjectKey));
    for (const r of d.behaviorBindings)
      if (!groups.has(subjectKey(r))) {
        r.primary = true;
        groups.add(subjectKey(r));
      }
  }
  function detach(d, removed) {
    const inputs = byId(d.behaviorInputs);
    for (const r of d.behaviorOverrides)
      for (const v of overrideCapsules(r, inputs)) if (removed.has(v.value)) v.value = '';
    for (const i of d.behaviorInputs) if (i.kind === 'capsule' && removed.has(i.value)) i.value = '';
    for (const a of d.behaviorSenses)
      if (removed.has(a.targetCapsuleId)) {
        delete a.targetCapsuleId;
        a.enabled = false;
      }
    d.behaviorBindings = d.behaviorBindings.filter((a) => !removed.has(a.capsuleId));
    d.behaviorOverrides = d.behaviorOverrides.filter((a) => !removed.has(a.capsuleId));
    for (const k of collections)
      if (references[k].capsuleId)
        for (const r of d[k])
          if (removed.has(r.capsuleId)) {
            delete r.capsuleId;
            if (k === 'behaviorSteps' && !r.text && r.kind === 'describe') r.draft = true;
          }
  }

  function cloneRows(d, source, adjust = () => {}) {
    const ids = Object.fromEntries(
      collections.map((k) => [k, new Map((source[k] || []).map((r) => [r.id, id()]))])
    );
    const resolve = (k, key) => ids[k]?.get(key) || key;
    for (const k of collections)
      for (const row of source[k] || []) {
        const copy = translate(k, structuredClone(row), resolve);
        copy.id = resolve(k, row.id);
        delete copy.baseId;
        delete copy.baseRef;
        delete copy.ownFields;
        adjust(k, copy, row);
        d[k].push(copy);
      }
    return resolve;
  }
  function copyPlan(d, planId, name) {
    const own = owners(d),
      source = {};
    for (const k of [
      'behaviorPlans',
      'machines',
      'behaviorInputs',
      'states',
      'transitions',
      'behaviorSteps',
      'behaviorMarks',
      ...B.copyKinds
    ])
      source[k] = d[k].filter((r) => own.plan(k, r) === planId);
    const resolve = cloneRows(d, source),
      copy = find(d.behaviorPlans, resolve('behaviorPlans', planId));
    copy.name = name;
    return copy;
  }
  function selection(sc, ids) {
    const states = sc.states.filter((a) => ids.has(a.id)),
      transitions = sc.transitions.filter((t) => ids.has(t.from) && ids.has(t.to));
    const chosen = new Set(transitions.map((t) => t.id));
    const steps = sc.steps.filter((s) => (s.stateId ? ids.has(s.stateId) : chosen.has(s.transitionId)));
    const stepIds = new Set(steps.map((r) => r.id));
    const behaviorArgs = sc.design.behaviorArgs.filter((a) => stepIds.has(a.stepId) || ids.has(a.stateId));
    const uses = new Set(
      [...transitions, ...steps, ...behaviorArgs].flatMap((t) => [t.inputId, t.eventId, t.compareId, t.secondsId])
    );
    return structuredClone({
      states,
      transitions,
      behaviorSteps: steps,
      behaviorArgs,
      behaviorInputs: sc.inputs.filter((r) => uses.has(r.id)),
      outside: sc.transitions
        .filter((t) => ids.has(t.from) && !ids.has(t.to))
        .map((t) => sc.stateMap.get(t.to).name)
    });
  }
  function paste(d, clip, machineId, withInputs = false, dx = 32, dy = 32) {
    const m = find(d.machines, machineId),
      local = byId(d.behaviorInputs.filter((i) => i.planId === m.planId));
    const missing = clip.behaviorInputs.filter((i) => !local.has(i.id));
    if (missing.length && !withInputs)
      throw Error('需要连同依赖一起复制 · ' + missing.map((i) => i.name).join('、'));
    const resolve = cloneRows(d, { ...clip, behaviorInputs: missing }, (k, r) => {
      if (r.machineId) r.machineId = machineId;
      if (r.planId) r.planId = m.planId;
      if (k === 'states') {
        r.x += dx;
        r.y += dy;
        if (r.linkId && find(d.machines, r.linkId)?.planId !== m.planId) {
          delete r.linkId;
          delete r.child;
          delete r.entryId;
        }
        delete r.locked;
      }
      if (r.bends) r.bends = r.bends.map(([x, y]) => [x + dx, y + dy]);
    });
    const ids = clip.states.map((r) => resolve('states', r.id));
    if (!m.initialId && !m.chartRef && ids.length) m.initialId = ids[0];
    return ids;
  }

  // Cascades operate only on owned rows. Detaching an action never deletes its library capsule.
  function remove(d, removed) {
    if (!removed.behaviorPlans?.size && d.behaviorPlans.some((p) => p.baseId)) {
      for (const k of B.inheritedKinds) {
        const ids = removed[k];
        if (ids?.size)
          for (const id of ids) for (const a of d[k]) if (a.baseId === id && !a.ownFields?.length) ids.add(a.id);
      }
    }
    const gone = (k, key) => !!key && removed[k]?.has(key);
    const drop = (k, missing) => {
      d[k] = d[k].filter((r) => {
        if (!gone(k, r.id) && !missing?.(r)) return true;
        (removed[k] ??= new Set()).add(r.id);
        return false;
      });
    };
    drop('behaviorPlans');
    for (const k of ['behaviorBindings', 'behaviorInputs', 'machines'])
      drop(k, (r) => gone('behaviorPlans', r.planId));
    drop('states', (r) => gone('machines', r.machineId));
    drop('transitions', (r) => gone('machines', r.machineId) || gone('states', r.from) || gone('states', r.to));
    for (const k of ['behaviorSteps', 'behaviorMarks', 'behaviorReviews'])
      drop(
        k,
        (r) => gone('states', r.stateId) || gone('transitions', r.transitionId) || gone('machines', r.machineId)
      );
    drop('behaviorOverrides', (r) => gone('behaviorPlans', r.planId));
    for (const cleanup of B.cleanups) cleanup(d, removed, gone, drop);
    for (const p of d.behaviorPlans)
      if (gone('machines', p.mainId)) p.mainId = d.machines.find((m) => m.planId === p.id)?.id || '';
    for (const m of d.machines) if (gone('states', m.initialId)) m.initialId = '';
    for (const n of d.states)
      if (gone('machines', n.linkId)) {
        delete n.linkId;
        delete n.child;
        delete n.history;
        delete n.entryId;
      }
    for (const a of d.behaviorMarks) if (a.members) a.members = a.members.filter((v) => !gone('states', v));
    for (const t of [...d.transitions, ...d.behaviorSteps])
      for (const f of ['eventId', 'inputId', 'compareId', 'secondsId'])
        if (gone('behaviorInputs', t[f])) {
          delete t[f];
          t.draft = true;
        }
    if (removed.behaviorBindings?.size) restoreDefaults(d);
    return removed;
  }
  Object.assign(B, {
    id,
    find,
    byId,
    ordered,
    byOrder,
    labels,
    collections,
    empty,
    plan,
    machine,
    state,
    step,
    transition,
    input,
    event,
    scene,
    bind,
    makeDefault,
    defaultPlan,
    overrideCapsules,
    override,
    effective,
    copyOverrides,
    reconcile,
    usage,
    detach,
    translate,
    references,
    owners,
    restoreDefaults,
    copyPlan,
    cloneRows,
    selection,
    paste,
    remove,
    subjectKey,
    pending,
    chartFields,
    hints,
    append,
    copyKinds: [],
    cleanups: [],
    integrity: [],
    diagnostics: [],
    scopedRows: [],
    translators: []
  });
})();
