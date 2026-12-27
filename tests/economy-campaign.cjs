'use strict';
const { X, blank, P, assert } = require('./support/level-model.cjs'),
  E = window.EC;
const copy = structuredClone;
function load(data, base = blank(), opt = {}) {
  const before = copy(base),
    c = X.preview(base, data, opt);
  assert.deepEqual(c.problems, []);
  assert.deepEqual(c.warnings, []);
  assert.deepEqual(base, before);
  return X.commitData(base, c);
}
const minimal = load(E.voyageMinimal()),
  a = minimal.economy;
const execute = (s, options = {}) => E.campaign(s, s.economy.ecScenarios[0].id, options);
const three = execute(minimal);
assert.equal(three.stop.kind, 'rounds');
assert.deepEqual(
  three.rounds.map((r) => r.run.last.time),
  [10, 10, 10]
);
const tank = a.ecStocks[0].id;
assert.deepEqual(
  three.rounds.map((r) => r.run.balances.get(tank)),
  [60, 40, 20]
);
assert.equal(three.last.at, 30);
const aborted = execute(minimal, { stopAfter: 2 });
assert.equal(aborted.stop.kind, 'manual');
assert.deepEqual(
  aborted.events,
  three.events.filter((e) => e.round <= 2)
);
assert.deepEqual(execute(minimal, E.forkCommands(aborted, { stopAfter: 2 }, 1)).events, three.events);
assert.equal(three.last.round, 3);
assert.deepEqual(three.events, execute(P.normalize(minimal)).events);
assert.equal(a.ecStocks[0].initial, 80);
console.log('PASS separate game time, round and experiment, deterministic replays, design unchanged');

assert.equal(three.events.find((e) => e.breakpoint).round, 2);
for (const [suffix, fn] of [
  ['full', 'voyage'],
  ['delta', 'voyageDelta'],
  ['minimal', 'voyageMinimal']
])
  assert.deepEqual(require('../docs/ai/examples/simulation-' + suffix + '.economy.json'), E[fn]());
const sample = load(E.voyage()),
  d = sample.economy,
  sc = E.scene(sample),
  q = d.ecScenarios[0],
  base = copy(sample);
const named = (rows, name) => rows.find((a) => a.name === name).id;
const stock = (name) => named(d.ecStocks, name),
  rule = (name) => named(d.ecRules, name),
  def = (name) => named(d.ecDefinitions, name);
const steady = d.ecStrategies[0].id,
  bold = d.ecStrategies[2].id,
  air = stock('随身氧气瓶');
