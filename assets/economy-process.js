'use strict';
(() => {
  const E = window.EC,
    { check, clean, truth, positive } = E;
  const order = (a, b) => (b.priority || 0) - (a.priority || 0) || (a.order || 0) - (b.order || 0);
  const accepted = (e) =>
    e && !['skipped', 'invalid', 'failed', 'depleted', 'lost', 'paused'].includes(e.status);
  const scheduled = new Set(['period', 'delay']);
  const reactive = new Set(['condition', 'quantity', 'event', 'phase']);
  // All actors share one clock. Close the preceding interval before processing anything due at its end.
  function process(api) {
    const { sc, o, options, push, execute, env, balances, start, events } = api;
    const session = options.session;
    const rules = options.rules || sc.rules,
      byId = options.rules ? new Map(rules.map((r) => [r.id, r])) : sc.m.ecRules;
    const cap = Math.min(100000, sc.model.stepLimit ?? 100000, options.maxSteps ?? 20000);
    const later = new Map(),
      history = new Map(),
      queue = [],
      waiting = new Set(),
      counts = new Map();
    const continuous = rules.filter((r) => r.trigger === 'continuous' && r.enabled !== false).sort(order);
    const watchers = rules.filter((r) => reactive.has(r.trigger) && r.enabled !== false).sort(order);
    const fresh = sc.stocks.filter(
      (s) => s.resetIf !== undefined || s.lifetime === 'operation' || s.lifetime === 'phase'
    );
    const program = rules.filter((r) => !r.trigger || r.trigger === 'ordered');
    const steps = options.steps?.map((a) => (typeof a === 'string' ? { id: a } : a));
    const index = new Map(program.map((r, i) => [r.id, i]));
    const next = options.next;
    let current,
      checking = false,
      done = false,
      actions = 0;
    const time = (v, nonzero = false) => positive(env(), v ?? 0, '秒', !nonzero);
    function guard() {
      if (++actions > cap) throw Error('达到 ' + cap + ' 步计算上限，请检查循环或重复触发');
    }
    function log(r, e, extra = {}) {
      guard();
      const event = push({ ...e, trigger: r.trigger || 'ordered', priority: r.priority || 0, ...extra });
      if (options.halt?.(api, event)) done = true;
      if (!done) session?.observe(api, event);
      return event;
    }
    function allowed(r) {
      if (!r || r.enabled === false || r.draft) return false;
      const n = counts.get(r.id) || 0;
      if (n >= (r.runs ?? Infinity) || (r.rearm === 'first' && n)) return false;
      const at = history.get(r.id)?.time;
      return !(at !== undefined && r.cooldown !== undefined && clean(api.time - at) < time(r.cooldown));
    }
    function react(r, e) {
      if (!watchers.length || done || api.ended) return;
      for (const rule of watchers) {
        if (!allowed(rule)) continue;
        const prior = history.get(rule.id) || {};
        const hit =
          rule.trigger === 'event'
            ? e.signals?.includes(rule.listen)
            : rule.trigger === 'phase'
              ? r.kind === 'checkpoint' && r.stageName === rule.listen
              : truth(env(), rule.condition, false);
        if (rule.trigger === 'condition' || rule.trigger === 'quantity') {
          history.set(rule.id, { ...prior, on: hit });
          if ((rule.rearm || 'again') === 'again' && prior.on) continue;
          if (rule.rearm === 'each' && rule.id === r.id) continue;
        }
        if (hit && !queue.some((a) => a.id === rule.id)) queue.push(rule);
      }
      if (checking) return;
      checking = true;
      try {
        while (queue.length && !done && !api.ended) {
          const rule = queue.sort(order).shift();
          if (allowed(rule)) run(rule, { from: e.id });
        }
      } finally {
        checking = false;
      }
    }
    function reset(r) {
      if (!fresh.length || api.ended || done) return;
      const c = env(),
        ids = [];
      for (const s of fresh) {
        if (
          s.lifetime === 'operation' ||
          (s.lifetime === 'phase' && r.stageName) ||
          truth(c, s.resetIf, false)
        ) {
          if (start.balances.get(s.id) !== balances.get(s.id)) ids.push(s.id);
        }
      }
      if (!ids.length) return;
      const a = {
        id: r.id,
        name: '重置 ' + ids.map((id) => sc.m.ecStocks.get(id).name).join('、'),
        kind: 'checkpoint'
      };
      log(a, execute(a, { reset: ids, internal: true }));
    }
    function run(r, extra = {}) {
      current = r;
      if (api.ended || done) return;
      const synthetic = extra.internal;
      if (!synthetic && !extra.attempt && r.enabled !== false && !r.draft && !allowed(r))
        return log(r, {
          id: r.id,
          name: r.name,
          kind: r.kind,
          status: 'skipped',
          changes: [],
          reason: '冷却中或已达到次数上限'
        });
      if (
        !synthetic &&
        !extra.attempt &&
        api.forced &&
        api.outcome === 'running' &&
        !['exit', 'result'].includes(r.kind)
      )
        return log(r, {
          id: r.id,
          name: r.name,
          kind: r.kind,
          status: 'skipped',
          changes: [],
          reason: '未满足继续探索的条件'
        });
      const prior = api.outcome;
      const event = log(r, execute(r, extra), { ...(extra.from ? { causedBy: extra.from } : {}) });
      if (!synthetic && event.status !== 'skipped') {
        counts.set(r.id, (counts.get(r.id) || 0) + 1);
        history.set(r.id, { ...history.get(r.id), time: api.time });
      }
      if (!synthetic && event.status === 'failed' && r.failureFee !== undefined && !done) {
        const fee = {
          id: r.id,
          name: r.name + ' · 失败手续费',
          kind: 'consume',
          inputs: [{ stockId: r.feeStockId, amount: r.failureFee }],
          shortage: 'reject'
        };
        log(fee, execute(fee, { internal: true }));
      }
      if (accepted(event) || event.status === 'depleted' || event.status === 'lost') {
        if (prior !== 'success' && api.outcome === 'success') {
          for (const store of sc.d.ecStores.filter(
            (a) =>
              a.refresh === 'success' && rules.some((q) => sc.m.ecOffers.get(q.offerId)?.storeId === a.id)
          ))
            refresh(store);
        }
        react(r, event);
        reset(r);
        if (o.paused.size && event.changes.some((q) => q.income) && !done && !api.ended) {
          for (const key of [...o.paused]) {
            const job = byId.get(key);
            if (job) run(job, { internal: true, from: r.id, meta: { resume: true } });
          }
        }
      }
      if (!done && !api.ended && !synthetic) session?.after(api, event);
      if (r.finish && (accepted(event) || event.settled) && !synthetic) {
        api.stop('已到达指定的结束步骤 · ' + r.name);
        done = true;
      }
      return event;
    }
    function refresh(store) {
      const r = { kind: 'restock', name: store.name + ' · 补货', storeId: store.id, trigger: 'period' };
      log(r, execute(r, { internal: true }));
    }
    function interval(to) {
      const seconds = clean(to - api.time);
      if (!seconds) return;
      const since = api.time;
      api.time = to;
      for (const r of continuous) {
        if (!allowed(r) || done || api.ended) continue;
        current = r;
        const c = env();
        const legs = (rows) =>
          rows?.map((a) =>
            E.leg(a.stockId, c.number(a.amount, sc.stockUnit(sc.m.ecStocks.get(a.stockId)) + '/秒') * seconds)
          );
        check(
          ['produce', 'consume', 'transfer', 'convert', 'trade'].includes(r.kind),
          '持续变化需要收支规则'
        );
        run({ ...r, inputs: legs(r.inputs), outputs: legs(r.outputs) }, { meta: { since, seconds } });
      }
    }
    function advance(target, priority = -Infinity) {
      check(Number.isFinite(target), '时间超出范围');
      const limited = options.timeLimit != null && target > options.timeLimit;
      if (limited) target = options.timeLimit;
      while (!done && !api.ended) {
        const ready = o.jobs.filter((job) => !waiting.has(job) && job.heldAt == null);
        let at = Infinity;
        for (const n of later.values()) at = Math.min(at, n);
        for (const j of ready) at = Math.min(at, j.due);
        if (at > target) {
          interval(target);
          break;
        }
        interval(Math.max(api.time, at));
        const due = [];
        for (const [r, n] of later) if (n <= api.time) due.push({ rule: r });
        for (const job of ready) if (job.due <= api.time) due.push({ rule: byId.get(job.ruleId), job });
        // A higher priority player command may run before events at its exact instant.
        if (at === target && !limited && priority !== -Infinity) {
          for (let i = due.length - 1; i >= 0; i--)
            if ((due[i].rule.priority || 0) < priority) due.splice(i, 1);
          if (!due.length) break;
        }
        for (const { rule: r, job } of due.sort((a, b) => order(a.rule, b.rule))) {
          if (done || api.ended) break;
          current = r;
          if (job) {
            if (!o.jobs.includes(job) || job.heldAt != null) continue;
            const receipt = run(
              { id: r.id, kind: 'collect', name: r.name + ' · 完成', trigger: 'delay', priority: r.priority },
              { job, internal: true }
            );
            if (!accepted(receipt)) waiting.add(job);
          } else {
            if (!later.delete(r)) continue;
            if (r.command) session.dispatch(api, r.command);
            else if (r.kind === 'restock' && !r.id) refresh(sc.m.ecStores.get(r.storeId));
            else if (allowed(r)) run(r);
            if (r.trigger === 'period' && allowed(r)) {
              const next = clean(at + time(r.period, true));
              check(next > at, '周期过短，时间无法推进');
              later.set(r, next);
            }
          }
        }
      }
      if (limited && !done && !api.ended) {
        api.stop('达到游戏时间上限');
        log({}, { name: '截止时间', status: 'done', changes: [], reason: api.ended });
      }
    }
    function perform(r, extra = {}) {
      current = r;
      if (!r) throw Error('指定步骤没有对应规则');
      if (r.stopIf !== undefined && truth(env(), r.stopIf)) {
        api.stop('满足停止条件 · ' + r.name);
        done = true;
        return;
      }
      let event;
      for (let i = 0; i < (r.cycles ?? (r.until !== undefined ? cap + 1 : 1)) && !done && !api.ended; i++) {
        const elapsed =
          allowed(r) &&
          (!r.when || r.when === 'always' || r.when === api.outcome) &&
          truth(env(), r.condition)
            ? time(r.duration)
            : 0;
        if (elapsed) advance(clean(api.time + elapsed), r.priority || 0);
        if (done || api.ended) return;
        event = run(r, extra);
        if (event?.job && accepted(event) && !r.queue) advance(event.job.due);
        if (event?.elapsed && accepted(event)) advance(clean(api.time + event.elapsed));
        if (!accepted(event) || truth(env(), r.until, false)) break;
      }
      return event;
    }
    function together(rows) {
      const selected = rows.map((r) => ({ original: r, ...(session?.prepare(api, r) || { rule: r }) }));
      if (api.ended || done) return;
      const start = api.time;
      const actions = selected.map(({ original, rule = original, skip, meta }) => ({
        rule,
        skip,
        meta,
        parallel: original.parallel,
        at: clean(start + (!skip && allowed(rule) && truth(env(), rule.condition) ? time(rule.duration) : 0))
      }));
      let end = start,
        event;
      for (const { rule, at, skip, meta, parallel } of actions.sort(
        (a, b) => a.at - b.at || order(a.rule, b.rule)
      )) {
        advance(at, rule.priority || 0);
        if (done || api.ended) return;
        event = skip
          ? log(rule, { id: rule.id, name: rule.name, status: 'skipped', changes: [], reason: skip, ...meta })
          : run(rule, { meta: { ...meta, parallel, since: start } });
        if (accepted(event))
          end = Math.max(end, event.job && !rule.queue ? event.job.due : at + (event.elapsed || 0));
      }
      if (end > api.time) advance(end);
      return event;
    }
    const driver = { perform, advance, run, log, together, byId };
    const arranged = (r) => {
      const decision = session?.prepare(api, r) || { rule: r };
      if (api.ended || done) return;
      if (decision.skip)
        return log(r, {
          id: r.id,
          name: r.name,
          status: 'skipped',
          changes: [],
          reason: decision.skip,
          ...decision.meta
        });
      return perform(decision.rule, { meta: decision.meta });
    };
    try {
      if (o.invalid) {
        api.stop('初始库存未验证 · ' + o.invalid);
        return;
      }
      for (const rule of rules.filter((r) => scheduled.has(r.trigger) && r.enabled !== false && !r.draft)) {
        current = rule;
        if (rule.carryTimer && options.carry?.timers?.has(rule.id)) {
          const due = options.carry.timers.get(rule.id);
          if (due != null) later.set(rule, due);
          continue;
        }
        later.set(
          rule,
          time(
            rule.moment ?? (rule.trigger === 'period' ? rule.period : 0),
            rule.trigger === 'period' && rule.moment === undefined
          )
        );
      }
      for (const a of sc.d.ecStores.filter(
        (a) => a.refresh === 'period' && rules.some((r) => sc.m.ecOffers.get(r.offerId)?.storeId === a.id)
      )) {
        later.set(
          { kind: 'restock', storeId: a.id, trigger: 'period', period: a.interval },
          options.carry?.refresh?.get(a.id) ?? time(a.interval, true)
        );
      }
      session?.start(api, driver, later);
      react({}, events[0]);
      advance(0, program.length ? program[0].priority || 0 : -Infinity);
      let pc = 0;
      while (!done && !api.ended) {
        guard();
        let r, step, event;
        if (next || steps) {
          step = next ? next(api) : steps[pc++];
          if (!step) break;
          if (step.command) {
            session.dispatch(api, step);
            advance(api.time);
            continue;
          }
          if (step.at !== undefined) advance(Math.max(api.time, step.at));
          if (step.wait !== undefined) {
            advance(clean(api.time + step.wait));
            continue;
          }
          r = step.rule || byId.get(step.id);
          event = perform(r, step.extra || {});
        } else {
          if (pc >= program.length) break;
          r = program[pc++];
          if (r.parallel) {
            const rows = [r];
            while (program[pc]?.parallel === r.parallel) rows.push(program[pc++]);
            event = together(rows);
            r = rows.at(-1);
          } else event = arranged(r);
          const jump = accepted(event) ? r.passId : r.failId;
          if (jump && !done && !api.ended) {
            check(index.has(jump), '分支只能跳到按顺序执行的规则');
            pc = index.get(jump);
            if (event) event.branch = jump;
          }
        }
        if (!done && !api.ended) advance(api.time, steps || next ? -Infinity : program[pc]?.priority || 0);
      }
      if (!done && !api.ended) advance(api.time);
      if (options.until !== undefined && !api.ended && !done) advance(Math.max(api.time, options.until));
      if (sc.model.endingId && !o.settled && !api.ended && !done) {
        const ending = sc.m.ecEndings.get(sc.model.endingId);
        run({ id: ending.id, name: ending.name, kind: 'result', endingId: ending.id });
      }
      if (o.pending.size && !options.suspend && (!done || o.settled) && !session?.waiting()) {
        const a = { name: '结算取整', kind: 'checkpoint' };
        log(
          a,
          execute(a, {
            internal: true,
            flush: options.final === false && !session?.finishPayments(api) ? 'round' : 'final'
          })
        );
      }
    } catch (err) {
      api.stop(err.message);
      push({
        id: current?.id,
        name: current?.name || sc.model.name,
        kind: current?.kind,
        status: 'invalid',
        reason: err.message,
        changes: []
      });
    }
    o.counts = counts;
    o.upcoming = [...later]
      .filter(([r]) => !r.command)
      .map(([r, due]) => ({ id: r.id, storeId: r.storeId, due }));
    o.rngState = [...o.rng].map(([key, g]) => [key, g.get()]);
    delete o.rng;
  }
  E.process = process;
})();
