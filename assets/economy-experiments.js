'use strict';
(() => {
  const E = window.EC,
    { check } = E;
  function experimentOptions(spec, sample = 1) {
    const { seed, strategyId, rounds, manual, planId } = spec;
    return { seed, strategyId, rounds, manual, planId, sample };
  }
  function measureSample(ctx, spec, row) {
    let consecutive = 0,
      losing = 0;
    const accountIds = spec.accountIds?.length
      ? spec.accountIds
      : ctx.sc.model.walletId
        ? [ctx.sc.model.walletId]
        : [];
    const ledger = accountIds.length ? E.ledger(ctx.sc, accountIds) : null;
    Object.assign(row, { series: [], longestFailure: 0, incidents: [] });
    const seen = new Set();
    const note = (e, code, message) => {
      const k = code + '|' + (e.id || e.name);
      if (seen.has(k) || row.incidents.length >= 32) return;
      seen.add(k);
      row.incidents.push({
        code,
        message,
        round: e.round,
        phase: e.phase,
        ruleId: e.id,
        position: e.position
      });
    };
    if (spec.stockId) Object.assign(row, { overflow: 0, shortfall: 0, consumed: 0 });
    if (ctx.sc.model.walletId) row.loot = 0;
    function reading(amount) {
      if (!Number.isFinite(amount)) return;
      row.peak = Math.max(amount, row.peak ?? amount);
      row.minimum = Math.min(amount, row.minimum ?? amount);
    }
    return (a, totals) => {
      if (!a.completed) return;
      if (!row.random && (a.inputs.some((i) => i.stream) || a.run.state.rngState?.length)) row.random = true;
      const { stockId } = spec,
        { run } = a;
      if (ledger) row.statement = ledger.add(run);
      if (stockId) {
        const initial = run.initial.get(stockId);
        reading(initial);
        row.balance = run.balances.get(stockId);
      }
      let loot = 0;
      for (const e of run.events) {
        if (e.valuationError) row.valuationError = e.valuationError;
        if (['failed', 'depleted', 'paused'].includes(e.status)) note(e, e.status, e.reason || e.name);
        if (e.kind === 'exit' && e.status === 'lost') note(e, 'exit', e.reason);
        for (const c of e.changes)
          if (c.after < 0) note(e, 'negative', ctx.sc.m.ecStocks.get(c.stockId).name + ' 降至 ' + c.after);
        if (
          spec.swingLimit != null &&
          Number.isFinite(e.wallet) &&
          Math.abs(e.wallet - (run.events[e.index - 1]?.wallet ?? e.wallet)) >= spec.swingLimit
        )
          note(e, 'swing', e.name + ' · 钱包单笔变化达到 ' + spec.swingLimit);
        if (e.assets != null) loot = Math.max(loot, e.assets - (run.events[0].assets ?? 0));
        if (!stockId) continue;
        for (const c of e.changes)
          if (c.stockId === stockId) {
            reading(c.after);
            if (spec.lowStock != null && c.after <= spec.lowStock)
              note(
                e,
                'low',
                ctx.sc.m.ecStocks.get(stockId).name + ' 降至 ' + c.after + '，阈值 ' + spec.lowStock
              );
            if (e.kind !== 'transfer') row.consumed = E.clean(row.consumed + c.out);
          }
        for (const c of e.adjustments || [])
          if (c.stockId === stockId) {
            if (['debt', 'short'].includes(c.kind)) row.shortfall = E.clean(row.shortfall + c.amount);
            else row.overflow = E.clean(row.overflow + c.amount);
          }
        for (const lack of e.shortfalls || [])
          if (lack.stockId === stockId) row.shortfall = E.clean(row.shortfall + lack.amount);
      }
      if (row.loot != null) row.loot = E.clean(row.loot + loot);
      row.assets = a.assets;
      if (a.net < 0) losing++;
      consecutive = a.outcome === 'failure' ? consecutive + 1 : 0;
      row.longestFailure = Math.max(consecutive, row.longestFailure);
      row.series.push([
        a.wallet,
        totals.profit,
        row.balance,
        totals.seconds,
        a.outcome === 'success' ? 1 : a.outcome === 'failure' ? 0 : null,
        totals.income,
        totals.expense,
        a.assets,
        row.consumed,
        row.loot,
        a.net
      ]);
      row.lossRate = losing / row.series.length;
      const settled = totals.successes + totals.failures;
      if (settled) row.exitRate = totals.successes / settled;
    };
  }
  function* experimentSeries(s, spec, start = 0) {
    check(
      Number.isSafeInteger(spec.runs) && spec.runs >= 1 && spec.runs <= 100000,
      '独立实验次数应在 1 到 100000 之间'
    );
    const ctx = E.prepareExperiment(s, spec.scenarioId, experimentOptions(spec));
    for (let i = start; i < spec.runs; i++) {
      const sample = (spec.firstSample ?? 1) + i;
      const row = { sample },
        onRound = measureSample(ctx, spec, row);
      const runner = E.newExperiment(ctx, { sample, compact: true, onRound });
      while (runner.next()) yield;
      const r = runner.result;
      Object.assign(
        row,
        {
          lastPosition: r.last?.position,
          rounds: row.series.length,
          valid: !E.pendingStop(r.stop.kind),
          stop: r.stop.kind,
          reason: r.stop.reason
        },
        r.stats
      );
      if (row.valuationError) row.valid = false;
      row.risk = +(row.stop === 'deadlock');
      row.interrupted = +['strategy', 'recoverable', 'shortage', 'deadlock'].includes(row.stop);
      row.negative = +(row.profit < 0);
      row.goal = +(row.stop === 'target');
      if (row.goal) {
        row.goalRounds = row.rounds;
        row.goalSeconds = row.seconds;
        row.goalCost = row.expense;
      }
      if (row.rounds) {
        row.growth = row.profit / row.rounds;
        if (row.valid && spec.inflationLimit != null && row.growth > spec.inflationLimit)
          row.incidents.push({
            code: 'inflation',
            message: '平均每局净收益 ' + E.clean(row.growth) + '，高于 ' + spec.inflationLimit,
            round: row.rounds,
            position: row.lastPosition
          });
        if (row.consumed != null) row.burn = row.consumed / row.rounds;
      }
      if (row.exitRate != null) row.exitSuccess = +(r.rounds.at(-1)?.outcome === 'success');
      if (row.expense > 0) row.roi = row.profit / row.expense;
      yield row;
    }
  }
  function batchPreview(s, spec) {
    const ctx = E.prepareExperiment(s, spec.scenarioId, experimentOptions(spec));
    const warnings = ctx.blocked ? [ctx.blocked] : [];
    for (const a of ctx.steps)
      if (a.command === 'judge') {
        const manual = spec.manual ?? a.manual ?? ctx.scenario.manual;
        if ((manual === 'random' && a.chance !== undefined) || (manual === 'default' && a.defaultAnswer))
          continue;
        warnings.push(a.name + ' · 未指定可批量执行的回答，将标为未验证');
      }
    const maxRounds = (spec.rounds ?? ctx.scenario.rounds ?? 1) * spec.runs;
    const rounds = spec.rounds ?? ctx.scenario.rounds ?? 1;
    const detailed = {
      full: spec.runs,
      anomaly: spec.runs,
      typical: Math.min(3, spec.runs),
      summary: 0,
      specified: spec.store === 'specified' ? E.sampleIds(spec.keepers).size : 0
    }[spec.store || 'typical'];
    const steps = Math.max(1, ctx.sc.rules.length + ctx.steps.length);
    const bytes =
      new Blob([JSON.stringify(s)]).size +
      spec.runs * 840 +
      maxRounds * 88 +
      rounds * detailed * steps * 1800;
    const millis = Math.ceil(maxRounds * (0.036 + steps * 0.025) + rounds * detailed * steps * 0.05);
    return { maxRounds, warnings, runs: spec.runs, bytes, millis, detailed };
  }
  function experiments(s, spec) {
    const rows = [];
    for (const row of experimentSeries(s, spec)) if (row) rows.push(row);
    return { rows, summary: E.experimentSummary(rows) };
  }
  Object.assign(E, { experimentOptions, experimentSeries, experiments, batchPreview });
})();
