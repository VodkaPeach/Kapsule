'use strict';
(() => {
  const E = window.EC,
    { check, clean, limits, checkCount } = E;
  function plus(a, b) {
    const value = clean(a + b);
    check(Number.isFinite(value), '累计数值超出范围');
    return value;
  }
  function initial(sc, temporary, seeds = new Map(), variables = new Map()) {
    const c = E.context(sc, seeds, variables, temporary);
    const balances = new Map(),
      issues = [];
    for (const s of sc.stocks) {
      try {
        const n = checkCount(sc, s, c.resolve('stock:' + s.id).value);
        if (seeds.has(s.id)) {
          const { min, max } = limits(sc, c, s);
          check(n >= min && n <= max, '带入的数量超出限制');
        }
        balances.set(s.id, n);
      } catch (err) {
        balances.set(s.id, undefined);
        issues.push({ kind: 'ecStocks', id: s.id, reason: s.name + ' · ' + err.message });
      }
    }
    return { balances, issues };
  }
  // Compute both sides first. A rejected operation never writes an intermediate balance.
  function transaction(sc, rule, c, balances, held, details = false) {
    const costs = new Map(),
      gains = new Map(),
      errors = [],
      adjustments = [],
      shortfalls = [],
      requested = [];
    const byId = sc.m.ecStocks;
    const add = (map, id, n) => map.set(id, checkCount(sc, byId.get(id), plus(map.get(id) || 0, n)));
    for (const [side, rows, totals] of [
      ['支出', rule.inputs || [], costs],
      ['收入', rule.outputs || [], gains]
    ]) {
      for (const leg of rows) {
        const s = byId.get(leg.stockId),
          unit = sc.stockUnit(s);
        const raw = c.number(leg.amount, unit);
        check(raw >= 0, s.name + ' 数量不能为负');
        const n = totals === gains ? E.roundTo(raw, rule.rounding || 'none', rule.digits || 0) : raw;
        checkCount(sc, s, n);
        requested.push({ side, stockId: s.id, unit, expression: leg.amount, raw, amount: n });
        add(totals, s.id, n);
      }
    }
    const from = rule.inputs?.[0]?.stockId,
      to = rule.outputs?.[0]?.stockId;
    if (rule.kind === 'transfer') check(costs.get(from) === gains.get(to), '转移两端数量不一致');
    const bound = new Map();
    function limit(id) {
      const s = byId.get(id);
      check(Number.isFinite(balances.get(id)), s.name + ' 初值未验证');
      if (!bound.has(id)) bound.set(id, limits(sc, c, s));
      return bound.get(id);
    }
    function excess(id) {
      const { max } = limit(id);
      const after = plus(balances.get(id), clean((gains.get(id) || 0) - (costs.get(id) || 0)));
      return Math.max(0, clean(after - max));
    }
    if (['partial', 'leave'].includes(rule.overflow)) {
      const n = excess(to);
      if (n) {
        const allowed = Math.max(0, clean(gains.get(to) - n));
        gains.set(to, allowed);
        if (from) costs.set(from, allowed);
        adjustments.push({ stockId: to, kind: rule.overflow, amount: n });
      }
    }
    let drained = false,
      paused = false;
    for (const [id, n] of costs) {
      const s = byId.get(id),
        { min } = limit(id),
        missing = clean(n - (balances.get(id) - min - (held?.get(id) || 0)));
      if (missing <= 0) continue;
      const policy = rule.shortage || s.deficit || sc.m.ecResources.get(s.resourceId).deficit;
      if (policy === 'debt' || (policy === 'drain' && rule.kind === 'consume' && costs.size === 1)) {
        costs.set(id, Math.max(0, clean(n - missing)));
        drained ||= policy !== 'debt';
        adjustments.push({ stockId: id, kind: policy === 'debt' ? 'debt' : 'short', amount: missing });
      } else {
        shortfalls.push({ stockId: id, amount: missing });
        paused ||= policy === 'pause';
        errors.push(
          (policy === 'pause' ? '暂停 · ' : '') +
            s.name +
            ' 还差 ' +
            missing +
            ' ' +
            sc.stockUnit(s) +
            (held?.get(id) ? '（已预留 ' + held.get(id) + '）' : '')
        );
      }
    }
    for (const id of gains.keys()) {
      const s = byId.get(id),
        n = excess(id);
      if (!n) continue;
      if (id !== rule.overflowId && ['loss', 'redirect'].includes(rule.overflow) && n <= gains.get(id)) {
        gains.set(id, clean(gains.get(id) - n));
        if (rule.overflow === 'redirect') add(gains, rule.overflowId, n);
        adjustments.push({ stockId: id, kind: rule.overflow, amount: n, target: rule.overflowId });
      } else errors.push(s.name + ' 超出容量 ' + n + ' ' + sc.stockUnit(s));
    }
    const changes = [];
    if (details || !errors.length)
      for (const id of new Set([...costs.keys(), ...gains.keys()])) {
        const before = balances.get(id),
          out = costs.get(id) || 0,
          income = gains.get(id) || 0;
        const after = checkCount(sc, byId.get(id), plus(before, clean(income - out)));
        const { min, max } = limit(id);
        if (!errors.length) check(after >= min && after <= max, '库存结果超出限制');
        if (income || out) changes.push({ stockId: id, before, after, out, income });
      }
    return {
      status: errors.length ? 'failed' : drained ? 'depleted' : 'done',
      reason: errors.join('，'),
      requested,
      changes: errors.length ? [] : changes,
      ...(details && errors.length ? { proposed: changes, paused } : {}),
      ...(shortfalls.length ? { shortfalls } : {}),
      adjustments: errors.length ? [] : adjustments
    };
  }
  // Index only bounds that can change in this run. Static limits need no second pass.
  function limitReaders(sc) {
    const readers = new Map();
    for (const s of sc.stocks) {
      if (![s.minimum, s.capacity].some((n) => typeof n === 'string' && !E.numericLiteral.test(n))) continue;
      const pending = E.refs('ecStocks', { minimum: s.minimum, capacity: s.capacity }),
        seen = new Set();
      for (const [kind, id] of pending) {
        // A lookup or curve may select a different row after any change. Recheck these
        // bounds against the prospective state rather than freezing the initial row.
        if (E.schema[kind]?.extended) {
          if (!readers.has('*')) readers.set('*', new Set());
          readers.get('*').add(s);
          continue;
        }
        const key = E.keyOf(kind, id);
        const ref = sc.entries.get(key);
        if (!ref || seen.has(key)) continue;
        seen.add(key);
        if (kind === 'ecStocks' || (kind === 'ecDefinitions' && ref.row.role === 'variable')) {
          if (!readers.has(key)) readers.set(key, []);
          readers.get(key).push(s);
        }
        if (kind === 'ecStocks') continue;
        const local = sc.overrides.get(key);
        pending.push(...(local ? E.refs('ecOverrides', local) : E.refs(kind, ref.row)));
      }
    }
    return readers;
  }
  function checkNewLimits(sc, e, balances, variables, temporary) {
    const readers = sc.limitReaders;
    if (!readers.size) return;
    const stocks = new Set(e.variable ? readers.get('def:' + e.variable.id) : []);
    if (e.variable || e.changes.length) for (const stock of readers.get('*') || []) stocks.add(stock);
    for (const a of e.changes) for (const s of readers.get('stock:' + a.stockId) || []) stocks.add(s);
    if (!stocks.size) return;
    const next = new Map(balances),
      vars = new Map(variables);
    if (e.variable) vars.set(e.variable.id, e.variable.value);
    for (const a of e.changes) next.set(a.stockId, a.after);
    const c = E.context(sc, next, vars, temporary),
      errors = [];
    for (const s of stocks) {
      const n = next.get(s.id);
      if (n === undefined) continue;
      const { min, max } = limits(sc, c, s);
      if (n > max) errors.push(s.name + ' 超出新容量 ' + clean(n - max) + ' ' + sc.stockUnit(s));
      if (n < min) errors.push(s.name + ' 低于新下限 ' + clean(min - n) + ' ' + sc.stockUnit(s));
    }
    if (errors.length) {
      e.status = 'failed';
      e.reason = errors.join('，');
      e.changes = [];
      e.adjustments = [];
      delete e.variable;
    }
  }
  const adjustments = {
    loss: '溢出损失',
    leave: '留在来源',
    partial: '未接收',
    redirect: '转入备用库存',
    short: '未满足需求',
    debt: '登记欠账'
  };
  function simulate(sc, options = {}) {
    const { model, m } = sc;
    check(model, '请先选择经济模型');
    const temporary = new Map(options.temporary);
    sc.limitReaders ??= limitReaders(sc);
    const variables = new Map(options.variables),
      start = initial(sc, temporary, new Map(options.initial), variables),
      balances = new Map(start.balances);
    const o =
      options.operations || options.steps || options.next || options.until !== undefined || E.advanced(sc)
        ? E.operationState(sc, options, start, variables, temporary)
        : null;
    const initialVars = new Map(variables);
    const wallet = model.walletId,
      unit = wallet ? sc.stockUnit(m.ecStocks.get(wallet)) : '';
    const priced = sc.stocks.filter((s) => s.price !== undefined);
    const occurred = new Set(),
      locked = new Map(options.carry?.locked);
    let time = 0,
      outcome = 'running',
      ended = '',
      forced = false,
      income = 0,
      expense = 0;
    const events = [],
      issues = start.issues.slice();
    const env = () => E.context(sc, balances, variables, temporary);
    function quote(s, c) {
      return c.number(s.price, unit + '/' + sc.stockUnit(s));
    }
    function assets() {
      let value = 0;
      const c = env();
      for (const s of priced) {
        const n = balances.get(s.id);
        if (n === 0) continue;
        check(n !== undefined, '无法计算' + s.name + '的估值');
        const price = locked.has(s.id) ? locked.get(s.id) : quote(s, c);
        check(Number.isFinite(price), s.name + ' 缺少取得时价格');
        value = plus(value, Math.max(0, n) * price);
      }
      return value;
    }
    function push(event) {
      const e = {
        ...event,
        index: events.length,
        time,
        outcome,
        income,
        expense,
        wallet: balances.get(wallet)
      };
      if (wallet && e.wallet !== undefined) e.net = clean(income - expense);
      if (o) {
        e.round = o.round;
        e.phase = o.phase;
        e.settlement = o.settled;
        if (o.bins.length) e.bins = o.measures;
        if (o.jobs.length)
          e.jobs = o.jobs.map(({ ruleId, recipeId, start, due, times, heldAt }) => ({
            ...(heldAt == null ? {} : { heldAt }),
            ruleId,
            recipeId,
            start,
            due,
            times
          }));
        if (o.debts.size) e.debts = [...o.debts];
        if (o.reserved.size) e.reserved = [...o.reserved];
      }
      if (wallet && priced.length) {
        try {
          e.assets = assets();
          const baseline = events.length ? events[0].assets : e.assets;
          if (e.net !== undefined && baseline !== undefined)
            e.estimated = plus(e.net, clean(e.assets - baseline));
        } catch (err) {
          e.valuationError = err.message;
          issues.push({
            kind: event.id ? 'ecRules' : 'ecModels',
            id: event.id || model.id,
            reason: err.message,
            index: e.index
          });
        }
      }
      if (wallet && o) {
        try {
          e.cost = model.cost === undefined ? expense : E.positive(env(), model.cost, unit);
          e.profit =
            model.accounting === 'cost'
              ? clean(income - e.cost)
              : model.accounting === 'assets'
                ? (e.estimated ?? (priced.length ? undefined : e.net))
                : e.net;
        } catch (err) {
          e.valuationError = err.message;
          issues.push({ kind: 'ecModels', id: model.id, reason: err.message, index: e.index });
        }
      }
      events.push(e);
      if (['failed', 'depleted', 'invalid', 'lost'].includes(e.status))
        issues.push({ kind: 'ecRules', id: e.id, reason: e.reason, index: e.index });
      return e;
    }
    const startContext = env();
    for (const s of priced)
      if (s.priceAt === 'receive' && balances.get(s.id) > 0 && !locked.has(s.id)) {
        try {
          locked.set(s.id, quote(s, startContext));
        } catch {
          locked.set(s.id, undefined);
        }
      }
    push({ name: '出发前', status: 'start', changes: [], reason: '读取库存初值' });
    function execute(r, extra = {}) {
      const e = {
        id: r.id,
        name: r.name,
        kind: r.kind,
        changes: [],
        status: 'done',
        reason: '',
        ...extra.meta
      };
      const skip = (reason) => ({ ...e, status: 'skipped', reason });
      if (ended && !extra.internal) return skip(ended);
      if (r.draft) return { ...e, status: 'invalid', reason: '规则草稿，补全并保存后才会执行' };
      if (r.enabled === false) return skip('已停用');
      if (!extra.internal && r.when && r.when !== 'always' && r.when !== outcome)
        return skip('未满足阶段条件');
      if (!extra.internal && r.event && occurred.has(r.event)) return skip('该事件已经处理');
      const c = env();
      try {
        const condition =
          extra.internal || r.condition == null || r.condition === '' || E.bool(c.formula(r.condition));
        if (!condition && r.kind !== 'exit') return skip('未满足触发条件');
        const elapsed = o ? 0 : c.number(r.duration ?? 0, '秒');
        check(elapsed >= 0, '持续时间不能为负');
        const nextTime = plus(time, elapsed);
        if (!extra.internal && r.event) occurred.add(r.event);
        const x = o
          ? { sc, o, options, r, c, balances, variables, temporary, time, outcome, forced, start, ...extra }
          : null;
        if (r.kind === 'exit') {
          if (outcome !== 'running') return skip('已完成撤离判定');
          const success =
            !forced &&
            condition &&
            (options.session?.exit(x) || options.outcome || model.outcome || 'success') === 'success';
          const losses = success
            ? []
            : (r.lossIds || []).map((id) => {
                const before = balances.get(id);
                check(before !== undefined, '待结算库存初值未验证');
                return {
                  stockId: id,
                  before,
                  after: Math.min(0, before),
                  out: Math.max(0, before),
                  income: 0
                };
              });
          e.changes = losses.filter((a) => a.out);
          e.status = success ? 'done' : 'lost';
          e.reason = success
            ? '成功撤离，保留战利品'
            : (forced ? '资源耗尽或操作失败，撤离失败' : '撤离失败') +
              (e.changes.length ? '，按规则扣除战利品' : '');
        } else if (r.kind === 'assign') {
          const def = m.ecDefinitions.get(r.variableId);
          const value = c.readTyped(def, undefined, r.amount);
          e.variable = { id: def.id, value };
          e.reason = def.name + ' 设为 ' + value;
        } else {
          Object.assign(e, o ? E.operation(x) : transaction(sc, r, c, balances));
        }
        if (o && !['invalid', 'skipped'].includes(e.status)) E.inventoryCheck(x, e);
        if (e.adjustments?.length)
          e.reason = [
            e.reason,
            e.adjustments
              .map(
                (a) => adjustments[a.kind] + ' ' + a.amount + ' ' + sc.stockUnit(m.ecStocks.get(a.stockId))
              )
              .join('，')
          ]
            .filter(Boolean)
            .join('，');
        const accepted = () => !['failed', 'invalid', 'skipped'].includes(e.status);
        if (accepted()) checkNewLimits(sc, e, balances, variables, temporary);
        if (accepted()) {
          const payment = e.changes.find((a) => a.stockId === wallet);
          const nextIncome = payment && !e.reset ? plus(income, payment.income) : income;
          const nextExpense = payment && !e.reset ? plus(expense, payment.out) : expense;
          for (const s of priced) {
            const change = e.changes.find((q) => q.stockId === s.id);
            try {
              if (s.priceAt === 'exit' && (r.kind === 'exit' || e.nextOutcome)) locked.set(s.id, quote(s, c));
              if (s.priceAt === 'receive' && change?.income) {
                const old = Math.max(0, change.before - change.out);
                const prior = old ? locked.get(s.id) : 0;
                locked.set(s.id, clean((old * prior + change.income * quote(s, c)) / (old + change.income)));
              }
            } catch {
              locked.set(s.id, undefined);
            }
          }
          if (o) {
            e.applyStock?.();
            e.apply?.();
            if (e.nextOutcome) outcome = e.nextOutcome;
            if (r.signal && !extra.internal) (e.signals ??= []).push(r.signal);
            if (r.kind === 'result' && outcome === 'failure') e.status = 'lost';
          }
          if (r.kind === 'exit') outcome = e.status === 'lost' ? 'failure' : 'success';
          income = nextIncome;
          expense = nextExpense;
          time = nextTime;
          if (e.variable) variables.set(e.variable.id, e.variable.value);
          for (const a of e.effects || []) variables.set(a.id, a.value);
          for (const change of e.changes) balances.set(change.stockId, change.after);
        }
      } catch (err) {
        E.reject(e, err.message, 'invalid');
      }
      if (o) {
        if (e.status === 'failed' || e.status === 'invalid') E.reject(e, '', e.status);
        delete e.apply;
        delete e.applyStock;
        delete e.held;
        if (e.job) e.job = structuredClone(e.job);
      }
      if (['failed', 'invalid', 'depleted'].includes(e.status)) {
        if (r.onFailure === 'stop') ended = '先前操作失败，本局已结束';
        if (r.onFailure === 'fail') forced = true;
      }
      e.reads = [...c.reads.values()].map(({ key, name, value, source, unit }) => ({
        key,
        name,
        value,
        source,
        unit
      }));
      return e;
    }
    if (o) {
      const api = {
        sc,
        o,
        options,
        start,
        balances,
        variables,
        temporary,
        env,
        push,
        execute,
        get time() {
          return time;
        },
        set time(t) {
          check(Number.isFinite(t) && t >= time, '时间不能倒退');
          time = clean(t);
        },
        get ended() {
          return ended;
        },
        stop(reason) {
          ended = reason;
        },
        get outcome() {
          return outcome;
        },
        get forced() {
          return forced;
        },
        events,
        issues
      };
      E.process(api);
      o.locked = locked;
    } else
      for (const r of sc.rules) {
        if (forced && outcome === 'running' && r.kind !== 'exit')
          push({ id: r.id, name: r.name, changes: [], status: 'skipped', reason: '未满足继续探索的条件' });
        else push(execute(r));
      }
    // The timeline is a journal, not an array of full project or inventory copies.
    function frame(index) {
      const balances = new Map(start.balances),
        variables = new Map(initialVars);
      const lots = new Map(o?.initialLots);
      for (const e of events) {
        if (e.index > index) break;
        for (const a of e.changes) balances.set(a.stockId, a.after);
        if (e.variable) variables.set(e.variable.id, e.variable.value);
        for (const a of e.effects || []) variables.set(a.id, a.value);
        for (const [id, rows] of e.lotChanges || []) lots.set(id, rows);
        for (const id of e.reset || []) {
          if (o?.initialLots.has(id)) lots.set(id, o.initialLots.get(id));
          else lots.delete(id);
        }
      }
      return { balances, variables, ...(o ? { lots } : {}) };
    }
    return {
      events,
      issues,
      initial: start.balances,
      balances,
      variables,
      unit,
      frame,
      last: events.at(-1),
      ...(o ? { state: o, reason: ended, settled: o.settled } : {}),
      outcome
    };
  }
  Object.assign(E, { initial, transaction, simulate, adjustments });
})();