const [safe, normal, risky] = [steady, q.strategyId, bold].map((strategyId) =>
  execute(sample, { strategyId })
);
assert.deepEqual(
  [safe, normal, risky].map((r) => [r.stats.wallet, r.stats.seconds, r.stats.successes, r.stats.failures]),
  [
    [1310, 420, 6, 0],
    [1820, 480, 6, 0],
    [880, 460, 2, 4]
  ]
);
assert.equal(risky.events.find((e) => e.breakpoint).round, 2);
assert.deepEqual(sample, base);
for (const [i, row] of risky.rounds.entries()) {
  assert.equal(row.inputs[0].value, safe.rounds[i].inputs[0].value);
  assert.equal(row.run.state.rngState[0][1], safe.rounds[i].run.state.rngState[0][1]);
  assert.equal(row.run.initial.get(stock('玩家钱包')), i ? risky.rounds[i - 1].wallet : 500);
  assert.equal(row.run.initial.get(air), 80);
  assert.equal(row.run.variables.get(def('当前局次')), i + 1);
  assert.equal(row.run.variables.get(def('上局收益')), i ? risky.rounds[i - 1].net : 0);
}
const pos = risky.events.find((e) => e.name === '带走物品').position;
const fork = E.forkCommands(risky, { strategyId: bold }, pos, {
  name: '补氧',
  command: 'give',
  stockId: air,
  amount: 20
});
const rescue = execute(sample, fork);
assert.equal(rescue.rounds[0].outcome, 'success');
assert.equal(rescue.events[pos + 1].changes[0].after, 75);
assert.equal(risky.rounds[0].outcome, 'failure');
assert.deepEqual(rescue.events.slice(0, pos + 1), risky.events.slice(0, pos + 1));
assert.deepEqual(execute(sample, E.forkCommands(rescue, fork, pos - 1)).events, risky.events);
assert.deepEqual(execute(sample, { strategyId: bold, cutAt: pos }).last.streams, risky.events[pos].streams);
assert.deepEqual(
  E.campaignFrame(E.prepareExperiment(sample, q.id), risky, pos).balances,
  risky.rounds[0].run.frame(pos).balances
);
assert.equal(E.campaignFrame(E.prepareExperiment(sample, q.id), rescue, pos + 1).balances.get(air), 75);
assert.deepEqual(
  execute(sample, { strategyId: steady, sample: 3 }).events,
  execute(P.normalize(sample), { strategyId: steady, sample: 3 }).events
);
assert.notDeepEqual(
  execute(sample, { strategyId: steady, sample: 2 }).rounds.map((r) => r.inputs),
  safe.rounds.map((r) => r.inputs)
);
const invisible = copy(sample);
invisible.economy.ecStrategies[0].stockIds = [];
assert.match(execute(invisible, { strategyId: steady }).stop.reason, /无法看到/);
invisible.economy.ecStrategies[0].knowledge = 'all';
assert.equal(execute(invisible, { strategyId: steady }).stats.wallet, 1310);
Object.assign(invisible.economy.ecStrategies[0], {
  knowledge: 'limited',
  delay: 2,
  mistake: 1,
  stockIds: [air],
  errorRate: 0.02
});
const mistaken = execute(invisible, { strategyId: steady });
assert(mistaken.events.find((e) => e.decision?.delay === 2));
assert.equal(mistaken.rounds[0].seconds, 72);
const moved = copy(sample);
moved.economy.ecInputs.unshift({
  id: 'market',
  name: '市场采样',
  scenarioId: q.id,
  definitionId: def('维修预算'),
  distribution: 'uniform',
  low: 20,
  high: 30,
  rounding: 'round'
});
assert.deepEqual(
  execute(moved).rounds.map((r) => r.run.state.rngState),
  normal.rounds.map((r) => r.run.state.rngState)
);
for (const scope of ['ecScenarios', 'ecStrategies']) {
  const doc = X.exportData(sample, 'economy', { scope, ids: [d[scope][0].id] });
  assert.equal(load(doc, sample), sample);
  const imported = load(doc);
  assert.equal(load(doc, imported), imported);
  if (scope === 'ecScenarios') {
    assert.equal(execute(imported).stats.wallet, 1820);
    const reduced = copy(doc);
    reduced.ecWatches.length = 1;
    assert.equal(load(reduced, sample, { mode: 'replace' }).economy.ecWatches.length, 1);
    assert.equal(imported.economy.ecStrategies.length, 1);
  }
}
const delta = E.voyageDelta(),
  merged = load(delta, sample);
assert.equal(load(delta, merged), merged);
assert.equal(execute(merged).rounds.length, 8);
assert.equal(execute(merged).events.filter((e) => e.name === '首局给返程留 20 点氧气').length, 1);
console.log(
  'PASS three policies, hidden information, watchpoint, same-seed fork, frame, export dependencies, replace and delta'
);
{
  const controls = copy(minimal),
    m = controls.economy,
    plan = m.ecScenarios[0],
    id = m.ecRules[0].id;
  plan.rounds = 1;
  const question = {
    name: '绕行吗',
    id: 'ask',
    scenarioId: plan.id,
    placement: 'before',
    command: 'judge',
    cueId: id,
    ruleId: id
  };
  m.ecSteps.push(question);
  const pending = execute(controls);
  assert.equal(pending.stop.kind, 'pending');
  assert.equal(pending.last.index, 1);
  assert.equal(pending.rounds[0].completed, false);
  const answer = (value) => execute(controls, { answers: { [pending.stop.question.key]: value } });
  assert.equal(answer('yes').rounds[0].run.balances.get(tank), 40);
  assert.equal(answer('no').rounds[0].run.balances.get(tank), 60);
  assert.equal(execute(controls, { manual: 'split' }).stop.kind, 'split');
  assert.equal(execute(controls, { manual: 'default' }).stop.kind, 'unverified');
  question.defaultAnswer = 'yes';
  question.chance = 0;
  assert.equal(execute(controls, { manual: 'default' }).last.time, 20);
  assert.equal(execute(controls, { manual: 'random' }).last.time, 10);
  m.ecSteps = [];
  plan.rounds = 5;
  plan.timeLimit = 25;
  const timeout = execute(controls);
  assert.equal(timeout.stop.kind, 'time');
  assert.equal(timeout.last.at, 25);
  assert.equal(timeout.rounds.length, 3);
  assert.equal(timeout.rounds.at(-1).run.balances.get(tank), 40);
  delete plan.timeLimit;
  Object.assign(plan, { requiredAmount: 50, requiredStockId: tank });
  const lack = execute(controls);
  assert.equal(lack.rounds.length, 2);
  assert.equal(lack.stop.kind, 'shortage');
  plan.closedSources = true;
  assert.equal(execute(controls).stop.kind, 'deadlock');
  m.ecRules.push({
    id: 'gift',
    name: '备用氧气',
    modelId: plan.targetModelId,
    kind: 'produce',
    trigger: 'manual',
    outputs: [{ stockId: tank, amount: 10 }]
  });
  plan.recoveryIds = ['gift'];
  assert.equal(execute(controls).stop.kind, 'recoverable');
  plan.recoveryIds = [];
  assert.equal(execute(controls).stop.kind, 'shortage');
}
console.log(
  'PASS explicit answers, random and waiting decisions, clock cut, insufficient cash, recovery and proved dead end'
);

