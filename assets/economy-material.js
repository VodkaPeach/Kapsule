'use strict';
(() => {
  const E = window.EC,
    { check } = E;
  function publicRow(row) {
    const copy = structuredClone(row);
    if (copy) for (const k of E.privateFields) delete copy[k];
    return copy;
  }
  function representatives(rows, center) {
    const samples = {};
    let min = Infinity,
      max = -Infinity,
      mid = Infinity;
    for (const row of rows) {
      const { sample, profit } = row;
      if (!row.valid) {
        samples.unverified ??= sample;
        continue;
      }
      if (row.exitSuccess) samples.success ??= sample;
      if (row.failures) samples.failure ??= sample;
      if (row.interrupted) samples.interrupted ??= sample;
      if (profit < min) {
        min = profit;
        samples.low = sample;
      }
      if (profit > max) {
        max = profit;
        samples.high = sample;
      }
      const d = Math.abs(profit - center);
      if (d < mid) {
        mid = d;
        samples.median = sample;
      }
    }
    return samples;
  }
  function analysisMaterial(s, spec, rows, { samples = '', detail = false, checks = false } = {}) {
    const ctx = E.prepareExperiment(s, spec.scenarioId, E.experimentOptions(spec));
    const terms = publicRow(spec);
    terms.seed ??= ctx.scenario.seed ?? ctx.sc.model.seed ?? '1';
    terms.rounds ??= ctx.scenario.rounds ?? 1;
    terms.planId ??= ctx.scenario.planId;
    terms.strategyId ??= ctx.scenario.strategyId;
    const summary = E.experimentSummary(rows),
      metrics = {},
      incidents = new Map();
    for (const k of [
      'profit',
      'income',
      'expense',
      'wallet',
      'exitRate',
      'interrupted',
      'balance',
      'minimum',
      'peak',
      'risk',
      'goal',
      'goalRounds'
    ]) {
      const value = E.estimate(rows, k);
      if (value.count) metrics[k] = value;
    }
    for (const row of rows)
      for (const code of new Set(E.incidentsFor(row).map((a) => a.code))) {
        if (!incidents.has(code))
          incidents.set(code, { code, name: E.checkNames[code], count: 0, sample: row.sample });
        incidents.get(code).count++;
      }
    const material = {
      type: 'kapsule-economy-analysis',
      version: 1,
      terms,
      summary,
      metrics,
      basis:
        '每个独立实验一条样本。仅纳入有效且有读数的样本，比例写 0 到 1。二元事件用 Wilson 区间，连续指标用均值近似区间，置信度 95%。',
      statement: E.combineStatements(rows),
      incidents: [...incidents.values()],
      representatives: representatives(rows, metrics.profit?.p50)
    };
    if (checks) material.checks = E.economicChecks(s, spec, rows);
    const ids = E.sampleIds(samples);
    check(!detail || ids.size, '请明确选择要带流水的样本');
    const bySample = new Map(rows.map((a) => [a.sample, a]));
    if (ids.size)
      material.samples = [...ids].map((sample) => {
        const row = bySample.get(sample);
        check(row, '样本 ' + sample + ' 不在本次结果内');
        const { statement, series, ...reading } = row;
        if (!detail) return reading;
        const run = E.runExperiment(ctx, { sample });
        check(
          run.stats.wallet === row.wallet &&
            run.stats.profit === row.profit &&
            run.stop.kind === row.stop &&
            run.stats.seconds === row.seconds,
          '样本 ' + sample + ' 的复算与原结果不一致，请检查实验条件'
        );
        return { ...reading, seed: run.seed, events: run.events };
      });
    return structuredClone(material);
  }
  function trialMaterial(proof) {
    const { taskId, revision, at, source, status, changes, before, after, diffs, sample, spec } = proof;
    const conditions = spec.groups.map((g) => ({ spec: publicRow(g.spec), test: publicRow(g.test) }));
    const first = proof.first && {
      position: proof.first.position,
      round: proof.first.round,
      from: proof.first.before?.name,
      to: proof.first.after?.name
    };
    return structuredClone({
      type: 'kapsule-economy-comparison',
      version: 1,
      taskId,
      revision,
      at,
      source,
      status,
      changes,
      before,
      after,
      diffs,
      sample,
      conditions,
      first
    });
  }
  function studyMaterial(ctx, rows, selected) {
    const { study, axes, goals, preview } = ctx;
    const { best, ...summary } = E.studySummary(ctx, rows);
    const fields = axes.map((a) => ({ name: a.name, unit: a.unit, value: a.base, axis: publicRow(a.row) }));
    return structuredClone({
      type: 'kapsule-economy-search',
      version: 1,
      conditions: publicRow(study),
      experiment: publicRow(ctx.batch),
      goals: goals.map(publicRow),
      fields,
      preview,
      summary,
      best,
      selected
    });
  }
  function withMaterial(task, attachment) {
    check(
      ['kapsule-economy-analysis', 'kapsule-economy-comparison', 'kapsule-economy-search'].includes(
        attachment?.type
      ),
      '请选择工作台生成的资料'
    );
    const a = structuredClone(task);
    a.attachments.push(structuredClone(attachment));
    a.revision++;
    return a;
  }
  Object.assign(E, { analysisMaterial, trialMaterial, studyMaterial, withMaterial });
})();
