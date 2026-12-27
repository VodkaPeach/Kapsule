'use strict';
window.PG.module(function progressionCases() {
  const P = window.PG,
    { check, valid } = P;
  const caseStates = { pass: '通过', fail: '未通过', pending: '待确认', unknown: '未验证' };
  const expectations = {
    obtained: '是否取得',
    level: '成长项等级',
    balance: '资源余额',
    holding: '装备数量',
    ability: '拥有能力',
    rank: '体系等级',
    xp: '累计经验',
    attribute: '属性值',
    blocked: '受互斥限制',
    limit: '组内已选数量',
    rewards: '效果发放次数',
    trackRewards: '升级奖励次数',
    path: '途径取得次数',
    route: '存在指定路线',
    outcome: '最近结局',
    runs: '局数'
  };
  const booleans = ['obtained', 'ability', 'blocked', 'route'];
  P.validators.push((s, a) => {
    for (const t of a.d.growthCases) {
      check(
        valid(t.name) &&
          typeof t.category === 'string' &&
          Array.isArray(t.profileIds) &&
          new Set(t.profileIds).size === t.profileIds.length,
        '请核对用例名称、分类和起点'
      );
      check(!t.runId || !t.profileIds.length, '使用历史起点时不能再指定其他起点');
    }
    for (const c of a.d.growthChecks) {
      check(
        Object.hasOwn(expectations, c.kind) && Number.isSafeInteger(c.step) && c.step >= -1,
        '成长预期的内容或步骤无效'
      );
      check(Object.hasOwn(P.comparisons, c.compare), '预期比较方式无效');
      if (c.kind === 'outcome') check(a.outcome(c.outcome) && c.compare === 'eq', '请选择结局');
      else if (booleans.includes(c.kind))
        check(typeof c.value === 'boolean' && ['eq', 'ne'].includes(c.compare), '请指定是或否');
      else
        check(
          Number.isFinite(c.value) &&
            (c.compare !== 'between' || (Number.isFinite(c.high) && c.high >= c.value)),
          '请明确预期数值或区间'
        );
      if (c.kind === 'attribute') check(valid(c.key), '请指定检查的属性');
      if (c.pendingPath)
        check(
          c.kind === 'route' && !c.pathId && ['key', 'name', 'source'].every((k) => valid(c.pendingPath[k])),
          '指定路线的待解析途径无效'
        );
      if (c.kind === 'route')
        check(
          c.level === undefined || (Number.isSafeInteger(c.level) && c.level > 0),
          '请指定有效的目标等级'
        );
    }
  });
  function expectName(a, c) {
    const ref = P.walkTarget('growthChecks', c);
    let target = c.pending?.name || c.key || (ref && a.caption(ref[1], c[ref[0]])) || '';
    if (c.kind === 'path' && c.targetId)
      target = a.caption('growthItems', a.growthPaths.get(c.targetId)?.itemId) + ' · ' + target;
    if (c.kind === 'route')
      target +=
        (c.level ? ' ' + c.level + ' 级' : '') +
        (c.pathId ? ' · 经' + a.caption('growthPaths', c.pathId) : '');
    return [target, expectations[c.kind]].filter(Boolean).join(' · ');
  }
  function caseFromRun(a, run, fields = {}) {
    const ref = P.historyRef(a, run);
    const initial = P.resumeWalk(a, run, 'initial');
    const name = fields.name || run.name + ' · 回归';
    const plan = P.create('growthPlans', { name: name + ' · 原步骤', profileId: initial.profileId });
    const test = P.create('growthCases', { ...fields, name, planId: plan.id, runId: run.id });
    const steps = [],
      checks = [];
    const emit = (kind, value, extra = {}) =>
      checks.push(P.create('growthChecks', { kind, value, step: steps.length, caseId: test.id, ...extra }));
    const resolve = (k, id) => {
      try {
        return ref(k, id);
      } catch (err) {
        // Some older histories only stored bindings for initial and final state.
        if (a[k]?.has(id) && !run.bindings.some((b) => b.kind === k && b.key === id)) return id;
        throw err;
      }
    };
    for (const [i, l] of run.log.entries()) {
      const action = P.translateAction(l.action, ref);
      if (i > 0 || action.kind !== 'sync')
        steps.push(P.create('growthSteps', { ...action, id: P.id(), planId: plan.id }));
      const before = run.snapshots[i],
        after = run.snapshots[i + 1];
      for (const [field, kind, k] of [
        ['levels', 'level', 'growthItems'],
        ['balances', 'balance', 'items'],
        ['abilities', 'ability', 'items']
      ]) {
        for (const id of new Set([...Object.keys(before[field]), ...Object.keys(after[field])])) {
          const val = after[field][id] ?? (kind === 'ability' ? false : 0);
          if (before[field][id] !== val)
            emit(kind, val, { [k === 'items' ? 'capsuleId' : 'targetId']: resolve(k, id) });
        }
      }
      for (const [id, state] of Object.entries(after.tracks)) {
        const prev = before.tracks[id];
        if (prev?.level !== state.level) emit('rank', state.level, { targetId: resolve('growthTracks', id) });
        if (prev?.total !== state.total) emit('xp', state.total, { targetId: resolve('growthTracks', id) });
      }
      for (const [key, value] of Object.entries(after.attributes))
        if (before.attributes[key] !== value && Number.isFinite(value)) emit('attribute', value, { key });
      if (action.kind === 'end') emit('outcome', 1, { outcome: action.outcome });
    }
    emit('runs', run.state.run, { step: -1 });
    return { plan, test, steps, checks };
  }
  function variants(a, opt) {
    if (opt.retry) return opt.retry.map(({ caseId, profileId }) => ({ caseId, profileId }));
    const list = [];
    for (const r of a.d.growthCases) {
      if (
        (opt.caseId && r.id !== opt.caseId) ||
        (opt.graphId && r.graphId !== opt.graphId) ||
        (opt.category && r.category !== opt.category)
      )
        continue;
      const plan = a.growthPlans.get(r.planId);
      for (const profileId of r.profileIds.length ? r.profileIds : [r.runId ? '' : plan?.profileId || ''])
        list.push({ caseId: r.id, profileId });
    }
    return list;
  }
  function* inspect(a, c, w, f, opt) {
    const id = c.targetId || c.capsuleId,
      key = c.key;
    if (c.pending || c.pendingPath)
      return { status: 'unknown', reason: '待解析 · ' + (c.pending || c.pendingPath).name };
    const count = (fn) => w.log.reduce((sum, l) => sum + l.events.filter(fn).length, 0);
    let actual;
    switch (c.kind) {
      case 'obtained':
        actual = (f.levels[id] || 0) > 0;
        break;
      case 'level':
        actual = f.levels[id] || 0;
        break;
      case 'balance':
        actual = f.balances[id] || 0;
        break;
      case 'holding':
        actual = f.holdings[id] || 0;
        break;
      case 'ability':
        actual = !!f.abilities[id];
        break;
      case 'rank':
        actual = f.tracks[id]?.level;
        break;
      case 'xp':
        actual = f.tracks[id]?.total;
        break;
      case 'attribute':
        actual = Object.hasOwn(f.attributes, key) ? f.attributes[key] : undefined;
        break;
      case 'blocked':
        actual = P.limits(a, a.growthItems.get(id), f).some((l) => l.blocked);
        break;
      case 'limit':
        actual = a.members(id).filter((n) => f.levels[n.id] > 0).length;
        break;
      case 'runs':
        actual = w.state.run;
        break;
      case 'path':
        actual = count((e) => e.pathId === id && ['auto', 'item'].includes(e.type));
        break;
      case 'rewards':
        actual = count((e) => e.effectId === id && e.type !== 'choice');
        break;
      case 'trackRewards':
        actual = count((e) => e.trackId === id && e.reward === true);
        break;
      case 'outcome':
        actual = a.outcome(w.state.lastOutcome) || '尚未结算';
        break;
      case 'route': {
        const job = P.routeSearch(a, {
          ...opt.route,
          goals: [{ id, level: c.level || 1 }],
          pathId: c.pathId,
          state: w.state,
          manual: w.log.some((l) => l.manual),
          first: true
        });
        while (!job.done) {
          job.step(3);
          yield;
        }
        const r = job.result;
        if (r.status === 'unknown' || r.status === 'pending') return { status: r.status, reason: r.reason };
        actual = r.status === 'reachable';
        break;
      }
    }
    const expected = c.kind === 'outcome' ? a.outcome(c.outcome) : c.value;
    const ok = P.compare(c.compare, actual, expected, c.high);
    return {
      status: ok === true ? 'pass' : ok === null ? 'unknown' : 'fail',
      expected,
      actual,
      compare: c.compare,
      high: c.high,
      reason: ok === null ? '缺少当前值' : expectName(a, c)
    };
  }
  function* runCase(a, row, opt) {
    const test = a.growthCases.get(row.caseId);
    if (!test) return { status: 'unknown', reason: '用例已移除' };
    const checks = a.checks(test.id),
      steps = a.steps(test.planId);
    const w = test.runId
      ? P.newWalk(a, { state: P.resumeWalk(a, a.growthRuns.get(test.runId), 'initial') })
      : P.newWalk(a, { profileId: row.profileId, auto: false });
    const grouped = P.group(checks, 'step');
    const diff = [];
    for (let i = 0; i <= steps.length; i++) {
      const action = i ? steps[i - 1] : { kind: 'sync' };
      const out = P.propose(a, w.state, action, { fast: true });
      if (!out.ok) {
        const status = /待解析|已移除|无法计算|找不到|缺少计算|引用已失效/.test(out.reason)
          ? 'unknown'
          : /待确认|等待判断/.test(out.reason)
            ? 'pending'
            : 'fail';
        return {
          status,
          step: i,
          expected: P.walkTitle(a, action),
          actual: out.reason,
          reason: out.reason,
          manual: w.log.some((l) => l.manual)
        };
      }
      if (i || out.events.length) P.commitWalk(w, out);
      const assertions = i === steps.length ? [...grouped(i), ...grouped(-1)] : grouped(i);
      if (assertions.length) {
        const facts = P.facts(a, w.state);
        for (const c of assertions) {
          const result = yield* inspect(a, c, w, facts, opt);
          if (result.status !== 'pass') diff.push({ ...result, step: i, checkId: c.id });
        }
        if (diff.some((x) => x.status === 'fail')) break;
      }
      yield;
    }
    for (const c of checks)
      if (c.step > steps.length)
        diff.push({
          status: 'fail',
          step: c.step,
          checkId: c.id,
          expected: expectName(a, c),
          actual: '方案只有 ' + steps.length + ' 步',
          reason: '预期步骤已不存在'
        });
    const problem =
      diff.find((x) => x.status === 'fail') || diff.find((x) => x.status === 'unknown') || diff[0];
    const manual = w.log.some((l) => l.manual);
    if (problem) return { ...problem, diff, manual };
    if (!checks.length && !steps.length) return { status: 'unknown', reason: '请添加操作或预期结果' };
    return {
      status: 'pass',
      step: steps.length,
      manual,
      reason: steps.length + ' 个操作，' + checks.length + ' 个预期'
    };
  }
  function batchCases(a, opt = {}) {
    a = a.root || a;
    const inputs = variants(a, opt);
    const r = { total: inputs.length, completed: 0, passed: 0, rows: [], active: null };
    function* batch() {
      for (const input of inputs) {
        r.active = input;
        let result;
        try {
          result = yield* runCase(a, input, opt);
        } catch (err) {
          result = { status: 'unknown', reason: err.message };
        }
        r.rows.push({ ...input, ...result });
        if (result.status === 'pass') r.passed++;
        r.completed++;
        yield;
      }
    }
    return P.paced(r, batch, (r, reason) => {
      r.active = null;
      if (reason) for (const v of inputs.slice(r.completed)) r.rows.push({ ...v, status: 'unknown', reason });
    });
  }
  Object.assign(P, {
    batchCases,
    caseFromRun,
    caseStates,
    expectations,
    expectName,
    booleanChecks: booleans
  });
});
