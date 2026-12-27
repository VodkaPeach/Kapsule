'use strict';
(() => {
  const B = window.SB,
    X = window.WorkspaceIO;
  // The preview already contains the incoming design. Rebuild a narrower result from the
  // untouched local project so a redirected update never advances its upstream sync baseline.
  function narrowResult(s, c, change) {
    const result = structuredClone(s);
    if (!result.exchange) result.exchange = { source: c.exchange.source, links: [], records: [], pending: [] };
    change(result);
    B.propagate(result.behavior, s.behavior);
    B.validate(result);
    c.result = window.KapsuleProjects.normalize(result);
    c.changes = [];
    for (const k of X.allowed.behavior) {
      c.included[k] = new Set();
      if (!B.collections.includes(k)) continue;
      const prior = B.byId(s.behavior[k]);
      for (const after of c.result.behavior[k]) {
        const before = prior.get(after.id);
        if (before && B.equal(before, after)) continue;
        c.included[k].add(after.id);
        c.changes.push({
          k,
          id: after.id,
          title: B.labels[k] + ' · ' + X.name(after),
          action: before ? '更新' : '新增',
          before,
          after
        });
      }
    }
    c.counts = Object.fromEntries(
      ['新增', '更新', '复用', '删除'].map((v) => [v, c.changes.filter((a) => a.action === v).length])
    );
    c.counts['冲突'] = c.conflicts.length;
    c.changed = c.changes.length > 0;
    c.warnings = [];
  }
  function destinations(s, c, plan, changes) {
    const choices = new Map(),
      d = s.behavior;
    const remote = c.result.behavior;
    if (changes.every((a) => a.after) && B.find(remote.behaviorPlans, plan.id)) {
      choices.set('copy', {
        label: '新建独立方案副本',
        hint: '只改接副本内部的引用。已有主体、场景和关卡实例沿用原方案。',
        run(result) {
          const resolve = B.cloneRows(result.behavior, B.family(remote, plan.id));
          B.find(result.behavior.behaviorPlans, resolve('behaviorPlans', plan.id)).name += ' 副本';
        }
      });
    }
    if (
      !changes.every(
        (a) =>
          a.k === 'behaviorInputs' &&
          a.before &&
          a.after &&
          B.adjustable(a.before) &&
          B.diffKeys(a.before, a.after).every((f) => f === 'value')
      )
    )
      return choices;
    const edits = changes.map((a) => ({ inputId: a.id, value: a.after.value }));
    const compare = (read) =>
      changes
        .map(
          (a) =>
            a.before.name +
            ' · ' +
            B.fmt(read(a.id)) +
            ' → ' +
            B.fmt(a.after.value) +
            (a.before.unit ? ' ' + a.before.unit : a.before.kind === 'time' ? ' 秒' : '')
        )
        .join('，');
    for (const obj of B.usersOf(s, plan.id).objects) {
      const eff = B.effective(s, obj);
      if (eff.plan?.id !== plan.id || !edits.every((a) => eff.values.has(a.inputId))) continue;
      const title = obj.name || obj.id;
      choices.set('object/' + obj.id, {
        label: '仅覆盖实例 · ' + title,
        hint: compare((id) => eff.values.get(id)) + '。仅更新「' + title + '」，保留初始状态和其他实例设置。',
        run(result) {
          const taken = new Set(edits.map((a) => a.inputId));
          const values = (eff.local?.values || []).filter((a) => !taken.has(a.inputId)).concat(edits);
          B.override(result, obj, { ...eff.local, values });
        }
      });
    }
    for (const child of d.behaviorPlans) {
      if (child.baseId !== plan.id || d.behaviorPlans.some((p) => p.baseId === child.id)) continue;
      const rows = edits.map((e) =>
        d.behaviorInputs.find((i) => i.planId === child.id && i.baseId === e.inputId)
      );
      if (rows.some((i, k) => !i || !B.adjustable(i) || !B.accepts(i, edits[k].value))) continue;
      choices.set('derived/' + child.id, {
        label: '仅覆盖派生方案 · ' + child.name,
        hint:
          compare((id) => rows.find((i) => i.baseId === id).value) +
          '。仅更新「' +
          child.name +
          '」的局部覆盖。父方案与其他派生方案保持原值。',
        run(result) {
          rows.forEach((r, k) => {
            const item = B.find(result.behavior.behaviorInputs, r.id);
            item.value = edits[k].value;
            item.ownFields = [...new Set([...(item.ownFields || []), 'value'])];
          });
        }
      });
    }
    return choices;
  }
  function reviewDestination(s, c) {
    if (!c.changed || c.problems.length) return;
    const changes = c.changes.filter((a) => a.action !== '复用');
    const d = s.behavior,
      graph = B.usageGraph(d),
      next = B.usageGraph(c.result.behavior);
    const selected = changes.filter((a) => c.included[a.k]?.has(a.id) || a.action === '删除');
    const edits = selected.filter(
      (a) =>
        B.inheritedKinds.includes(a.k) &&
        (!a.before || !a.after || B.diffKeys(a.before, a.after).some((f) => !X.behaviorPosition(a.k, f)))
    );
    if (!edits.length) return;
    const plans = new Set(),
      other = new Set(),
      checked = new Set();
    const planName = (id) => B.find(d.behaviorPlans, id)?.name || id;
    for (const a of edits) {
      const r = a.before || a.after,
        g = a.before ? graph : next;
      const p = g.index.plan(a.k, r),
        chart = g.index.chart(a.k, r);
      if (!p || !B.find(d.behaviorPlans, p)) continue;
      plans.add(p);
      if (chart && !checked.has(chart)) {
        checked.add(chart);
        for (const u of graph.upstream(chart))
          if (!c.included[u.k].has(u.id))
            other.add('调用方 · ' + (graph.charts.get(u.from)?.name || planName(u.planId)));
      }
      for (const [index, item] of [
        [graph, a.before],
        [next, a.after]
      ])
        if (item)
          for (const listener of index.listeners(a.k, item))
            if (!c.included.behaviorInputs.has(listener.id))
              other.add('共享事件或变量 · ' + planName(listener.planId) + ' · ' + listener.name);
    }
    for (const p of plans) {
      const uses = B.impact(s, p, c.result.behavior);
      for (const a of uses) {
        if (!a.direct && a.edits.length && !c.included.behaviorPlans.has(a.plan.id))
          other.add('派生方案 · ' + a.plan.name);
        if (a.changedInstances.length)
          other.add('关卡实例 · ' + a.changedInstances.map((o) => o.name || o.id).join('、'));
        if (a.direct && a.bindings.some((b) => !c.included.behaviorBindings.has(b.id)))
          other.add('行为主体 · ' + a.capsules.join('、'));
      }
      for (const caller of graph.starts.get(p) || [])
        if (caller !== p && !c.included.behaviorPlans.has(caller)) other.add('联动方案 · ' + planName(caller));
    }
    if (!other.size) return;
    const options = [
      ['', '保留本地，暂不应用'],
      ['all', '更新全部使用方']
    ];
    const direct = selected.filter((a) => B.inheritedKinds.includes(a.k));
    const choices =
      plans.size === 1 && direct.length === selected.length && c.opt.mode !== 'replace'
        ? destinations(s, c, B.find(d.behaviorPlans, [...plans][0]), direct)
        : new Map();
    for (const [key, choice] of choices) options.push([key, choice.label]);
    const value = c.opt.behaviorDestination || '';
    c.destination = { options, value, impacts: [...new Set([...other, ...B.impactReport(s, c)])] };
    if (value === 'all') return;
    const choice = choices.get(value);
    if (!choice) {
      c.problems.push('还有其他使用方，请指定共享修改的应用范围，或关闭预览保留本地。');
      return;
    }
    c.destination.hint = choice.hint;
    narrowResult(s, c, choice.run);
  }
  B.reviewDestination = reviewDestination;
})();
