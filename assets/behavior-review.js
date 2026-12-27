'use strict';
(() => {
  const B = window.SB,
    X = window.WorkspaceIO;
  const { canonical, token, check } = X;
  const compact = (v) => {
    if (v == null) return '未设';
    const s = typeof v === 'object' ? JSON.stringify(v) : B.fmt(v);
    return s.length > 90 ? s.slice(0, 88) + '…' : s;
  };
  function reviewTask(s, opt) {
    const skipped = new Set(opt.behaviorSkip || []),
      picks = [],
      denied = [],
      conflicts = [],
      problems = [],
      children = new Map();
    const task = opt.behaviorTask;
    const guards = B.taskGuard(s.behavior, task);
    const maps = new Map();
    if (task.scope !== 'instance')
      for (const k of B.inheritedKinds)
        for (const r of s.behavior[k]) {
          if (!r.baseId) continue;
          const t = token(k, r.baseId);
          if (!children.has(t)) children.set(t, []);
          children.get(t).push(r);
        }
    function pick(k, id, f, name, before, value) {
      const key = JSON.stringify([k, id, f]);
      if (canonical(before) === canonical(value)) return false;
      if (children.get(token(k, id))?.some((r) => !r.ownFields?.includes(f))) {
        denied.push(name + ' · 会间接改动受保护的派生方案');
        return false;
      }
      if (task.scope !== 'instance' && !X.behaviorPosition(k, f)) {
        if (!maps.has(k)) maps.set(k, B.byId(s.behavior[k] || []));
        const row = maps.get(k).get(id);
        const reason = guards.check(k, row) || guards.check(k, { ...row, [f]: value });
        if (reason) {
          denied.push(name + ' · ' + reason);
          return false;
        }
      }
      const on = !skipped.has(key);
      picks.push({ key, on, k, id, f, name, before: compact(before), after: compact(value) });
      return on;
    }
    return { denied, picks, pick, conflicts, problems, opt, guards };
  }
  // Include new rows created by propagation. Imported rows have already been matched, including remapped keys.
  function collectAdditions(c, previous, current, changed) {
    if (c.d.workspace !== 'behavior') return;
    for (const k of B.inheritedKinds)
      for (const r of current[k].values()) {
        if (previous[k].has(r.id) || changed.has(token(k, r.id))) continue;
        c.changes.push({ k, id: r.id, title: B.labels[k] + ' · ' + X.name(r), action: '新增', after: r });
      }
  }
  function reviewPlans(c) {
    const task = c.opt.behaviorTask;
    if (task?.kind === 'new') return c.included.behaviorPlans;
    if (task) return new Set([task.planId]);
    const index = B.owners(c.result.behavior),
      plans = new Set();
    for (const a of c.changes)
      if (a.action !== '复用' && a.after && X.behavior.includes(a.k)) {
        const plan = index.plan(a.k, a.after);
        if (plan) plans.add(plan);
      }
    return plans;
  }
  function impactReport(s, c) {
    const index = B.owners(s.behavior),
      charts = new Set(),
      plans = new Set(),
      lines = new Set();
    for (const a of c.changes) {
      if (a.action === '复用' || !X.behavior.includes(a.k) || (!c.included[a.k].has(a.id) && a.action !== '删除'))
        continue;
      const i = a.before ? index : (c.impactOwners ??= B.owners(c.result.behavior));
      const p = i.plan(a.k, a.before || a.after),
        m = i.chart(a.k, a.before || a.after);
      if (p) plans.add(p);
      if (m) charts.add(m);
    }
    const graph = B.byId(s.behavior.machines);
    const name = (m) => graph.get(m)?.name || m;
    const callers = new Map();
    for (const k of ['states', 'behaviorSteps', 'behaviorNodes', 'behaviorCells'])
      for (const r of s.behavior[k]) {
        const called = k === 'states' ? r.linkId : r.targetId;
        if (!called) continue;
        if (!callers.has(called)) callers.set(called, new Set());
        callers.get(called).add(index.chart(k, r));
      }
    for (const id of charts)
      for (const from of callers.get(id) || []) {
        lines.add('「' + name(from) + '」调用「' + name(id) + '」');
        charts.add(from);
      }
    for (const p of plans) {
      const impacted = B.impact(s, p, c.result.behavior);
      for (const a of impacted) {
        const title = (a.direct ? '直接修改' : '间接使用') + ' · ' + a.plan.name;
        const names = (rows) => rows.map((o) => o.name || o.id).join('、');
        if (a.capsules.length) lines.add(title + ' · ' + a.capsules.join('、'));
        if (a.changedInstances.length) lines.add(title + ' · 会更新 ' + names(a.changedInstances));
        if (a.protectedInstances.length) lines.add(title + ' · 保留实例覆盖 ' + names(a.protectedInstances));
        if (!a.direct)
          lines.add(title + ' · ' + (a.edits.length ? '同步 ' + a.edits.length + ' 项' : '保留局部设置'));
      }
    }
    return [...lines];
  }
  function relatedCases(c) {
    const plans = reviewPlans(c),
      d = c.result.behavior;
    return d.behaviorCases.filter(
      (r) =>
        plans.has(r.planId) ||
        d.behaviorObjects.some(
          (o) => o.sceneId === r.sceneId && (plans.has(o.solutionId) || o.plans?.some((id) => plans.has(id)))
        )
    );
  }
  async function checkCases(c, update, active) {
    const cases = relatedCases(c),
      results = [];
    const frame = () => new Promise((r) => setTimeout(r, 0));
    for (const a of cases) {
      if (!active()) return;
      try {
        const run = new B.CaseRun(c.result, a.id);
        let report;
        while (!(report = run.run(350))) {
          if (!active()) return;
          await frame();
        }
        results.push({
          name: a.name,
          status: report.status,
          reason: report.first?.reason || report.stopped || ''
        });
      } catch (e) {
        results.push({ name: a.name, status: 'invalid', reason: e.message });
      }
      if (!active()) return;
      update(results, cases.length);
      await frame();
    }
    return results;
  }
  function checkAdded(c, task, change) {
    const { k, id, after } = change;
    check(after && task.additions?.includes(k) && c.included[k].has(id), '回传会间接新增受保护的' + X.labels[k]);
    check(
      (c.addedOwners ??= B.owners(c.result.behavior)).plan(k, after) === task.planId,
      '新增内容必须属于原任务方案'
    );
  }
  Object.assign(B, { reviewTask, collectAdditions, impactReport, relatedCases, checkCases, checkAdded });
})();