{
  const { ship, L } = require('./support/level-model.cjs');
  const level = ship(),
    ld = level.levelDesign,
    test = ld.cases[0],
    run = L.consume(L.simulate(level, test, test.seeds[0])).run;
  const f = copy(minimal);
  f.levelDesign = ld;
  f.items.push(...level.items);
  ld.runs.push(run);
  const data = f.economy,
    plan = data.ecScenarios[0],
    modelId = plan.targetModelId,
    scenarioId = plan.id;
  data.ecStocks[0].initial = 120;
  plan.rounds = 1;
  plan.routeRunId = run.id;
  data.ecRules.push(
    {
      id: 'continuous',
      name: '持续耗氧',
      trigger: 'continuous',
      kind: 'consume',
      modelId,
      inputs: [{ stockId: tank, amount: 1 }]
    },
    {
      id: 'collect',
      name: '拾取',
      modelId,
      order: 1,
      kind: 'produce',
      outputs: [{ stockId: 'bag', amount: 4 }]
    },
    { id: 'escape', name: '返港判定', modelId, order: 2, kind: 'exit' }
  );
  data.ecStocks.push({ id: 'bag', name: '背包', modelId, initial: 0, resourceId: 'relic' });
  data.ecResources.push({
    id: 'relic',
    unit: '件',
    capsuleId: ld.objects.find((r) => r.id === run.result.items[0].id)?.capsuleId || level.items[0].id
  });
  const m = (id, metric, ruleId, extra = {}) => ({ id, metric, ruleId, scenarioId, ...extra });
  data.ecRoutes = [
    m('t', 'duration', data.ecRules[0].id),
    m('air', 'resource', data.ecRules[0].id, { stockId: tank, key: '氧气', insteadIds: ['continuous'] }),
    m('item', 'item', 'collect', { key: '遗物宝箱', stockId: 'bag' }),
    m('end', 'exit', 'escape')
  ];
  const assertRoute = (r, delta) => {
    assert.equal(r.stop.kind, 'rounds', r.stop.reason);
    const row = r.rounds[0];
    assert(Math.abs(row.run.balances.get(tank) - (84.86940842 - delta)) < 1e-7);
    assert.equal(row.run.balances.get('bag'), 1);
    assert.equal(row.outcome, 'success');
    assert.equal(row.run.events.filter((e) => e.changes.some((c) => c.stockId === tank)).length, 1);
    assert(Math.abs(row.seconds - (35.13059158 + delta)) < 1e-7);
  };
  assertRoute(execute(f), 0);
  ld.journeys[0].steps.unshift({ id: 'waitForWater', type: 'wait', seconds: 2 });
  assertRoute(execute(f), 0);
  delete plan.routeRunId;
  plan.routeCaseId = test.id;
  assertRoute(execute(f), 2);
  data.ecRoutes.push({ ...data.ecRoutes[1], id: 'extra' });
  assert.match(execute(f).stop.reason, /重复计入/);
  data.ecRoutes.pop();
  plan.routeCaseId = 'missing';
  assert.equal(execute(f).stop.kind, 'unverified');
}
console.log(
  'PASS real level history frozen, live route re-run, exact uptake, duplicate costs blocked and missing input unverified'
);
{
  const f = copy(minimal),
    m = f.economy,
    q = m.ecScenarios[0],
    modelId = q.targetModelId;
  const consume = m.ecRules[0];
  consume.trigger = 'manual';
  m.ecStocks[0].initial = 80;
  const step = (id, command, order, extra) => ({
    id,
    scenarioId: q.id,
    order,
    placement: 'script',
    name: id,
    command,
    ...extra
  });
  const rid = m.ecResources[0].id;
  m.ecRecipes = [{ id: 'craft', name: '氧气过滤', duration: 15, payment: 'reserve' }];
  m.ecParts = [
    { id: 'a', recipeId: 'craft', side: 'take', resourceId: rid, amount: 10 },
    { id: 'b', recipeId: 'craft', side: 'give', resourceId: rid, amount: 15 }
  ];
  m.ecRules.push(
    { id: 'work', modelId, name: '开始过滤', kind: 'craft', recipeId: 'craft', queue: true },
    { id: 'cancel', modelId, name: '取消过滤', kind: 'cancel', sourceRuleId: 'work', trigger: 'manual' },
    {
      id: 'timer',
      modelId,
      name: '延迟送气',
      kind: 'produce',
      trigger: 'delay',
      moment: 28,
      carryTimer: true,
      outputs: [{ stockId: tank, amount: 2 }]
    }
  );
  q.program = 'steps';
  q.rounds = 3;
  m.ecSteps = [
    step('start', 'perform', 1, { ruleId: 'work', round: 1 }),
    step('time', 'wait', 2, { amount: 10 })
  ];
  const jobs = execute(P.normalize(f));
  assert.equal(jobs.stop.kind, 'rounds', jobs.stop.reason);
  assert.deepEqual(
    jobs.rounds.map((a) => a.run.balances.get(tank)),
    [80, 85, 87]
  );
  assert.deepEqual(jobs.rounds[1].run.events[0].reserved, [[tank, 10]]);
  assert.equal(jobs.events.find((e) => e.kind === 'collect').at, 15);
  assert.equal(jobs.events.find((e) => e.name === '延迟送气').at, 28);
  const paused = E.forkCommands(jobs, {}, 1, { command: 'hold', name: '暂停生产' });
  const wait = execute(f, paused);
  assert(!wait.events.some((e) => e.kind === 'collect'));
  const resume = E.forkCommands(wait, paused, wait.rounds[1].from, { command: 'resume', name: '恢复生产' });
  assert.equal(execute(f, resume).events.find((e) => e.kind === 'collect').at, 25);
  const cancelled = execute(
    f,
    E.forkCommands(jobs, {}, 1, { command: 'perform', name: '终止订单', ruleId: 'cancel' })
  );
  assert.equal(cancelled.rounds[2].run.balances.get(tank), 82);
  assert(!cancelled.events.some((e) => e.kind === 'collect'));
  assert(!cancelled.rounds[1].run.events[0].jobs?.length);
  const rewind = E.forkCommands(jobs, {}, 0, { command: 'stop', name: '订单前停止' });
  assert.equal(execute(f, rewind).last.jobs, undefined);
  delete m.ecStocks[0].lifetime;
  assert.match(execute(f).stop.reason, /预留/);
}
console.log(
  'PASS cross-round queue, held materials, delayed delivery, rewind, paused factory and cancellation do not create phantom jobs'
);
{
  const c = E.context(sc);
  const draw = (distribution, u, args) => E.sampleValue(c, { distribution, ...args }, u);
  assert.equal(draw('fixed', 0.1, { amount: 45 }), 45);
  assert.equal(draw('uniform', 0.25, { low: 10, high: 18 }), 12);
  assert(Math.abs(draw('normal', 0.975, { amount: 20, deviation: 5 }) - 29.79982) < 1e-4);
  assert.equal(draw('normal', 0.975, { amount: 20, deviation: 5, high: 25 }), 25);
  assert.equal(draw('triangle', 0.5, { low: 10, amount: 20, high: 30 }), 20);
  assert.equal(draw('weighted', 0.75, { samples: '2:1，4:4' }), 4);
  assert.equal(draw('empirical', 0.5, { samples: '1 2 2 3' }), 2);
  const f = copy(sample);
  f.economy.ecInputs[0].correlation = 'ocean';
  f.economy.ecInputs.push({
    name: '额外耗时',
    scenarioId: q.id,
    id: 'another',
    definitionId: def('再探索时长'),
    distribution: 'uniform',
    low: 15,
    high: 20,
    correlation: 'ocean',
    reverse: true
  });
  for (const r of execute(P.normalize(f)).rounds)
    assert.equal(r.inputs[0].quantile + r.inputs[2].quantile, 1);
  const t = copy(minimal),
    data = t.economy,
    plan = data.ecScenarios[0];
  data.ecRules[0].duration = 10;
  data.ecRules[0].priority = 5;
  plan.rounds = 1;
  data.ecRules.push({
    id: 'at10',
    name: '送氧',
    kind: 'produce',
    trigger: 'delay',
    moment: 10,
    modelId: plan.targetModelId,
    outputs: [{ stockId: tank, amount: 3 }]
  });
  const r = execute(t);
  assert.deepEqual(
    r.events.slice(1).map((e) => e.name),
    ['探索 10 秒', '送氧']
  );
  assert.equal(r.last.sameTime[0].earlier, 1);
  data.ecRules[1].priority = 6;
  assert.deepEqual(
    execute(t)
      .events.slice(1)
      .map((e) => e.name),
    ['送氧', '探索 10 秒']
  );
}
console.log(
  'PASS analytical quantiles, correlated variables, independent streams, priority, simultaneous writes and stable ordering'
);

