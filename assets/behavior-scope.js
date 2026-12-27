'use strict';
(() => {
  const B = window.SB;
  const inputsOf = (k, r, inputs) =>
    k === 'behaviorInputs' ? r : inputs.get(k === 'behaviorEventFields' ? r.eventId : r.inputId);
  // Traverse backwards from a changed subchart. References are identities, never display names.
  function usageGraph(d) {
    const index = B.owners(d),
      charts = B.byId(d.machines),
      inputs = B.byId(d.behaviorInputs);
    const calls = new Map(),
      starts = new Map(),
      shared = new Map();
    function put(map, key, value) {
      if (!key) return;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(value);
    }
    for (const k of ['states', 'behaviorSteps', 'behaviorNodes', 'behaviorCells'])
      for (const r of d[k]) {
        const from = index.chart(k, r);
        put(calls, k === 'states' ? r.linkId : r.targetId, { from, k, id: r.id });
        if (k === 'behaviorSteps') put(starts, r.runPlanId, index.plan(k, r));
      }
    for (const p of d.behaviorPlans) put(starts, p.followId, p.id);
    function sharedName(i) {
      if (!i) return;
      if (i.kind === 'event') return i.sharedKey?.trim() ? 'event/' + i.sharedKey.trim() : undefined;
      if (['shared', 'public'].includes(i.scope)) return i.scope + '/' + (i.sharedKey || i.name);
    }
    for (const i of inputs.values()) put(shared, sharedName(i), i);
    function listeners(k, r) {
      if (!['behaviorInputs', 'behaviorEventFields', 'behaviorSteps'].includes(k)) return [];
      const i = inputsOf(k, r, inputs);
      if (!i || (k === 'behaviorSteps' && i.kind === 'event' && !['emit', 'interact'].includes(r.kind)))
        return [];
      return (shared.get(sharedName(i)) || []).filter((a) => a.planId !== i.planId);
    }
    function upstream(id) {
      const stack = new Set([id]),
        users = [];
      for (const m of stack)
        for (const u of calls.get(m) || []) {
          users.push({ ...u, called: m, planId: charts.get(u.from)?.planId });
          stack.add(u.from);
        }
      return users;
    }
    return { index, charts, inputs, upstream, starts, listeners };
  }
  function taskGuard(d, task) {
    const graph = usageGraph(d),
      cache = new Map(),
      p = task.planId;
    const children = new Map();
    if (task.scope !== 'instance')
      for (const k of B.inheritedKinds)
        for (const r of d[k]) {
          if (!r.baseId) continue;
          const key = window.WorkspaceIO.token(k, r.baseId);
          if (!children.has(key)) children.set(key, []);
          children.get(key).push(r);
        }
    const inherited = (k, id, f) =>
      children.get(window.WorkspaceIO.token(k, id))?.some((r) => !r.ownFields?.includes(f));
    function check(k, r) {
      if (!r || !B.inheritedKinds.includes(k) || task.scope === 'instance') return;
      if (graph.listeners(k, r).length) return '公共事件或变量由其他方案使用';
      if (k === 'behaviorSteps' && r.runPlanId && r.runPlanId !== p) return '该步骤会启停任务外的方案';
      if (k === 'behaviorPlans' && r.followId && r.followId !== p) return '后续方案不在修改范围内';
      if (graph.starts.get(p)?.some((id) => id !== p)) return '其他方案依赖此方案';
      const chart = graph.index.chart(k, r);
      if (!chart) return;
      if (!cache.has(chart)) {
        const used = graph.upstream(chart),
          counts = new Map();
        let reason;
        for (const u of used) {
          if (u.planId !== p) reason = '其他方案也在调用此子行为';
          const n = (counts.get(u.called) || 0) + 1;
          counts.set(u.called, n);
          if (n > 1 && task.scope !== 'behaviorPlans') reason = '共享子行为有多个调用位置，请先核对整个方案';
        }
        cache.set(chart, reason);
      }
      return cache.get(chart);
    }
    return { check, inherited };
  }
  Object.assign(B, { usageGraph, taskGuard });
})();
