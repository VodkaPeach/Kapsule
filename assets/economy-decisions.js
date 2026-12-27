'use strict';
(() => {
  const E = window.EC,
    { check, truth, clean } = E;
  function perception(api, policy) {
    if (policy.knowledge === 'all') return api.env();
    const { sc, o } = api,
      known = new Set(policy.knownIds),
      stocks = new Set(policy.stockIds);
    const entry = (key) => {
      const a = sc.entry(key);
      check(
        a.k === 'ecStocks' ? stocks.has(a.row.id) : known.has(a.def.id),
        '策略「' + policy.name + '」无法看到' + a.name
      );
      return a;
    };
    const restricted = { ...sc, entry, limited: true };
    const balances = new Map(api.balances),
      variables = new Map(api.variables),
      temporary = new Map(api.temporary);
    if (['estimate', 'limited'].includes(policy.knowledge) && policy.errorRate) {
      const c = api.env();
      for (const key of [...stocks].map((id) => 'stock:' + id).concat([...known].map((id) => 'def:' + id))) {
        const info = entry(key),
          prior = c.resolve(key).value;
        if (!Number.isFinite(prior)) continue;
        const q = E.random(o, 'strategy:estimate'),
          raw = prior * (1 + (q * 2 - 1) * policy.errorRate);
        let n = clean(raw);
        if (info.k === 'ecStocks') {
          if (o.props.get(info.row.id).integer) n = Math.round(n);
          balances.set(info.row.id, n);
        } else {
          if (info.def.type === 'integer') n = Math.round(n);
          const bound = (value, f) => (value === undefined ? f : c.number(value, info.unit));
          n = Math.min(bound(info.def.max, Infinity), Math.max(bound(info.def.min, -Infinity), n));
          if (info.def.type === 'probability') n = Math.max(0, Math.min(1, n));
          variables.set(info.row.id, n);
        }
      }
    }
    return E.context(restricted, balances, variables, temporary);
  }
  function decide(ctx, api, policy, rule) {
    const list = ctx.choices.get(E.token(policy.id, rule.id));
    if (!list) return;
    const c = perception(api, policy),
      candidates = [],
      reserve = [];
    for (const r of list) {
      if (!truth(c, r.condition)) continue;
      const weight = E.positive(c, r.weight ?? 1);
      if (weight) (r.fallback ? reserve : candidates).push({ r, weight, score: c.number(r.preference ?? 0) });
    }
    const sort = (a, b) => (b.r.priority ?? 0) - (a.r.priority ?? 0) || b.score - a.score;
    const choices = (candidates.length ? candidates : reserve).sort(sort);
    const first = choices[0];
    if (!first)
      return { stop: { kind: 'strategy', reason: policy.name + '在「' + rule.name + '」没有可选操作' } };
    const best = choices.filter((v) => sort(first, v) === 0);
    let pick = first,
      draw;
    if (best.length > 1) {
      const total = best.reduce((s, q) => s + q.weight, 0);
      check(Number.isFinite(total), '策略权重超出范围');
      draw = E.random(api.o, 'strategy:choice');
      let n = draw * total;
      for (const row of best) {
        pick = row;
        n -= row.weight;
        if (n < 0) break;
      }
    }
    const others = [...choices, ...(candidates.length ? reserve : [])].filter((x) => !best.includes(x));
    const mistake = !!(others.length && policy.mistake && E.random(api.o, 'strategy:error') < policy.mistake);
    if (mistake) pick = others[Math.floor(E.random(api.o, 'strategy:error') * others.length)];
    const r = pick.r,
      delay = E.positive(c, policy.delay ?? 0, '秒');
    const decision = {
      id: r.id,
      policyId: policy.id,
      policy: policy.name,
      knowledge: policy.knowledge || 'known',
      cueId: rule.id,
      choice: r.name,
      eligible: [...candidates, ...reserve].map((a) => a.r.id),
      fallback: !!r.fallback,
      mistake,
      delay,
      observed: [...c.reads.values()].map(({ key, name, value, unit }) => ({ key, name, value, unit })),
      ...(draw === undefined ? {} : { draw })
    };
    return { actionId: r.actionId || rule.id, omit: r.omit, decision };
  }
  const compare = (a, cmp, b) =>
    ({ lt: a < b, le: a <= b, eq: a === b, ge: a >= b, gt: a > b, ne: a !== b })[cmp];
  function watchValue(api, e, w, stats, get) {
    let value,
      unit = '',
      maximum;
    switch (w.metric) {
      case 'definition':
      case 'stock': {
        const a = get().resolve(w.stockId ? 'stock:' + w.stockId : 'def:' + w.definitionId);
        value = a.value;
        unit = a.unit;
        if (w.metric === 'stock' && w.maximum === undefined) {
          const cap = api.sc.m.ecStocks.get(w.stockId).capacity;
          if (cap !== undefined) maximum = get().number(cap, unit);
        }
        break;
      }
      case 'formula':
        unit = w.unit || '';
        value = get().number(w.formula, unit);
        break;
      case 'elapsed':
        value = e.at;
        unit = '秒';
        break;
      case 'round':
        value = e.round;
        break;
      case 'losses':
        value = stats.losses;
        break;
      case 'stage':
        value = e.phase === w.matchText;
        break;
      case 'action':
        value = e.id === w.ruleId;
        break;
      case 'event':
        value = !!e.signals?.includes(w.matchText);
        break;
      case 'wallet':
      case 'income':
      case 'expense':
      case 'profit':
        value = w.metric === 'wallet' ? e.wallet : stats[w.metric];
        unit = stats.unit;
        break;
    }
    check(value !== undefined, '没有可用读数');
    if (w.maximum !== undefined) maximum = get().number(w.maximum, unit);
    const threshold = w.threshold === undefined ? undefined : get().number(w.threshold, unit);
    const hit =
      w.condition !== undefined
        ? truth(get(), w.condition)
        : threshold !== undefined
          ? compare(value, w.compare ?? 'ge', threshold)
          : value === true;
    return { id: w.id, value, unit, maximum, threshold, hit };
  }
  function watches(list, api, e, stats, last) {
    let c;
    const get = () => (c ??= api.env());
    const readings = [];
    for (const w of list) {
      try {
        const r = watchValue(api, e, w, stats, get);
        if (r.hit && !last.get(w.id)) {
          (e.alerts ??= []).push(w.name);
          if (w.pause) e.breakpoint = true;
        }
        last.set(w.id, r.hit);
        readings.push(r);
      } catch (error) {
        readings.push({ id: w.id, error: error.message });
      }
    }
    return readings;
  }
  Object.assign(E, { decide, watches, compareMetric: compare });
})();
