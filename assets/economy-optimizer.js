'use strict';
(() => {
  const E = window.EC,
    { check, clean } = E;
  function goalScore(g, value) {
    check(Number.isFinite(value), g.name + ' 没有可用读数');
    const delta = clean(value - (g.target ?? 0)),
      margin = g.tolerance ?? 0;
    const error = { ge: -delta, le: delta, eq: Math.abs(delta) }[g.direction];
    const gap = error == null ? 0 : Math.max(0, clean(error - margin));
    const preference = g.direction === 'min' ? value : g.direction === 'max' ? -value : 0;
    const weight = g.weight ?? 1;
    return {
      value,
      delta,
      gap,
      met: gap === 0,
      penalty: (gap * weight) / Math.max(1, Math.abs(g.target ?? 0)),
      preference: preference * weight
    };
  }
  const reportFields = [
    'profit',
    'wallet',
    'balance',
    'exitRate',
    'interrupted',
    'risk',
    'rounds',
    'seconds',
    'income',
    'expense',
    'minimum',
    'assets'
  ];
  function summarizeCandidate(ctx, trial, readings) {
    const metrics = {};
    let rounds = 0,
      valid = 0;
    for (const a of readings) {
      rounds += a.rounds;
      if (a.valid) valid++;
    }
    for (const k of reportFields) {
      let n = 0,
        sum = 0;
      for (const a of readings)
        if (a.valid && Number.isFinite(a[k])) {
          sum += a[k];
          n++;
        }
      if (n) metrics[k] = clean(sum / n);
    }
    const result = {
      valid: valid === readings.length,
      rounds,
      metrics,
      count: readings.length,
      verified: valid
    };
    if (!result.valid) return { ...result, reason: '存在未完成实验或待确认步骤' };
    const scores = new Map();
    try {
      result.goals = ctx.goals.map((g) => {
        let value, count;
        if (g.metric) {
          const stat = g.measure || 'mean';
          const d = E.estimate(readings, g.metric);
          value =
            stat === 'mean'
              ? d.mean
              : stat === 'lower' || stat === 'upper'
                ? d[stat]
                : E.distribution(readings.map((a) => a[g.metric]))[stat];
          count = d.count;
          check(
            count === valid || ['goalRounds', 'goalSeconds', 'goalCost'].includes(g.metric),
            g.name + ' 有缺失读数'
          );
        } else value = trial.c.resolve('def:' + g.definitionId).value;
        const score = goalScore(g, value),
          p = g.priority ?? 1;
        if (!scores.has(p)) scores.set(p, [0, 0]);
        const pair = scores.get(p);
        pair[0] += score.penalty;
        pair[1] += score.preference;
        return { id: g.id, ...score, count };
      });
    } catch (e) {
      return { ...result, valid: false, reason: e.message };
    }
    result.feasible = result.goals.every((a) => a.met);
    result.rank = [...scores.keys()].sort((a, b) => a - b).flatMap((p) => scores.get(p));
    return result;
  }
  function* evaluateCandidate(ctx, values) {
    let trial;
    try {
      trial = E.withValues(ctx, values);
      if (!E.truth(trial.c, ctx.study.constraint))
        return { valid: false, excluded: true, reason: '未满足组合条件', rounds: 0 };
    } catch (e) {
      return { valid: false, reason: e.message, rounds: 0 };
    }
    const readings = [];
    if (trial.batch) {
      for (const row of E.experimentSeries(trial.s, trial.batch)) {
        if (!row) {
          yield;
          continue;
        }
        const { series, statement, incidents, ...stats } = row;
        readings.push(stats);
      }
    }
    return summarizeCandidate(ctx, trial, readings);
  }
  function* studySeries(s, id, start = 0) {
    const ctx = E.prepareStudy(s, id);
    for (let index = start; index < ctx.spec.runs; index++) {
      const values = E.combination(ctx, index);
      let result;
      try {
        result = yield* evaluateCandidate(ctx, values);
      } catch (e) {
        result = { valid: false, rounds: 0, reason: e.message };
      }
      yield { sample: index + 1, values, ...result };
    }
  }
  function rankCandidates(a, b) {
    if (a.valid !== b.valid) return a.valid ? -1 : 1;
    if (a.valid) {
      if (a.feasible !== b.feasible) return a.feasible ? -1 : 1;
      for (let i = 0; i < a.rank.length; i++) if (a.rank[i] !== b.rank[i]) return a.rank[i] - b.rank[i];
    }
    return a.sample - b.sample;
  }
  function studySummary(ctx, rows) {
    let best = null,
      passing = 0,
      valid = 0,
      excluded = 0,
      experiments = 0;
    for (const r of rows) {
      if (r.valid) {
        valid++;
        if (!best || rankCandidates(r, best) < 0) best = r;
      }
      if (r.feasible) passing++;
      if (r.excluded) excluded++;
      experiments += r.count || 0;
    }
    const complete = rows.length === ctx.preview.space && !ctx.preview.draws && ctx.study.mode !== 'single';
    const invalid = rows.length - valid - excluded;
    const outcome = passing ? 'found' : invalid ? 'unverified' : complete ? 'infeasible' : 'partial';
    return { best, passing, valid, excluded, invalid, experiments, complete, outcome };
  }
  function study(s, id) {
    const ctx = E.prepareStudy(s, id),
      rows = [];
    for (const a of studySeries(s, id)) if (a) rows.push(a);
    return { rows, ...studySummary(ctx, rows) };
  }
  E.taskEngines.studies = (payload, start) => studySeries(payload.design, payload.spec.studyId, start);
  Object.assign(E, { goalScore, evaluateCandidate, studySeries, study, rankCandidates, studySummary });
})();
