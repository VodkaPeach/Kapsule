'use strict';
(() => {
  const B = window.SB,
    X = window.WorkspaceIO;
  const formats = {
    html: '离线浏览与推演 · HTML',
    json: '通用行为数据 · JSON',
    pdf: '分页图表与文档 · PDF',
    md: '开发说明 · Markdown',
    svg: '矢量图 · SVG',
    png: '位图 · PNG',
    csv: '表格 · CSV',
    xlsx: '工作簿 · XLSX'
  };
  const deliveryDefaults = {
    scope: 'behaviorPlans',
    format: 'html',
    mode: 'design',
    theme: 'light',
    density: 'normal',
    width: 1800,
    notes: false,
    parameters: true,
    capsules: true,
    checks: true,
    verification: true,
    history: false,
    independent: false,
    levels: true
  };
  const externalOps = new Set([
    'manual',
    'external',
    'describe',
    'action',
    'interact',
    'move',
    'route',
    'face',
    'distance'
  ]);
  function deliveryScope(s, opt) {
    const a = s.behavior,
      all = opt.scope === 'all';
    const ids = all ? a.behaviorPlans.map((r) => r.id) : opt.ids || [];
    const roots =
      all || opt.scope === 'behaviorPlans'
        ? ids
        : a.machines
            .filter((r) =>
              opt.scope === 'machines'
                ? ids.includes(r.id)
                : B.selectedKinds.some((k) => a[k].some((v) => v.machineId === r.id && ids.includes(v.id)))
            )
            .map((r) => r.planId);
    X.check(roots.length, '请选择要交付的方案、图表或选区');
    const plans = new Set(roots);
    const full = all || opt.scope === 'behaviorPlans';
    const scenes = a.behaviorScenes.filter(
      (r) => full && plans.has(r.planId) && (!opt.sceneIds || opt.sceneIds.includes(r.id))
    );
    const sceneIds = new Set(scenes.map((r) => r.id));
    const cases = a.behaviorCases.filter(
      (r) => sceneIds.has(r.sceneId) && opt.verification && (!opt.caseIds || opt.caseIds.includes(r.id))
    );
    const caseIds = new Set(cases.map((r) => r.id));
    // Restrict scene and validation dependencies before following their plan references.
    const design = {
      ...a,
      behaviorScenes: scenes,
      behaviorCases: cases,
      behaviorExperiments: [],
      behaviorReviews: []
    };
    for (const k of ['behaviorObjects', 'behaviorSignals'])
      design[k] = a[k].filter((r) => sceneIds.has(r.sceneId));
    design.behaviorExpectations = a.behaviorExpectations.filter((r) => caseIds.has(r.caseId));
    for (const k of B.privateCollections) design[k] = [];
    if (!opt.levels) design.behaviorOverrides = design.behaviorLinks = [];
    const data = X.exportData({ ...s, behavior: design }, 'behavior', {
      scope: opt.scope,
      ids,
      independent: opt.independent,
      omitHistory: true,
      source: opt.source || s.exchange?.source || 'local'
    });
    const d = B.empty();
    for (const k of B.collections) d[k] = data[k] || [];
    X.check(d.behaviorPlans.length, '选区中未找到行为方案');
    return { roots: [...plans], full, d, data };
  }
  const plainConfig = (s, d, opt) => {
    const source = B.byId(s.items),
      attrs = new Map(),
      ranges = new Set(d.behaviorSenses.map((a) => a.rangeId));
    for (const i of d.behaviorInputs)
      if (i.scope === 'attribute') {
        const key = i.capsuleId || '';
        if (!attrs.has(key)) attrs.set(key, new Set());
        attrs.get(key).add(i.attrKey);
      }
    const ids = new Set();
    for (const k of B.collections)
      for (const row of d[k]) {
        if (row.capsuleId) ids.add(row.capsuleId);
        if (row.targetCapsuleId) ids.add(row.targetCapsuleId);
        if (k === 'behaviorInputs' && row.kind === 'capsule' && row.value) ids.add(row.value);
      }
    const items = [];
    if (opt.capsules)
      for (const id of ids) {
        const item = source.get(id);
        if (!item) continue;
        const copy = { id, title: item.title, groupId: item.groupId, tags: item.tags || [], attrs: [] };
        if (item.engineRefs?.length)
          copy.engineRefs = item.engineRefs.map(({ engine, key }) => ({ engine, key }));
        if (opt.notes && item.notes) copy.notes = item.notes;
        if (opt.parameters)
          for (const a of item.attrs || [])
            if (attrs.get(id)?.has(a.key) || attrs.get('')?.has(a.key)) {
              const { key, value, type } = a;
              copy.attrs.push({ key, value, type });
              if (type === 'capsule' && value) ids.add(value);
            }
        const used = (item.appearance?.ranges || []).filter((a) => ranges.has(a.id));
        if (used.length) copy.appearance = { ranges: structuredClone(used) };
        items.push(copy);
      }
    const groups = s.groups
      .filter((g) => items.some((a) => g.id === a.groupId))
      .map(({ id, name, fixedRole }) => ({ id, name, fixedRole }));
    return { items, groups, ids };
  };
  function publicResults(s, roots, opt) {
    const own = (r) => roots.includes(r.planId);
    const records = opt.history
      ? s.behavior.behaviorRecords
          .filter((r) => own(r) && (!opt.recordIds || opt.recordIds.includes(r.id)))
          .map((r) => ({
            name: r.name,
            id: r.id,
            created: r.created,
            planId: r.planId,
            seed: r.history.seed,
            time: r.history.time,
            events: r.history.events.map(({ time, op, kind, text, actor, plan, state, edge, ok }) => ({
              time,
              op,
              kind,
              text,
              actor,
              plan,
              state,
              edge,
              ok
            }))
          }))
      : [];
    const reports = opt.verification
      ? s.behavior.behaviorResults
          .filter((r) => own(r) && (!opt.resultIds || opt.resultIds.includes(r.id)))
          .map((r) => ({
            id: r.id,
            name: r.name,
            created: r.created,
            planId: r.planId,
            total: r.report.total,
            status: r.report.status,
            samples: r.report.samples.map((a) => ({
              caseId: a.caseId,
              name: a.name,
              seed: a.seed,
              status: a.status,
              elapsed: a.elapsed,
              first: a.first && { name: a.first.name, time: a.first.time, reason: a.first.reason },
              results: a.results?.map(({ name, status, time, reason }) => ({ name, status, time, reason }))
            }))
          }))
      : [];
    return { records, reports };
  }
  function workList(d, items, issues) {
    const list = [],
      own = B.owners(d);
    const add = (kind, r, reason) =>
      list.push({ kind, id: r.id, planId: own.plan(kind, r), machineId: own.chart(kind, r), reason });
    for (const a of B.pending(d)) add(a.k, a.r, B.externalKind(a) + '待解析 · ' + a.ref.name);
    for (const k of B.inheritedKinds)
      for (const r of d[k]) {
        if (r.draft || r.condition === 'draft') add(k, r, '补齐草稿内容');
        if (r.condition === 'manual' || r.nodeType === 'manual') add(k, r, '接入人工判断或提供运行时判断');
        if (k === 'behaviorSteps' && externalOps.has(r.kind || 'describe'))
          add(k, r, '接入' + (B.operations[r.kind || 'describe'] || r.kind) + ' · ' + (r.text || r.id));
      }
    for (const r of items)
      if (!r.engineRefs?.length) list.push({ kind: 'items', id: r.id, reason: '绑定外部资源 · ' + r.title });
    for (const r of issues)
      if (r.level === '错误')
        list.push({
          kind: r.focusKind || 'machines',
          id: r.focusId || r.machineId,
          planId: r.planId,
          machineId: r.machineId,
          reason: r.message
        });
    return list;
  }
  function redact(d, opt) {
    d.behaviorMarks = d.behaviorMarks.filter((r) => opt.notes || r.kind !== 'note');
    for (const k of B.collections)
      for (const r of d[k]) {
        if (!opt.notes) delete r.notes;
        if (opt.independent && B.inheritedKinds.includes(k)) B.detachRow(r);
      }
    if (!opt.parameters) {
      d.behaviorInputs = d.behaviorInputs.filter((i) => i.kind === 'event');
      for (const k of ['behaviorObjects', 'behaviorOverrides']) for (const r of d[k]) delete r.values;
    }
  }
  function levelNeeds(s, d) {
    const objects = B.byId(s.levelDesign.objects);
    return d.behaviorOverrides.map((a) => {
      const o = !a.objectSource && objects.get(a.objectId),
        track = o && s.levelDesign.patrols?.find((p) => p.objectId === o.id);
      const planId = a.planId || B.defaultPlan(d, a.capsuleId, a.capsuleRef);
      return {
        objectId: a.objectId,
        source: a.objectSource,
        name: o?.name,
        levelId: o?.levelId,
        floorId: o?.floorId,
        planId,
        patrolId: track?.id,
        routeId: track?.routeId,
        overrideId: a.id,
        links: d.behaviorLinks.filter((l) => l.overrideId === a.id).map((l) => l.id)
      };
    });
  }
  function deliverySlice(s, options = {}) {
    const opt = { ...deliveryDefaults, ...options };
    const { d, roots, full, data } = deliveryScope(s, opt);
    const from = B.byId(s.behavior.behaviorPlans);
    const lineage = d.behaviorPlans
      .map((r) => from.get(r.id))
      .filter((r) => r?.baseId || r?.baseRef)
      .map((r) => ({
        planId: r.id,
        parentId: r.baseId || r.baseRef.key,
        parentName: from.get(r.baseId)?.name || r.baseRef?.name
      }));
    const charts = new Set(d.machines.map((a) => a.id));
    const included = new Set(B.collections.flatMap((k) => d[k].map((r) => r.id)));
    const issues = B.checks(s)
      .filter(
        (a) =>
          charts.has(a.machineId) &&
          (!a.focusId || included.has(a.focusId)) &&
          (!a.stateId || included.has(a.stateId)) &&
          (!a.transitionId || included.has(a.transitionId))
      )
      .map(
        ({
          category,
          level,
          basis,
          planId,
          machineId,
          stateId,
          transitionId,
          message,
          focusKind,
          focusId,
          review
        }) => ({
          category,
          level,
          basis,
          planId,
          machineId,
          stateId,
          transitionId,
          message,
          focusKind,
          focusId,
          review: review?.status
        })
      );
    const { items, groups, ids } = plainConfig(s, d, opt);
    const names = roots.map((id) => from.get(id)?.name).filter(Boolean);
    const name = opt.name?.trim() || (names.length === 1 ? names[0] : '状态与行为 · ' + names.length + ' 份方案');
    const dependencies = {
      capsuleIds: [...ids],
      levels: opt.levels ? levelNeeds(s, d) : [],
      external: B.pending(d).map(({ k, r, kind, ref }) => ({ kind: k, id: r.id, requires: kind, ref }))
    };
    const todo = workList(d, items, issues);
    const notices = [];
    if (!full) notices.push('仅交付选定图表或选区，不包含完整测试场景。');
    if (!opt.parameters) notices.push('省略了参数与变量定义，需按标识补齐后推演。');
    if (!opt.capsules && ids.size) notices.push('只保留胶囊标识，需补齐胶囊及其属性后推演。');
    if (!opt.levels) notices.push('省略关卡实例覆盖与联动。');
    if (dependencies.levels.length) notices.push('关卡仅列实例与联动依赖。路线、地形和触发器由关卡另行提供。');
    if (dependencies.external.length)
      notices.push('有 ' + dependencies.external.length + ' 处引用待解析，相关操作需补齐依赖。');
    if (!opt.checks) notices.push('未附检查报告。无法执行的内容仍列入待实现清单。');
    const { records, reports } = publicResults(s, full ? roots : [], opt);
    redact(d, opt);
    const priority = (p) => (roots.includes(p) ? roots.indexOf(p) : -1);
    const byRoot = (x, y) =>
      (priority(x) < 0 ? Infinity : priority(x)) - (priority(y) < 0 ? Infinity : priority(y));
    d.behaviorPlans.sort((x, y) => byRoot(x.id, y.id));
    d.machines.sort(
      (x, y) =>
        byRoot(x.planId, y.planId) ||
        Number(y.id === from.get(y.planId)?.mainId) - Number(x.id === from.get(x.planId)?.mainId)
    );
    const interactive = opt.mode === 'interactive' && opt.format === 'html';
    const enabled = full && opt.parameters && (opt.capsules || !ids.size);
    const simulation = {
      scenes: [],
      cases: [],
      events: [],
      parameters: [],
      plans: []
    };
    if (interactive && enabled) {
      const selected = (list, id) => !list || list.includes(id);
      const active = new Set();
      const state = { items, groups, behavior: d, levelDesign: { objects: [] } };
      for (const scene of d.behaviorScenes) {
        try {
          const sim = new B.Simulation(state, scene.id, { history: 0 });
          if (sim.q.stop?.reason) throw Error(sim.q.stop.reason);
          if (!sim.q.actors.some((o) => o.runs.length)) throw Error('场景没有可运行的行为主体');
          for (const o of sim.q.actors) for (const r of o.runs) active.add(r.id);
          simulation.scenes.push(scene.id);
        } catch (e) {
          notices.push('场景「' + scene.name + '」无法启动 · ' + e.message);
        }
      }
      simulation.plans = [...active];
      simulation.events = d.behaviorInputs
        .filter((i) => active.has(i.planId) && i.kind === 'event' && selected(opt.events, i.id))
        .map((i) => i.id);
      simulation.parameters = d.behaviorInputs
        .filter((i) => active.has(i.planId) && B.adjustable(i) && selected(opt.parametersAllowed, i.id))
        .map((i) => i.id);
      simulation.cases = d.behaviorCases.filter((r) => simulation.scenes.includes(r.sceneId)).map((r) => r.id);
    }
    if (interactive && !simulation.scenes.length) notices.push('没有可启动的测试场景，本文件只能浏览。');
    return B.plain({
      type: 'kapsule-behavior',
      name,
      source: data.source,
      roots,
      scope: opt.scope,
      reuse: opt.independent ? 'effective' : 'linked',
      lineage,
      theme: opt.theme,
      density: opt.density,
      behavior: d,
      items,
      groups,
      dependencies,
      notices,
      execution: {
        timeUnit: 'second',
        transitionOrder: ['priority desc', 'depth desc', 'order asc'],
        branchOrder: 'order asc',
        coordinates: 'chart layout only'
      },
      tasks: todo,
      checks: opt.checks ? issues : [],
      records,
      reports,
      simulation
    });
  }
  Object.assign(B, { deliveryDefaults, deliveryFormats: formats, deliverySlice });
})();