{
  const f = copy(minimal),
    d = f.economy,
    plan = d.ecScenarios[0],
    modelId = plan.targetModelId,
    scenarioId = plan.id;
  d.ecCurves.push({
    id: 'cdf',
    name: '氧气补充量分位数',
    origin: 'formula',
    formula: '[x] ^ 2 * 80',
    lower: 0,
    upper: 1,
    unit: '点'
  });
  assert.equal(
    E.sampleValue(E.context(E.scene(f)), { distribution: 'curve', curveId: 'cdf' }, 0.5, '点'),
    20
  );
  const id = d.ecRules[0].id;
  d.ecSteps.push({
    id: 'early',
    name: '首局暂时不消耗',
    scenarioId,
    command: 'skip',
    placement: 'before',
    cueId: id,
    round: 1
  });
  d.ecRules.push({
    id: 'safety',
    name: '后备氧气',
    modelId,
    trigger: 'event',
    listen: '复位',
    kind: 'produce',
    outputs: [{ stockId: tank, amount: 10 }]
  });
  d.ecSteps.push({
    id: 'alert',
    name: '通知补气',
    scenarioId,
    command: 'signal',
    placement: 'after',
    cueId: id,
    signal: '复位',
    round: 2
  });
  const z = execute(P.normalize(f));
  assert.deepEqual(
    z.rounds.map((a) => a.run.balances.get(tank)),
    [80, 70, 50]
  );
  plan.stopIf = '[stock:' + tank + '] < [stock:' + tank + '] * 1.1';
  assert.equal(execute(f).stop.kind, 'target');
  delete plan.stopIf;
  plan.maxSteps = 2;
  assert.equal(execute(f).stop.kind, 'limit');
  const blocked = copy(f);
  blocked.economy.ecSteps[0].cueId = 'missing';
  assert.throws(() => P.normalize(blocked), /找不到/);
}
{
  const f = copy(minimal),
    m = f.economy,
    q = m.ecScenarios[0],
    mid = q.targetModelId;
  q.rounds = 2;
  Object.assign(m.ecRules[0], { trigger: 'manual', enabled: false });
  m.ecSteps = [
    {
      id: 'force',
      scenarioId: q.id,
      name: '强制尝试',
      command: 'force',
      placement: 'script',
      ruleId: m.ecRules[0].id
    }
  ];
  q.program = 'steps';
  assert.deepEqual(
    execute(P.normalize(f)).rounds.map((a) => a.run.balances.get(tank)),
    [60, 40]
  );
  m.ecRules.push({ id: 'cycle', modelId: mid, name: '无限循环', kind: 'checkpoint', passId: 'cycle' });
  q.program = 'model';
  m.ecSteps = [];
  m.ecModels[0].stepLimit = 25;
  assert.equal(execute(f).stop.kind, 'loop');
}
console.log(
  'PASS custom quantile curve, skipped steps, signals, forced attempt, goal, missing references and loop guard'
);
