'use strict';
(() => {
  const E = window.EC;
  const checkNames = {
    arbitrage: '循环增产',
    free: '无成本产出',
    unused: '库存未使用',
    negative: '负库存',
    duplicate: '重复结算标识',
    invalid: '无效配置',
    deadlock: '经济死局',
    shortage: '暂时短缺',
    recoverable: '仍可恢复',
    strategy: '策略无法继续',
    loop: '循环触发',
    unverified: '未验证',
    swing: '单笔波动',
    low: '库存触及下限',
    inflation: '净收益持续增长',
    exit: '撤离失败',
    failed: '操作被拒绝',
    paused: '操作暂停',
    depleted: '耗尽',
    blocked: '目标尚未达到',
    limit: '已达计算上限',
    scan: '检查范围'
  };
  // A finite replay supplies a witness, not a proof of indefinite gain. Only constant, unconstrained,
  // manually repeatable stock transformations can be certified from their net deltas.
  function repeatable(sc, r) {
    if (
      r.trigger !== 'manual' ||
      r.condition != null ||
      r.event ||
      r.listen ||
      r.passId ||
      r.failId ||
      (r.when && r.when !== 'always') ||
      r.duration ||
      r.cooldown ||
      r.emit
    )
      return false;
    if (!['produce', 'convert', 'trade', 'transfer'].includes(r.kind)) return false;
    return [...(r.inputs || []), ...(r.outputs || [])].every((a) => {
      const s = sc.m.ecStocks.get(a.stockId);
      return (
        typeof a.amount === 'number' &&
        !s.binId &&
        s.capacity == null &&
        !s.onEmpty &&
        typeof (s.minimum ?? 0) === 'number' &&
        ['continuous', 'count'].includes(
          s.storage || sc.m.ecResources.get(s.resourceId)?.storage || 'continuous'
        )
      );
    });
  }
  function loops(sc, add) {
    const edges = new Map(),
      out = E.edges(sc).legs;
    let work = 0,
      tests = 0;
    const seen = new Set();
    const manual = sc.rules.filter(
      (a) =>
        a.enabled !== false &&
        !a.draft &&
        ['convert', 'trade', 'transfer', 'craft', 'shop', 'produce'].includes(a.kind)
    );
    function tryRoute(path) {
      const ruleIds = path.map((r) => r.id);
      if (tests >= 160 || seen.has(JSON.stringify(ruleIds))) return;
      seen.add(JSON.stringify(ruleIds));
      tests++;
      const rules = path.map((r, i) => ({
        ...r,
        order: i,
        trigger: 'ordered',
        passId: undefined,
        failId: undefined
      }));
      const r = E.simulate(sc, { operations: true, rules });
      if (
        r.issues.length ||
        r.reason ||
        r.state.jobs.length ||
        rules.some((rule) => !r.events.some((e) => e.id === rule.id && e.status === 'done'))
      )
        return;
      const gained = [];
      for (const [id, start] of r.initial) {
        const delta = E.clean(r.balances.get(id) - start);
        if (delta < 0 || !Number.isFinite(delta)) return;
        if (delta > 0) gained.push({ id, delta });
      }
      if (!gained.length) return;
      const token = JSON.stringify([...ruleIds].sort());
      if (seen.has('found' + token)) return;
      seen.add('found' + token);
      const independent = !sc.rules.some(
        (a) =>
          a.enabled !== false && ['continuous', 'period', 'delay', 'threshold', 'event'].includes(a.trigger)
      );
      const exact = independent && path.every((a) => repeatable(sc, a));
      const { id, delta } = gained[0],
        stock = sc.m.ecStocks.get(id);
      const fact =
        path.map((a) => a.name).join(' → ') +
        ' · ' +
        stock.name +
        ' 每轮净增 ' +
        delta +
        ' ' +
        sc.stockUnit(stock);
      add(
        path.length === 1 && path[0].kind === 'produce' ? 'free' : 'arbitrage',
        exact ? 'proven' : 'risk',
        fact +
          (exact
            ? '。可手动重复，未设容量或次数限制。'
            : '。单独试算一次可增产，请核对触发、费用、限购和容量。'),
        { ruleId: path[0].id, path: ruleIds, stockId: id, delta }
      );
    }
    for (const r of manual) {
      const legs = out.get(r.id).filter((a) => !a.dependency),
        ins = legs.filter((a) => a.side === 'out'),
        outs = legs.filter((a) => a.side === 'in');
      if (!ins.length && r.trigger === 'manual' && outs.length) tryRoute([r]);
      if (ins.length !== 1 || outs.length !== 1) continue;
      const key = ins[0].stockId;
      if (!edges.has(key)) edges.set(key, []);
      edges.get(key).push({ rule: r, to: outs[0].stockId });
    }
    function search(start, from, trail, path) {
      for (const { rule, to } of edges.get(from) || []) {
        if (++work > 20000 || tests >= 160) return;
        if (to === start) tryRoute([...path, rule]);
        else if (path.length < 7 && !trail.has(to)) {
          trail.add(to);
          search(start, to, trail, [...path, rule]);
          trail.delete(to);
        }
      }
    }
    for (const start of edges.keys()) {
      if (work > 20000 || tests >= 160) {
        add('scan', 'risk', '达到检查预算。可缩小模型范围或按操作序列复查其余路径。');
        break;
      }
      search(start, start, new Set([start]), []);
    }
  }
  function economicChecks(s, spec, rows = []) {
    const ctx = E.prepareExperiment(s, spec.scenarioId, E.experimentOptions(spec)),
      { sc } = ctx;
    const output = [],
      exempt = new Set(spec.acceptedIds);
    function add(code, certainty, message, extra = {}) {
      const accepted = (extra.path || [extra.ruleId]).some((id) => exempt.has(id));
      output.push({ code, certainty, message, accepted, ...extra });
    }
    if (ctx.blocked) add('unverified', 'proven', ctx.blocked);
    const used = new Set(),
      settled = new Map();
    for (const a of sc.rules) {
      if (a.draft) {
        add('invalid', 'proven', a.name + ' 仍是草稿', { ruleId: a.id });
        continue;
      }
      if (a.enabled === false) continue;
      for (const leg of E.flows(sc, a)) used.add(leg.stockId);
      if (a.event) {
        const prior = settled.get(a.event);
        if (prior)
          add(
            'duplicate',
            'risk',
            prior.name + ' 和 ' + a.name + ' 使用同一结算标识，先执行的操作会阻止后者。',
            { ruleId: a.id, path: [prior.id, a.id] }
          );
        settled.set(a.event, a);
      }
    }
    const initial = E.initial(sc);
    for (const stock of sc.stocks) {
      if (initial.balances.get(stock.id) < 0 || (typeof stock.initial === 'number' && stock.initial < 0))
        add('negative', 'proven', stock.name + ' 的初值为负，请核对最低持有量。', { stockId: stock.id });
      if (
        !used.has(stock.id) &&
        !ctx.steps.some((a) => a.stockId === stock.id) &&
        !ctx.inputs.some((a) => a.stockId === stock.id)
      )
        add('unused', 'risk', stock.name + ' 未在启用的规则中收支。', { stockId: stock.id });
    }
    for (const issue of initial.issues) add('invalid', 'proven', issue.reason, { stockId: issue.id });
    for (const [key, r] of E.inspect(sc))
      if (r.error) {
        const obj = sc.entries.get(key);
        if (
          obj.k === 'ecDefinitions' &&
          obj.row.role === 'attribute' &&
          obj.row.value === undefined &&
          !obj.row.formula
        )
          continue;
        add('invalid', 'proven', obj.name + ' · ' + r.error, { kind: obj.k, objectId: obj.row.id });
      }
    try {
      loops(sc, add);
    } catch (e) {
      add('invalid', 'risk', e.message);
    }
    const observed = new Map();
    for (const r of rows) {
      for (const a of incidentsFor(r)) {
        const k = E.token(a.code, a.ruleId || '');
        const issue = observed.get(k);
        if (issue) {
          if (issue.last !== r.sample) issue.count++;
          issue.last = r.sample;
        } else observed.set(k, { ...a, count: 1, sample: r.sample, last: r.sample });
      }
    }
    for (const { code, message, last, ...extra } of observed.values()) add(code, 'observed', message, extra);
    if (ctx.scenario.stopIf != null && rows.some((a) => a.valid) && !rows.some((a) => a.valid && a.goal))
      add('blocked', 'observed', '现有有效样本均未达到停止目标。请核对前置条件。', {
        sample: rows.find((a) => a.valid).sample
      });
    return output;
  }
  function incidentsFor(r) {
    if (r.valid && !r.interrupted) return r.incidents;
    const code = r.valid || r.stop === 'loop' || r.stop === 'limit' ? r.stop : 'unverified';
    return [
      ...r.incidents,
      { code, message: r.valuationError || r.reason, round: r.rounds, position: r.lastPosition }
    ];
  }
  Object.assign(E, { economicChecks, checkNames, incidentsFor });
})();
