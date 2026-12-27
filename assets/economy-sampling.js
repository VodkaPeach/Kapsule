'use strict';
(() => {
  const E = window.EC,
    { check, clean } = E;
  const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0);
  // A single quantile per shared channel also links differently shaped distributions.
  function normalQuantile(u) {
    const negative = u < 0.5,
      p = negative ? u : 1 - u;
    let lo = 0,
      hi = 8;
    for (let i = 0; i < 37; i++) {
      const z = (lo + hi) / 2,
        t = 1 / (1 + 0.2316419 * z);
      const tail =
        0.3989422804014327 *
        Math.exp((-z * z) / 2) *
        t *
        (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
      if (tail > p) lo = z;
      else hi = z;
    }
    return ((negative ? -1 : 1) * (lo + hi)) / 2;
  }
  function sampleValue(c, r, u, unit = '', list) {
    const read = (f) => (r[f] === undefined ? undefined : c.number(r[f], unit));
    const lo = read('low') ?? -Infinity,
      hi = read('high') ?? Infinity,
      mean = read('amount');
    check(hi >= lo, '抽样上限小于下限');
    check(u >= 0 && u <= 1, '分位数应在 0 到 1 之间');
    let v = mean;
    if (r.distribution === 'uniform') v = lo + u * (hi - lo);
    if (r.distribution === 'normal') {
      const sd = read('deviation');
      check(sd >= 0, '标准差须为非负数');
      v = mean + sd * normalQuantile(u);
    }
    if (r.distribution === 'triangle') {
      check(mean >= lo && mean <= hi, '最可能值应在上下限之间');
      v =
        lo === hi
          ? lo
          : u < (mean - lo) / (hi - lo)
            ? lo + Math.sqrt(u * (hi - lo) * (mean - lo))
            : hi - Math.sqrt((1 - u) * (hi - lo) * (hi - mean));
    }
    if (r.distribution === 'curve') {
      const a = c.sc.m.ecCurves.get(r.curveId);
      const x = E.convert(c.sc, u, '', a.inputUnit);
      v = E.convert(c.sc, c.curve().value(a.id, x), a.unit, unit);
    }
    if (['weighted', 'empirical'].includes(r.distribution)) {
      const samples = list || E.parseSamples(r),
        total = samples.reduce((s, a) => s + a[1], 0);
      check(Number.isFinite(total), '样本权重总和超出范围');
      let target = u * total;
      for (const [value, weight] of samples) {
        v = value;
        target -= weight;
        if (target < 0) break;
      }
    }
    check(Number.isFinite(v), '抽样结果不是有效数值');
    return clean(Math.max(lo, Math.min(hi, E.roundTo(v, r.rounding || 'none', 0))));
  }
  function sampledInputs(ctx, state) {
    const { sc, inputs, scenario: s, parsed } = ctx,
      { round, seed, variables, temporary, initial, first } = state;
    const records = [],
      linked = new Map(),
      targets = new Set();
    const rng = { seed, rng: new Map() };
    if (s.roundDefId) variables.set(s.roundDefId, round);
    if (s.previousDefId) variables.set(s.previousDefId, state.previous);
    if (s.lossDefId) variables.set(s.lossDefId, state.losses);
    let probability;
    for (const r of inputs) {
      const target = r.exitChance ? 'exit' : r.definitionId ? 'def:' + r.definitionId : 'stock:' + r.stockId;
      check(!targets.has(target), r.name + ' · 同一取值配置了多次输入');
      targets.add(target);
      if (r.once && round > 1 && r.stockId) continue;
      const info = sc.entries.get(target),
        unit = info?.unit || '';
      const stream = r.correlation ? 'linked:' + r.correlation : 'input:' + (r.streamKey || r.name);
      let result = r.once && first.get(r.id);
      if (!result) {
        const c = E.context(sc, initial, variables, temporary);
        const u = r.distribution === 'fixed' ? 0 : (linked.get(stream) ?? E.random(rng, stream));
        if (r.correlation && r.distribution !== 'fixed') linked.set(stream, u);
        const quantile = r.reverse ? 1 - u : u;
        let value = sampleValue(c, r, quantile, unit, parsed.get(r.id));
        if (r.exitChance) check(value >= 0 && value <= 1, '撤离概率应在 0 到 1 之间');
        else if (r.definitionId) value = c.readTyped(info.def, value);
        else E.checkCount(sc, info.row, value);
        result = {
          name: r.name,
          id: r.id,
          target,
          unit,
          value,
          ...(r.distribution === 'fixed' ? {} : { stream, quantile })
        };
        if (r.once) first.set(r.id, result);
      }
      if (r.exitChance) probability = result.value;
      else if (r.stockId) initial.set(r.stockId, result.value);
      else if (info.row.role === 'variable') variables.set(r.definitionId, result.value);
      else temporary.set(target, result.value);
      records.push(result);
    }
    return { records, probability };
  }
  function routeResult(s, scenario) {
    const d = s.levelDesign;
    if (scenario.routeRunId) {
      const run = d?.runs?.find((r) => r.id === scenario.routeRunId);
      check(run, '原走查记录不存在，请重新关联');
      check(!run.result.pending, '走查仍有待确认步骤');
      return { type: 'run', id: run.id, name: run.name, seed: run.seed, result: run.result };
    }
    const test = d?.cases?.find((a) => a.id === scenario.routeCaseId);
    check(test, '原关卡用例不存在，请重新关联');
    const seed = scenario.caseSeed ?? test.seeds[0],
      steps = window.LD.simulate(s, test, seed);
    let row = steps.next();
    while (!row.done) row = steps.next();
    const result = row.value;
    check(result.run && !['pending', 'skipped'].includes(result.status), result.reason || '关卡用例待确认');
    check(!result.run.result.pending && !result.run.result.blocked, result.reason || '关卡用例未走完');
    return {
      type: 'case',
      id: test.id,
      name: test.name,
      seed,
      status: result.status,
      result: result.run.result
    };
  }
  function routeInput(sc, scenario, links) {
    if (!links.length) {
      check(!scenario.routeRunId && !scenario.routeCaseId, '请指定由关卡提供的时间、资源或撤离结果');
      return {};
    }
    const route = routeResult(sc.s, scenario),
      { result: v } = route;
    const replace = new Map(),
      skip = new Set(),
      seen = new Set();
    let outcome;
    for (const a of links) {
      const original = sc.m.ecRules.get(a.ruleId);
      let rule = replace.get(a.ruleId) || { ...original, levelInput: [] };
      const signature = a.metric + ':' + (a.key || '');
      check(!seen.has(signature), '同一关卡结果不能重复计入 · ' + (a.key || E.levelMetrics[a.metric]));
      seen.add(signature);
      const record = { metric: a.metric, name: route.name, source: route.type, key: a.key };
      if (a.metric === 'duration') {
        check(Number.isFinite(v.time) && v.time >= 0, '走查时间未验证');
        record.value = rule.duration = clean(v.time * (a.factor ?? 1));
      } else if (a.metric === 'exit') {
        check(v.exitDefined, '关卡未定义撤离结果');
        rule.condition = undefined;
        record.value = outcome = v.exited ? 'success' : 'failure';
      } else {
        check(!['exit', 'result'].includes(rule.kind), '资源变化和撤离结算须分别指定接替的规则');
        const entries = (a.metric === 'item' ? v.items : v.resources).filter(
          (b) => b.id === a.key || b.name === a.key
        );
        check(entries.length === 1, '关卡未提供唯一的「' + a.key + '」变化');
        const entry = entries[0],
          sign = clean((entry.value - entry.start) * (a.factor ?? 1));
        check(Number.isFinite(sign), '走查结果缺少初值或终值');
        check(!seen.has(a.metric + '#' + entry.id), '同一关卡资源不能重复计入');
        seen.add(a.metric + '#' + entry.id);
        record.value = sign;
        record.stockId = a.stockId;
        if (!rule.fromRoute)
          Object.assign(rule, {
            inputs: [],
            outputs: [],
            kind: 'checkpoint',
            fromRoute: true,
            condition: undefined,
            trigger: 'ordered',
            cycles: 1,
            until: undefined
          });
        if (sign) rule[sign < 0 ? 'inputs' : 'outputs'].push(E.leg(a.stockId, Math.abs(sign)));
        rule.kind = rule.inputs.length
          ? rule.outputs.length
            ? 'convert'
            : 'consume'
          : rule.outputs.length
            ? 'produce'
            : 'checkpoint';
      }
      rule.levelInput.push(record);
      replace.set(rule.id, rule);
      for (const id of a.insteadIds || []) skip.add(id);
    }
    for (const id of skip) check(!replace.has(id), '同一规则不能同时接收关卡输入和停用');
    const rules = sc.rules.map(
      (r) => replace.get(r.id) || (skip.has(r.id) ? { ...r, enabled: false, byRoute: true } : r)
    );
    return {
      rules,
      outcome,
      source: { id: route.id, name: route.name, seed: route.seed, type: route.type, status: route.status }
    };
  }
  function prepareExperiment(s, scenarioId, options = {}) {
    const scenario = s.economy.ecScenarios.find((r) => r.id === scenarioId);
    check(scenario, '请先选择推演方案');
    const sc = E.scene(s, scenario.targetModelId, options.planId ?? scenario.planId);
    check(sc.model, '推演方案找不到模型');
    const rows = (k) =>
      sc.d[k].filter((r) => r.scenarioId === scenarioId && r.enabled !== false).sort(byOrder);
    const steps = rows('ecSteps'),
      inputs = rows('ecInputs'),
      watches = rows('ecWatches'),
      parsed = new Map();
    for (const r of inputs)
      if (['weighted', 'empirical'].includes(r.distribution)) parsed.set(r.id, E.parseSamples(r));
    const choices = new Map();
    for (const r of sc.d.ecDecisions.filter((v) => v.enabled !== false).sort(byOrder)) {
      const k = E.token(r.strategyId, r.cueId);
      if (!choices.has(k)) choices.set(k, []);
      choices.get(k).push(r);
    }
    const ctx = { sc, scenario, steps, inputs, watches, parsed, choices, options };
    try {
      ctx.route = routeInput(sc, scenario, rows('ecRoutes'));
    } catch (e) {
      ctx.blocked = e.message;
    }
    return ctx;
  }
  Object.assign(E, { byOrder, sampleValue, sampledInputs, routeInput, prepareExperiment });
})();
