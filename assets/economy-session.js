'use strict';
(() => {
  const E = window.EC,
    { check, clean, truth } = E;
  const statusNames = {
    rounds: '达到计划局数',
    time: '达到游戏时间上限',
    target: '达到停止目标',
    limit: '达到计算上限',
    loop: '可能的循环触发',
    manual: '人工终止',
    strategy: '当前策略无法继续',
    shortage: '暂时短缺',
    recoverable: '仍有恢复途径',
    deadlock: '已确认经济死局',
    pending: '待人工决定',
    unverified: '未验证',
    checkpoint: '已存档',
    split: '待分支'
  };
  const terminal = (kind, reason, extra) => ({ kind, reason: reason || statusNames[kind], ...extra });
  function control(ctx, state, inputs) {
    const { sc, scenario, route, watches } = ctx,
      { options, stats, round } = state;
    const script = [...ctx.steps, ...(options.commands || [])]
      .filter((a) => !a.round || a.round === round)
      .sort(E.byOrder);
    const group = (placement) => script.filter((a) => a.placement === placement);
    const before = group('before'),
      after = group('after'),
      indexed = group('index'),
      timed = group('at');
    const steps = scenario.program === 'steps' ? group('script') : undefined;
    let driver,
      active = 0,
      stop,
      choice;
    const writes = new Map();
    const policy = () => sc.m.ecStrategies.get(state.strategyId);
    function finish(api, kind, reason, extra) {
      if (stop) return;
      stop = terminal(kind, reason, extra);
      api.stop(stop.reason);
    }
    function annotate(api, event) {
      event.at = clean(stats.seconds + event.time);
      event.position = state.offset + event.index;
      if (api.o.rng.size && !options.compact) event.streams = [...api.o.rng].map(([k, v]) => [k, v.get()]);
      if (event.status === 'invalid') {
        const loop = /循环|达到.*上限/.test(event.reason);
        finish(api, loop ? 'loop' : 'unverified', event.reason);
      }
      if (event.kind === 'exit' && choice) {
        event.exitRoll = choice;
        choice = undefined;
      }
      if (event.variable || event.changes.length) {
        for (const field of [event.variable?.id, ...event.changes.map((a) => a.stockId)].filter(Boolean)) {
          const last = writes.get(field);
          if (
            last &&
            last.time === event.time &&
            last.id !== event.id &&
            (event.variable ||
              event.parallel ||
              last.parallel ||
              last.trigger !== 'ordered' ||
              event.trigger !== 'ordered')
          ) {
            (event.sameTime ??= []).push({
              field,
              earlier: last.index,
              name: last.name,
              priority: last.priority
            });
          }
          writes.set(field, event);
        }
      }
      if (watches.length && !options.compact) {
        const totals = {
          unit: stats.unit,
          losses: stats.losses,
          income: clean(stats.income + event.income),
          expense: clean(stats.expense + event.expense),
          profit: clean(stats.profit + (event.profit ?? event.net ?? 0))
        };
        event.readings = E.watches(watches, api, event, totals, state.watchState);
      }
      if (options.cutAt === event.position) finish(api, 'checkpoint');
      if (!api.ended && scenario.stopIf !== undefined && truth(api.env(), scenario.stopIf))
        finish(api, 'target');
      if (!api.ended && event.position >= state.limit) finish(api, 'limit');
    }
    function observe(api, event) {
      annotate(api, event);
      if (!api.ended && indexed.length)
        for (const a of indexed) if (a.eventIndex === event.index) dispatch(api, a);
    }
    function note(step, text, extra = {}) {
      return driver.log(
        {},
        {
          name: step.name,
          reason: text,
          status: 'done',
          kind: 'checkpoint',
          changes: [],
          command: step.command,
          intervention: true,
          ...extra
        }
      );
    }
    function choose(api, a) {
      const manual = options.manual ?? a.manual ?? scenario.manual ?? 'ask',
        key = JSON.stringify([round, api.events.length, a.id || a.name]);
      const saved = options.answers?.[key];
      let answer = saved,
        draw;
      if (answer === undefined && manual === 'default') answer = a.defaultAnswer;
      if (answer === undefined && manual === 'random' && a.chance !== undefined) {
        draw = E.random(api.o, 'judgment:' + (a.name || 'manual'));
        answer = draw < E.ratio(api.env(), a.chance) ? 'yes' : 'no';
      }
      const label = (id) => driver.byId.get(id)?.name || '继续';
      const question = {
        key,
        round,
        index: api.events.length,
        stepId: a.id,
        name: a.name,
        yes: label(a.ruleId),
        no: label(a.alternativeId)
      };
      if (!['yes', 'no'].includes(answer)) {
        const kind = manual === 'split' ? 'split' : manual === 'ask' ? 'pending' : 'unverified';
        finish(api, kind, statusNames[kind] + ' · ' + a.name, { question });
        note(a, stop.reason, { status: 'paused', question });
        return;
      }
      const target = answer === 'yes' ? a.ruleId : a.alternativeId;
      note(a, (answer === 'yes' ? '是' : '否') + ' · ' + label(target), {
        answer,
        question,
        draw,
        manual: saved ? 'answer' : manual
      });
      if (target && !api.ended) return driver.perform(driver.byId.get(target), { meta: { manual: answer } });
    }
    function dispatch(api, a) {
      if (api.ended || !truth(api.env(), a.condition)) return;
      check(++active < 40, '干预步骤发生循环');
      try {
        const command = a.command,
          name = a.name || E.controls[command],
          rule = driver.byId.get(a.ruleId);
        const meta = { stepId: a.id, command, intervention: a.placement !== 'script' || !!a.intervention };
        if (command === 'judge') return choose(api, a);
        if (command === 'stop') {
          finish(api, 'manual', name || '人工终止');
          return note(a, '已结束本次实验');
        }
        if (command === 'strategy') {
          const strategy = sc.m.ecStrategies.get(a.strategyId);
          check(strategy && strategy.targetModelId === sc.model.id, '策略属于其他模型');
          state.strategyId = a.strategyId;
          return note(a, '改用' + strategy.name, { strategyId: a.strategyId });
        }
        if (command === 'wait') {
          const seconds = E.positive(api.env(), a.amount, '秒');
          const since = api.time;
          driver.advance(clean(api.time + seconds));
          if (!api.ended) return note(a, '等待 ' + seconds + ' 秒', { since, seconds });
          return;
        }
        if (command === 'hold' || command === 'resume') {
          const jobs = api.o.jobs,
            queues = new Set(jobs.filter((j) => !a.ruleId || j.ruleId === a.ruleId).map((j) => j.queueName));
          let n = 0;
          for (const job of jobs.filter((j) => queues.has(j.queueName))) {
            if (command === 'hold' && job.heldAt == null) {
              job.heldAt = api.time;
              n++;
            }
            if (command === 'resume' && job.heldAt != null) {
              const shift = clean(api.time - job.heldAt);
              job.start = clean(job.start + shift);
              job.due = clean(job.due + shift);
              delete job.heldAt;
              n++;
            }
          }
          return note(a, n ? E.controls[command] + ' · ' + n + ' 项' : '没有可操作的生产任务', {
            status: n ? 'done' : 'skipped'
          });
        }
        if (command === 'perform' || command === 'force') {
          check(rule && rule.modelId === sc.model.id, '没有找到指定操作');
          const forced = command === 'force';
          return driver.perform(
            forced ? { ...rule, condition: undefined, enabled: true, when: 'always' } : rule,
            { meta, attempt: forced }
          );
        }
        let r = { name, kind: 'checkpoint', trigger: 'manual' };
        if (command === 'signal') r.signal = a.signal;
        else if (command === 'assign')
          Object.assign(r, { kind: 'assign', variableId: a.variableId, amount: a.amount });
        else if (['give', 'take', 'set'].includes(command)) {
          const stock = sc.m.ecStocks.get(a.stockId);
          check(stock?.modelId === sc.model.id, '干预库存属于其他模型');
          const value = api.env().number(a.amount, sc.stockUnit(stock));
          check(command === 'set' || value >= 0, '调整量不能是负数');
          const delta =
            command === 'set'
              ? clean(value - api.balances.get(a.stockId))
              : command === 'give'
                ? value
                : -value;
          if (delta)
            Object.assign(r, {
              kind: delta > 0 ? 'produce' : 'consume',
              [delta > 0 ? 'outputs' : 'inputs']: [E.leg(a.stockId, Math.abs(delta))]
            });
        } else throw Error('该位置不支持' + E.controls[command]);
        return driver.run(r, { meta });
      } finally {
        active--;
      }
    }
    function start(api, hooks, later) {
      driver = hooks;
      api.events[0].inputs = inputs.records;
      api.events[0].source = route.source;
      api.events[0].strategy = policy()?.name;
      api.events[0].knowledge = policy()?.knowledge;
      for (const command of timed)
        later.set(
          { command, order: command.order, trigger: 'delay' },
          E.positive(api.env(), command.moment, '秒')
        );
      if (api.start.issues.length) finish(api, 'unverified', api.start.issues[0].reason);
      if (steps && !steps.length) finish(api, 'unverified', '没有可执行的操作序列');
      observe(api, api.events[0]);
    }
    function prepare(api, r) {
      let skip;
      for (const a of before)
        if (a.cueId === r.id) {
          if (a.command === 'skip') {
            if (truth(api.env(), a.condition)) skip = a.name;
          } else dispatch(api, a);
        }
      if (skip || r.byRoute) return { skip: skip || '该项已由关卡结算' };
      const extra = r.levelInput ? { levelInput: r.levelInput } : {};
      if (api.ended || r.enabled === false || r.draft || !policy() || r.levelInput)
        return { rule: r, meta: extra };
      const selected = E.decide(ctx, api, policy(), r);
      if (!selected) return { rule: r, meta: extra };
      if (selected.stop) {
        finish(api, selected.stop.kind, selected.stop.reason);
        return { skip: selected.stop.reason };
      }
      const { decision } = selected;
      if (decision.delay) driver.advance(clean(api.time + decision.delay));
      const rule = driver.byId.get(selected.actionId);
      return { rule, meta: { ...extra, decision }, skip: selected.omit ? decision.choice : '' };
    }
    function follow(api, e) {
      for (const a of after) if (a.cueId === e.id || a.cueId === e.decision?.cueId) dispatch(api, a);
    }
    function exit(x) {
      if (route.outcome) return route.outcome;
      if (inputs.probability === undefined) return;
      const value = E.random(x.o, 'exit:' + (x.r.streamKey || 'default'));
      choice = { value, probability: inputs.probability };
      return value < inputs.probability ? 'success' : 'failure';
    }
    const waiting = () => stop && E.pendingStop(stop.kind) && stop.kind !== 'manual';
    const finishPayments = (api) => {
      if (stop || (api.ended && /^先前操作|上限/.test(api.ended))) return true;
      if (scenario.timeLimit != null && stats.seconds + api.time >= scenario.timeLimit) return true;
      const stock = sc.m.ecStocks.get(scenario.requiredStockId);
      if (stock?.lifetime !== 'campaign') return false;
      const c = api.env(),
        available =
          api.balances.get(stock.id) - E.limits(sc, c, stock).min - (api.o.reserved.get(stock.id) || 0);
      return available < E.positive(c, scenario.requiredAmount, sc.stockUnit(stock));
    };
    return {
      start,
      prepare,
      observe,
      after: follow,
      dispatch,
      steps,
      exit,
      annotate,
      waiting,
      finishPayments,
      get stop() {
        return stop;
      }
    };
  }
  Object.assign(E, { statusNames, terminal, control });
})();
