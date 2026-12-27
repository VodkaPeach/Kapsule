'use strict';
(() => {
  const E = window.EC,
    { check, clean, terminal } = E;
  const pendingStop = (kind) =>
    ['pending', 'split', 'unverified', 'limit', 'loop', 'manual', 'checkpoint'].includes(kind);
  const subset = (map, ids) => new Map([...(map || [])].filter(([id]) => ids.has(id)));
  function inherit(ctx, state, run) {
    const { sc, scenario } = ctx,
      { state: o } = run;
    const ids = new Set(sc.stocks.filter((a) => a.lifetime === 'campaign').map((a) => a.id));
    const initial = subset(run.balances, ids),
      variables = subset(run.variables, new Set(scenario.carryIds || []));
    const seconds = run.last.time,
      timers = new Map(),
      refresh = new Map();
    const jobs = o.jobs.map((j) => ({
      ...j,
      start: clean(j.start - seconds),
      due: clean(j.due - seconds),
      ...(j.heldAt == null ? {} : { heldAt: clean(j.heldAt - seconds) })
    }));
    for (const [id, n] of o.reserved)
      if (n > 0)
        check(ids.has(id), '跨局生产仍有预留，请把「' + sc.m.ecStocks.get(id).name + '」设为跨局保留');
    for (const r of sc.rules) if (r.carryTimer) timers.set(r.id, null);
    for (const row of o.upcoming || []) {
      if (row.id && timers.has(row.id)) timers.set(row.id, clean(row.due - seconds));
      if (!row.id && row.storeId) refresh.set(row.storeId, clean(row.due - seconds));
    }
    const sales = new Map(o.sales);
    for (const id of sales.keys()) {
      const store = sc.m.ecStores.get(sc.m.ecOffers.get(id).storeId);
      if ((store.refresh === 'round' || store.everyRounds) && state.round % (store.everyRounds || 1) === 0)
        sales.delete(id);
    }
    const carry = {
      timers,
      refresh,
      jobs,
      sales,
      sequence: o.sequence,
      paused: o.paused,
      reserved: o.reserved,
      pity: o.pity,
      deferred: o.deferred,
      pending: o.pending,
      debts: subset(o.debts, ids),
      lots: subset(o.lots, ids),
      locked: subset(o.locked, ids)
    };
    return { carry, initial, variables };
  }
  function shortage(ctx, state) {
    const { scenario: q, sc } = ctx;
    if (!q.requiredStockId) return;
    const stock = sc.m.ecStocks.get(q.requiredStockId),
      key = stock.id;
    const c = E.context(sc, state.initial, state.variables, state.temporary);
    const unit = sc.stockUnit(stock),
      required = E.positive(c, q.requiredAmount, unit);
    const available = clean(
      c.resolve('stock:' + key).value - E.limits(sc, c, stock).min - (state.carry.reserved?.get(key) || 0)
    );
    if (available >= required) return;
    const message = stock.name + '还差 ' + clean(required - available) + ' ' + unit;
    const recovery = (q.recoveryIds || [])
      .map((id) => sc.m.ecRules.get(id))
      .filter((r) => r.enabled !== false && !r.draft && E.truth(c, r.condition));
    const jobs = state.carry.jobs || [];
    const proof = ctx.sc.rules.filter(
      (r) =>
        r.enabled !== false &&
        !r.draft &&
        (r.outputs?.some((a) => a.stockId === key) ||
          ['craft', 'reward', 'shop', 'claim', 'result', 'call', 'cancel'].includes(r.kind))
    );
    const extras =
      ctx.steps.some((a) => a.stockId === key) || state.options.commands?.some((a) => a.stockId === key);
    const info = {
      shortfall: { stockId: key, needed: required, available },
      recovery: recovery.map((r) => r.id)
    };
    if (recovery.length || jobs.some((j) => j.outputs.some((a) => a.stockId === key)))
      return terminal(
        'recoverable',
        message + '，可检查' + (recovery.map((r) => r.name).join('、') || '即将完成的生产'),
        info
      );
    if (
      q.closedSources &&
      !proof.length &&
      !extras &&
      !jobs.length &&
      !state.carry.pending?.size &&
      !state.carry.deferred?.size &&
      stock.lifetime === 'campaign' &&
      !ctx.inputs.some((i) => i.stockId === key && !i.once)
    )
      return terminal('deadlock', message + '，已限定全部来源且没有补充途径', info);
    return terminal('shortage', message + '，尚未排除其他补充途径', info);
  }
  function newExperiment(ctx, options = {}) {
    options = { ...ctx.options, ...options };
    const { sc, scenario: q } = ctx;
    const count = options.rounds ?? q.rounds ?? 1,
      number = options.sample ?? 1;
    check(Number.isInteger(count) && count >= 1 && count <= 100000, '连续局数不在可用范围');
    check(Number.isSafeInteger(number) && number > 0, '实验序号从 1 开始');
    const strategyId = options.strategyId ?? q.strategyId;
    check(
      !strategyId || sc.m.ecStrategies.get(strategyId)?.targetModelId === sc.model.id,
      '策略与推演方案的模型不一致'
    );
    const seed = String(options.seed ?? q.seed ?? sc.model.seed ?? '1');
    const unit = sc.model.walletId ? sc.stockUnit(sc.m.ecStocks.get(sc.model.walletId)) : '';
    const result = {
      scenarioId: q.id,
      modelId: sc.model.id,
      strategyId,
      planId: sc.plan?.id,
      seed,
      sample: number,
      planned: count,
      rounds: [],
      events: [],
      stats: { income: 0, expense: 0, profit: 0, losses: 0, seconds: 0, successes: 0, failures: 0, unit },
      stop: null
    };
    if (ctx.blocked) result.stop = terminal('unverified', ctx.blocked);
    if (q.program === 'steps' && !ctx.steps.some((a) => a.placement === 'script'))
      result.stop = terminal('unverified', '尚未配置执行序列');
    const state = {
      options,
      strategyId,
      stats: result.stats,
      first: new Map(),
      watchState: new Map(),
      limit: Math.min(options.limit ?? 100000, q.maxSteps ?? 100000),
      offset: 0,
      previous: 0,
      round: 0,
      carry: {},
      initial: new Map(),
      variables: new Map()
    };
    function next() {
      if (result.stop) return false;
      const stats = result.stats;
      const round = ++state.round;
      state.seed = JSON.stringify([seed, number, round]);
      state.losses = stats.losses;
      state.temporary = new Map(options.temporary);
      try {
        const inputs = E.sampledInputs(ctx, state);
        const missing = shortage(ctx, state);
        if (missing) {
          result.stop = missing;
          if (!result.last && missing.shortfall && sc.model.walletId)
            stats.wallet =
              state.initial.get(sc.model.walletId) ??
              E.context(sc, state.initial, state.variables, state.temporary).resolve(
                'stock:' + sc.model.walletId
              ).value;
          return false;
        }
        const control = E.control(ctx, state, inputs);
        const sessionOptions = {
          round,
          seed: state.seed,
          operations: true,
          carry: state.carry,
          initial: state.initial,
          variables: state.variables,
          temporary: state.temporary,
          session: control,
          steps: control.steps,
          rules: ctx.route.rules,
          final: round === count,
          until: options.until,
          outcome: options.outcome,
          timeLimit: q.timeLimit == null ? undefined : Math.max(0, clean(q.timeLimit - stats.seconds))
        };
        const run = E.simulate(sc, sessionOptions);
        result.stop = control.stop;
        if (!result.stop && run.reason) {
          const why = run.reason;
          if (/上限|循环/.test(why))
            result.stop = terminal(why === '达到游戏时间上限' ? 'time' : 'loop', why);
          else if (/^先前操作/.test(why)) result.stop = terminal('strategy', run.last.reason || why);
          else if (!/^已到达指定/.test(why)) result.stop = terminal('unverified', why);
        }
        const { last } = run;
        if (last.at === undefined) {
          last.at = clean(stats.seconds + last.time);
          last.position = state.offset + last.index;
          if (last.status === 'invalid')
            result.stop = terminal(/上限|循环/.test(last.reason) ? 'loop' : 'unverified', last.reason);
        }
        const total = last.profit ?? last.net ?? 0;
        const item = {
          round,
          seed: state.seed,
          from: state.offset,
          to: last.position,
          offset: stats.seconds,
          net: total,
          completed: !result.stop || !pendingStop(result.stop.kind),
          outcome: run.outcome,
          seconds: last.time,
          wallet: last.wallet,
          income: last.income,
          expense: last.expense,
          assets: last.assets
        };
        const raw = { ...item, run, inputs: inputs.records, temporary: state.temporary };
        stats.seconds = last.at;
        stats.income = clean(stats.income + last.income);
        stats.expense = clean(stats.expense + last.expense);
        stats.profit = clean(stats.profit + total);
        stats.wallet = last.wallet;
        if (item.completed) {
          stats.losses = total < 0 ? stats.losses + 1 : 0;
          if (run.outcome === 'success') stats.successes++;
          if (run.outcome === 'failure') stats.failures++;
        }
        if (last.readings)
          for (const w of ctx.watches.filter((a) => a.metric === 'losses')) {
            const r = last.readings.find((a) => a.id === w.id);
            if (!r) continue;
            r.value = stats.losses;
            if (r.threshold != null && !w.condition) {
              const hit = E.compareMetric(r.value, w.compare ?? 'ge', r.threshold);
              if (hit && !r.hit) {
                (last.alerts ??= []).push(w.name);
                if (w.pause) last.breakpoint = true;
              }
              state.watchState.set(w.id, hit);
              r.hit = hit;
            }
          }
        state.previous = total;
        state.offset = last.position + 1;
        if (!options.compact) for (const e of run.events) result.events.push(e);
        result.last = last;
        options.onRound?.(raw, stats, ctx);
        result.rounds.push(options.compact ? item : raw);
        if (!result.stop && round >= count) result.stop = terminal('rounds');
        if (!result.stop && q.timeLimit !== undefined && stats.seconds >= q.timeLimit)
          result.stop = terminal('time');
        if (!result.stop) Object.assign(state, inherit(ctx, state, run));
        if (!result.stop && round === options.stopAfter) result.stop = terminal('manual');
      } catch (e) {
        result.stop = terminal('unverified', e.message);
      }
      return !result.stop;
    }
    return { result, next };
  }
  function runExperiment(ctx, options) {
    const runner = newExperiment(ctx, options);
    while (runner.next()) {}
    return runner.result;
  }
  function campaign(s, id, options = {}) {
    return runExperiment(prepare(s, id, options), options);
  }
  const prepare = E.prepareExperiment;
  function campaignFrame(ctx, result, position) {
    const e = result.events[position];
    check(e, '没有找到这个位置');
    const row = result.rounds[e.round - 1],
      frame = row.run.frame(e.index);
    const c = E.context(ctx.sc, frame.balances, frame.variables, row.temporary);
    return {
      ...frame,
      event: e,
      round: row,
      context: c,
      jobs: e.jobs || [],
      reserved: new Map(e.reserved),
      streams: new Map(e.streams)
    };
  }
  function forkCommands(result, options, position, command) {
    const e = result.events[position];
    check(e, '请先选择分支起点');
    const commands = (options.commands || []).filter(
      (a) => a.round < e.round || (a.round === e.round && a.eventIndex <= e.index)
    );
    const answers = {};
    for (const record of result.events.slice(0, position + 1)) {
      const key = record.question?.key;
      if (key && options.answers?.[key]) answers[key] = options.answers[key];
    }
    if (command)
      commands.push({
        ...command,
        placement: 'index',
        eventIndex: e.index,
        round: e.round,
        intervention: true
      });
    return { ...options, commands, answers, cutAt: undefined, stopAfter: undefined };
  }
  Object.assign(E, { newExperiment, runExperiment, campaign, campaignFrame, forkCommands, pendingStop });
})();
