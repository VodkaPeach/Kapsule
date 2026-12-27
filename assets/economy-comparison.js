'use strict';
(() => {
  const E = window.EC,
    { check, clean } = E;
  const diff = (a, b) => {
    const deltas = {};
    for (const k of Object.keys(b))
      if (Number.isFinite(b[k]) && Number.isFinite(a[k])) deltas[k] = clean(b[k] - a[k]);
    return deltas;
  };
  function formulaDiff(sc1, sc2) {
    const a = E.inspect(sc1),
      b = E.inspect(sc2),
      out = [];
    for (const [key, r] of b) {
      const left = sc1.entries.get(key),
        right = sc2.entries.get(key);
      if (right.k !== 'ecDefinitions') continue;
      const f = (x) => x?.formula;
      const original = f(sc1.overrides.get(key) || left?.row),
        next = f(sc2.overrides.get(key) || right.row);
      if (original == null && next == null) continue;
      const prev = a.get(key);
      if (
        !prev ||
        prev.error !== r.error ||
        JSON.stringify(prev.value) !== JSON.stringify(r.value) ||
        original !== next
      )
        out.push({
          key,
          name: r.name,
          unit: r.unit,
          original,
          next,
          before: prev?.value,
          after: r.value,
          error: r.error || prev?.error
        });
    }
    return out;
  }
  function firstChange(a, b) {
    const fields = [
      'id',
      'kind',
      'round',
      'status',
      'outcome',
      'at',
      'wallet',
      'income',
      'expense',
      'changes',
      'shortfalls',
      'adjustments',
      'answer',
      'value',
      'assets'
    ];
    const value = (e) => (e ? JSON.stringify(fields.map((k) => e[k])) : null);
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      const left = a[i],
        right = b[i];
      if (value(left) !== value(right))
        return { position: i, round: (left || right).round, before: left, after: right };
    }
    return null;
  }
  function compareExperiments(a, b, sample = 1) {
    const run = ({ s, batch }) => E.campaign(s, batch.scenarioId, E.experimentOptions(batch, sample));
    const x = run(a),
      y = run(b);
    return {
      sample,
      first: firstChange(x.events, y.events),
      deltas: diff(x.stats, y.stats),
      before: x.stats,
      after: y.stats,
      stopBefore: x.stop,
      stopAfter: y.stop
    };
  }
  function candidate(ctx, row) {
    check(row.valid, '请先选择有有效读数的组合');
    const actual = E.combination(ctx, row.sample - 1);
    check(
      actual.length === row.values.length && actual.every((x, i) => x === row.values[i]),
      '参数范围已变化，请重算组合'
    );
    return E.withValues(ctx, actual);
  }
  function studyComparison(s, id, row, base, sample = 1) {
    const ctx = E.prepareStudy(s, id);
    const left = base
      ? candidate(ctx, base)
      : { s, sc: ctx.sc, batch: ctx.batch && { ...ctx.batch, planId: ctx.planId } };
    const right = candidate(ctx, row);
    const parameters = ctx.axes.map((a, i) => ({
      name: a.name,
      unit: a.unit,
      before: base?.values[i] ?? a.base,
      after: row.values[i]
    }));
    const formulas = formulaDiff(left.sc, right.sc);
    const runtime = ctx.batch ? compareExperiments(left, right, sample) : {};
    return { parameters, formulas, left, right, ...runtime };
  }
  function saveCandidate(s, id, row, name, asBatch = false, uid = () => window.WorkspaceIO.uid()) {
    const ctx = E.prepareStudy(s, id),
      d = s.economy;
    check(name?.trim(), '请为方案命名');
    check(!asBatch || ctx.batch, '公式实验没有可复制的独立实验');
    candidate(ctx, row);
    const planId = ctx.planId ? E.duplicatePlan(d, ctx.planId, name, uid) : uid();
    if (!ctx.planId) d.ecPlans.push({ id: planId, name });
    E.assignStudyValues(s, planId, ctx, row.values, uid);
    let batchId;
    if (asBatch) {
      batchId = uid();
      d.ecBatches.push({ ...structuredClone(ctx.batch), id: batchId, planId, name: name + ' · 对照' });
    }
    E.validate(s);
    return { planId, batchId };
  }
  Object.assign(E, {
    numericDiff: diff,
    formulaDiff,
    firstChange,
    compareExperiments,
    studyComparison,
    saveCandidate
  });
})();
