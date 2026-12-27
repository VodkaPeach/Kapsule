'use strict';
(() => {
  const E = window.EC,
    { check } = E;
  // A group compares the same samples of the same batch on both sides. Verification cases
  // stay anchored to the user's original tests, even when a reply proposes changing those tests.
  function trialSpec(s, task) {
    const d = s.economy,
      m = E.byId(s),
      batch = m.ecBatches.get(task.batchId);
    const study = m.ecStudies.get(task.studyId);
    const groups = [];
    let n = 0;
    if (batch) {
      const fixed = { ...batch, planId: study?.planId ?? batch.planId, store: 'summary' };
      const q = m.ecScenarios.get(batch.scenarioId),
        model = m.ecModels.get(q.targetModelId);
      fixed.rounds ??= q.rounds ?? 1;
      fixed.seed ??= q.seed ?? model.seed ?? '1';
      fixed.strategyId ??= q.strategyId;
      fixed.planId ??= q.planId;
      fixed.manual ??= q.manual;
      const append = (spec, test) => {
        groups.push({ index: groups.length, from: n, spec, test });
        n += spec.runs;
      };
      append(fixed);
      for (const test of d.ecCases) if (test.batchId === batch.id) append(E.caseSpec(fixed, test), test);
    }
    check(!task.batchId || batch, '原任务的独立实验已不存在');
    return {
      name: task.origin.name + ' · 本地对照',
      taskId: task.id,
      runs: n || 1,
      groups,
      budgetTime: batch?.budgetTime,
      budgetMB: batch?.budgetMB
    };
  }
  function compact(row) {
    const a = {
      sample: row.sample,
      valid: row.valid,
      random: row.random,
      stop: row.stop,
      reason: row.reason
    };
    for (const k of Object.keys(E.metrics)) if (Number.isFinite(row[k])) a[k] = row[k];
    return a;
  }
  function* nextTrial(iterator) {
    while (true) {
      const e = iterator.next();
      check(!e.done, '试算中途结束，无法取得指定样本');
      if (e.value) return compact(e.value);
      yield;
    }
  }
  function* comparisonSeries(payload, start = 0) {
    const {
      spec,
      design,
      attributes: { candidate }
    } = payload;
    if (!spec.groups.length) {
      if (!start) yield { sample: 1, valid: true, rounds: 0 };
      return;
    }
    for (const group of spec.groups) {
      const offset = Math.max(0, start - group.from),
        q = group.spec;
      if (offset >= q.runs) continue;
      const left = E.experimentSeries(design, q, offset),
        right = E.experimentSeries(candidate, q, offset);
      for (let i = offset; i < q.runs; i++) {
        const before = yield* nextTrial(left),
          after = yield* nextTrial(right);
        check(before.sample === after.sample, '对照样本不一致');
        yield {
          sample: group.from + i + 1,
          group: group.index,
          before,
          after,
          rounds: before.rounds + after.rounds,
          valid: before.valid && after.valid
        };
      }
    }
  }
  E.taskEngines.comparisons = comparisonSeries;
  Object.assign(E, { trialSpec, comparisonSeries });
})();
