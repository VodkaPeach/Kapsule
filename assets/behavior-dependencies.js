'use strict';
window.SB.readerModule(() => {
  const B = window.SB;
  for (const k of B.inheritedKinds) B.extend(k, { baseRef: 'external' });
  for (const k of ['states', 'transitions']) B.extend(k, { entryRef: 'external' });
  for (const k of ['behaviorNodes', 'behaviorCells']) B.extend(k, { chartRef: 'external' });
  B.extend('behaviorArgs', { portRef: 'external', portId: 'ref' });
  // Resolve a whole generation together. A partially recovered parent must not overwrite the child's fields.
  function resolveParents(d, lookup) {
    const pending = d.behaviorPlans.filter((p) => p.baseRef);
    const unmatched = new Set();
    for (const p of pending) {
      const links = [];
      let ready = true;
      const family = B.family(d, p.id);
      for (const [k, rows] of Object.entries(family))
        for (const r of rows)
          if (r.baseRef) {
            const id = lookup(k, r.baseRef);
            if (!id) ready = false;
            links.push({ r, id });
          }
      if (!ready) {
        unmatched.add(p.baseRef.name);
        continue;
      }
      for (const { r, id } of links) {
        r.baseId = id;
        delete r.baseRef;
      }
    }
    return unmatched;
  }
  function cutCalls(ctx) {
    const { a, out, scope, source } = ctx;
    if (!['machines', 'selection'].includes(scope)) return;
    const index = new Map();
    for (const k of [
      'behaviorSteps',
      'behaviorNodes',
      'behaviorCells',
      'states',
      'transitions',
      'behaviorArgs'
    ]) {
      for (const [hint, field] of B.hints(k)) {
        if (!['targetId', 'entryId', 'portId'].includes(field)) continue;
        const kind = B.references[k][field];
        if (!index.has(kind)) index.set(kind, [B.byId(a[kind]), B.byId(out[kind])]);
        const [all, present] = index.get(kind);
        for (const r of out[k]) {
          const key = r[field];
          if (!key || present.has(key)) continue;
          r[hint] = { source, key, name: all.get(key)?.name || key };
          r[field] = '';
        }
      }
    }
  }
  // A plan-only transfer can leave verification evidence at home. Such files are merge-only.
  function omitExtras(ctx) {
    const { out, scope, opt } = ctx;
    if (scope !== 'behaviorPlans' || opt.snapshot || opt.origin) return;
    const removed = new Set(opt.excludeCases || []);
    if (removed.size) {
      out.behaviorCases = out.behaviorCases.filter((a) => !removed.has(a.id));
      out.behaviorExpectations = out.behaviorExpectations.filter((a) => !removed.has(a.caseId));
      out.behaviorExperiments = out.behaviorExperiments.filter((a) => !a.caseIds.some((id) => removed.has(id)));
    }
    if (opt.omitHistory || removed.size) {
      for (const k of [...B.archiveKinds, 'behaviorVersions']) out[k] = [];
      out.behaviorPartial = true;
    }
  }
  function externalKind(a) {
    return a.hint === 'baseRef' ? '父方案' : B.labels[a.kind] || '胶囊';
  }
  B.diagnostics.push((s, sc, add) => {
    const d = s.behavior;
    if (sc.plan?.baseRef && sc.machine.id === sc.plan.mainId)
      add(
        'ref-parent',
        '父方案「' + sc.plan.baseRef.name + '」待解析。可先查看已带来的生效内容，补入父方案后继续继承。'
      );
    const own = B.owners(d);
    for (const k of ['behaviorNodes', 'behaviorCells', 'behaviorArgs', 'states', 'transitions'])
      for (const a of d[k]) {
        const ref = a.entryRef || a.portRef || ((k === 'behaviorNodes' || k === 'behaviorCells') && a.chartRef);
        if (ref && own.chart(k, a) === sc.machine.id)
          add(
            'ref-call-' + a.id,
            '「' + ref.name + '」待解析。请导入对应子行为后推演。',
            k === 'states' ? a : null,
            k === 'transitions' ? a : null,
            '错误'
          );
      }
  });
  B.generation.push(
    '依赖未随附时，baseRef、chartRef、entryRef、portRef 记录原来源 source、标识 key 与名称 name。依次指向父方案及继承项、图表或初始状态、子状态入口和端口。保留这些字段。behaviorPartial 为 true 只允许合并。'
  );
  Object.assign(B, { resolveParents, cutCalls, omitExtras, externalKind });
});
