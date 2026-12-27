'use strict';
const { X, P, blank, assert } = require('./support/level-model.cjs'),
  E = window.EC;
const load = (doc, s = blank(), opt = {}) => {
  const c = X.preview(s, doc, opt);
  assert.deepEqual(c.problems, []);
  assert.deepEqual(c.warnings, []);
  return X.commitData(s, c);
};
const oxygen = load(E.voyageMinimal()),
  tank = oxygen.economy.ecStocks[0].id;
const spec = { name: '四次独立准备', scenarioId: oxygen.economy.ecScenarios[0].id, stockId: tank, runs: 4 };
const original = structuredClone(oxygen);
const four = E.experiments(oxygen, spec);
assert.deepEqual(
  four.rows.map((r) => [r.sample, r.rounds, r.balance]),
  [
    [1, 3, 20],
    [2, 3, 20],
    [3, 3, 20],
    [4, 3, 20]
  ]
);
assert.equal(four.summary.rounds, 12);
assert.equal(four.summary.valid, 4);
assert.deepEqual(oxygen, original);
console.log('PASS every experiment starts anew, while its three rounds share one oxygen tank');

const short = structuredClone(oxygen),
  q = short.economy.ecScenarios[0];
Object.assign(q, { requiredAmount: 50, requiredStockId: tank, closedSources: true });
const early = E.experiments(short, spec);
assert.equal(early.summary.rounds, 8);
assert.deepEqual(
  E.trend(early.rows, 'balance', 3).map((p) => [p.round, p.count, p.mean, p.retained]),
  [
    [1, 4, 60, 1],
    [2, 4, 40, 1],
    [3, 0, null, 0]
  ]
);
assert.equal(early.summary.risk.mean, 1);
assert(Math.abs(early.summary.risk.lower - 0.510109) < 0.00001);
assert.equal(early.summary.risk.upper, 1);
q.closedSources = false;
const scarce = E.experiments(short, spec);
assert.equal(scarce.summary.risk.mean, 0);
assert.equal(scarce.summary.stops.shortage, 4);
q.maxSteps = 1;
const pending = E.experiments(short, spec);
assert.equal(pending.summary.valid, 0);
assert.equal(pending.summary.incomplete, 4);
assert.equal(pending.summary.risk.mean, null);
assert.equal(pending.summary.risk.upper, null);
assert.equal(pending.summary.rounds, 0);
assert.equal(pending.rows[0].stop, 'limit');
console.log(
  'PASS no zero-filled tail, explicit survivor denominator, unknown stops excluded, Wilson interval at both endpoints'
);

{
  const m = E.distribution([2, 4, 4, 4, 5, 5, 7, 9, null, undefined, NaN]);
  assert.deepEqual(
    [m.count, m.min, m.p10, m.p25, m.p50, m.mean, m.p75, m.p90, m.p95, m.max],
    [8, 2, 3.4, 4, 4.5, 5, 5.5, 7.6, 8.3, 9]
  );
  assert(Math.abs(m.deviation - Math.sqrt(32 / 7)) < 1e-8);
  assert.equal(E.distribution([0]).deviation, null);
  assert.equal(E.distribution([]).mean, null);
  const p = E.proportion(50, 100);
  assert(Math.abs(p.lower - 0.40383153) < 1e-7 && Math.abs(p.upper - 0.59616847) < 1e-7);
}
const game = load(E.voyage()),
  d = game.economy,
  trip = d.ecScenarios[0],
  find = (k, name) => d[k].find((r) => r.name === name).id;
const job = {
  name: '沉船经营',
  scenarioId: trip.id,
  strategyId: find('ecStrategies', '激进'),
  stockId: find('ecStocks', '随身氧气瓶'),
  runs: 1
};
const risky = E.experiments(game, job),
  one = risky.rows[0];
assert.deepEqual(
  [one.wallet, one.rounds, one.income, one.expense, one.profit, one.seconds],
  [880, 6, 1020, 640, 380, 460]
);
assert.deepEqual([one.minimum, one.peak, one.balance, one.consumed, one.loot], [55, 120, 55, 390, 3600]);
assert.equal(one.lossRate, 4 / 6);
assert.equal(one.exitRate, 2 / 6);
assert.equal(one.longestFailure, 2);
assert.equal(risky.summary.exitRate.mean, 2 / 6);
assert.equal(risky.summary.exitRate.count, 1);
assert.equal(E.trend(risky.rows, 'profit', 6)[5].mean, 380);
console.log('PASS interpolated quantiles, sample deviation, per-experiment escape rate and stock extremes');

{
  const base = find('ecStocks', '基地储气罐'),
    wallet = find('ecStocks', '玩家钱包');
  const sc = E.scene(game, trip.targetModelId);
  const r = E.campaign(game, trip.id, { rounds: 1 }).rounds[0].run;
  const totals = (a) => [a.initial, a.income, a.expense, a.internal, a.final];
  assert.deepEqual(totals(E.statement(sc, r, [job.stockId])), [80, 40, 35, 0, 85]);
  const whole = E.statement(sc, r, [base, job.stockId]);
  assert.deepEqual(totals(whole), [580, 0, 35, 40, 545]);
  assert.equal(whole.lines.find((a) => a.kind === 'internal').to, job.stockId);
  assert.deepEqual(totals(E.statement(sc, r, [wallet])), [500, 255, 120, 0, 635]);
  assert.throws(() => E.statement(sc, r, [wallet, base]), /同一种资源/);
  const t = E.experiments(game, { ...job, accountIds: [base, job.stockId], rounds: 2 }).rows[0].statement;
  assert.deepEqual([t.initial, t.internal, t.expense, t.reset, t.final], [580, 80, 130, 65, 515]);
  assert.equal(t.lines.find((a) => a.name === '在舱底继续探索').amount, 60);
}
console.log(
  'PASS one tank or two, accumulated stock, internal transfers, reset deltas and mixed unit protection'
);

{
  const s = structuredClone(oxygen),
    d = s.economy,
    id = spec.scenarioId;
  Object.assign(d.ecScenarios[0], { rounds: 1 });
  d.ecRules.push({
    id: 'exit',
    name: '撤离',
    modelId: d.ecScenarios[0].targetModelId,
    kind: 'exit',
    order: 99
  });
  d.ecInputs.push({
    id: 'chance',
    scenarioId: id,
    name: '通航',
    distribution: 'fixed',
    exitChance: true,
    amount: 0.25
  });
  const spec1 = { ...spec, runs: 4000, seed: 'quarter' };
  const out = E.experiments(s, spec1),
    e = E.estimate(out.rows, 'exitSuccess');
  assert.equal(e.count, 4000);
  assert(Math.abs(e.mean - 0.25) < 0.025);
  assert(e.lower < 0.25 && e.upper > 0.25);
  assert.deepEqual(E.experiments(s, { ...spec1, runs: 1, firstSample: 236 }).rows[0], out.rows[235]);
  const test = {
    name: '撤离实验至少两成',
    kind: 'statistical',
    metric: 'exitSuccess',
    compare: 'ge',
    target: 0.2,
    required: 4000,
    error: 0.025
  };
  assert.equal(E.verifyExperiment(test, out.rows).status, 'passed');
  assert.equal(E.verifyExperiment({ ...test, target: 0.3 }, out.rows).status, 'failed');
  assert.equal(E.verifyExperiment({ ...test, target: 0.25 }, out.rows).status, 'unverified');
  assert.equal(E.verifyExperiment({ ...test, error: 0.001 }, out.rows).status, 'unverified');
  assert.equal(E.verifyExperiment(test, out.rows.slice(0, 3999)).status, 'unverified');
  assert.equal(
    E.verifyExperiment({ ...test, kind: 'fixed', metric: 'balance', target: 60 }, out.rows).status,
    'unverified'
  );
  assert.equal(
    E.verifyExperiment(
      { ...test, kind: 'seeded', sample: 236, metric: 'balance', target: 60, compare: 'eq' },
      out.rows
    ).status,
    'passed'
  );
  assert.equal(E.verifyExperiment({ ...test, kind: 'seeded', sample: 4001 }, out.rows).status, 'unverified');
  assert.equal(
    E.verifyExperiment({ ...test, kind: 'fixed', metric: 'balance', target: 20, compare: 'eq' }, four.rows)
      .status,
    'passed'
  );
  console.log(
    'PASS theoretical 25% and repeated seed, observed ' +
      e.hits +
      ' of 4000, insufficient evidence stays unverified'
  );
}

{
  const f = structuredClone(oxygen),
    d = f.economy;
  d.ecRules[0].inputs[0].amount = 81;
  const rejected = E.experiments(f, { ...spec, runs: 1, rounds: 1 }).rows[0];
  assert.equal(rejected.balance, 80);
  assert.equal(rejected.shortfall, 1);
  assert.equal(rejected.incidents[0].position, 1);
  assert.equal(rejected.incidents[0].ruleId, d.ecRules[0].id);
  assert.equal(rejected.consumed, 0);
  d.ecRules[0].inputs[0].amount = 20;
  d.ecDefinitions.push({ id: 'reserve', name: '安全余量', unit: '点', role: 'parameter', value: 40 });
  Object.assign(d.ecScenarios[0], { stopIf: '[stock:' + tank + '] <= [def:reserve]' });
  const ended = E.experiments(f, { ...spec, runs: 1 }).rows[0];
  assert.equal(ended.goalRounds, 2);
  assert.equal(ended.goalSeconds, 20);
  assert.equal(ended.goal, 1);
  assert.equal(ended.goalCost, 0);
  const waiting = structuredClone(f);
  waiting.economy.ecSteps.push({
    id: 'need',
    name: '通过吗',
    scenarioId: spec.scenarioId,
    command: 'judge',
    placement: 'before',
    cueId: d.ecRules[0].id,
    defaultAnswer: 'yes'
  });
  const preview = E.batchPreview(waiting, spec);
  assert.equal(preview.maxRounds, 12);
  assert.match(preview.warnings.join(' '), /通过吗/);
  assert.equal(E.experiments(waiting, spec).summary.valid, 0);
  assert.equal(E.experiments(waiting, { ...spec, manual: 'default' }).summary.valid, 4);
}
console.log(
  'PASS exact shortage for rejected debits, first goal time, preflight warning, no credit for unanswered choices'
);

{
  const f = load(E.fleet()),
    d = f.economy;
  const spec = d.ecBatches[0],
    fixed = d.ecCases.find((a) => a.kind === 'seeded');
  assert.equal(spec.runs, 1000);
  assert.equal(spec.rounds, 30);
  assert.equal(E.batchPreview(f, spec).maxRounds, 30000);
  const trial = E.experiments(f, E.caseSpec(spec, fixed));
  assert.equal(trial.rows.length, 1);
  assert.equal(E.verifyExperiment(fixed, trial.rows).status, 'passed');
  for (const k of ['ecBatches', 'ecCases']) {
    const part = X.exportData(f, 'economy', { scope: k, ids: [d[k][0].id] });
    const copy = load(part);
    assert.equal(copy.economy.ecBatches.length, 1);
    if (k === 'ecCases') assert.equal(copy.economy.ecCases.length, 1);
    assert.equal(load(part, copy), copy);
  }
  const changed = load(E.fleetDelta(), f);
  assert.equal(load(E.fleetDelta(), changed), changed);
  assert.equal(changed.economy.ecBatches[0].runs, 2000);
  assert.equal(changed.economy.ecCases.find((a) => a.kind === 'statistical').required, 2000);
  const bad = structuredClone(f);
  bad.economy.ecBatches[0].runs = 0;
  assert.throws(() => P.normalize(bad), /独立实验/);
  assert.throws(() => E.removeObject(f, 'ecScenarios', spec.scenarioId), /独立实验/);
  const mini = load(E.fleetMinimal());
  assert.equal(E.experiments(mini, mini.economy.ecBatches[0]).summary.total, 4);
}
console.log(
  'PASS experiment and test scopes, local dependencies, repeated import, batch delta and seed case'
);

{
  const f = load(E.fleet()),
    d = f.economy,
    b = d.ecBatches;
  const sealed = E.experiments(f, b[1]);
  assert.deepEqual(sealed.summary.stops, { deadlock: 502, rounds: 498 });
  assert.equal(
    E.verifyExperiment(
      d.ecCases.find((x) => x.batchId === b[1].id),
      sealed.rows
    ).status,
    'passed'
  );
  const loop = E.experiments(f, b[2]),
    test = d.ecCases.find((x) => x.batchId === b[2].id);
  assert.equal(E.verifyExperiment(test, loop.rows).status, 'failed');
  assert.equal(loop.rows[0].balance, 3);
  const audit = () => E.economicChecks(f, b[2], loop.rows);
  const gain = audit().find((a) => a.code === 'arbitrage');
  assert.equal(gain.certainty, 'proven');
  assert.equal(gain.path.length, 2);
  assert.equal(gain.delta, 1);
  const get = (name) => d.ecRules.find((r) => r.name === name);
  const second = get('分解出两件废钢');
  b[2].acceptedIds = [second.id];
  assert(audit().find((a) => a.code === 'arbitrage').accepted);
  second.outputs[0].amount = 1;
  assert.equal(
    audit().some((a) => a.code === 'arbitrage'),
    false
  );
  second.outputs[0].amount = 2;
  const scrap = d.ecStocks.find((a) => a.name === '回收废钢');
  scrap.capacity = 10;
  assert.equal(
    audit().some((a) => a.code === 'arbitrage' && a.certainty === 'proven'),
    false
  );
  delete scrap.capacity;
  second.enabled = false;
  assert.equal(
    audit().some((a) => a.code === 'arbitrage'),
    false
  );
  const stock = d.ecStocks.find((a) => a.name === '回收零件');
  d.ecRules.push({
    id: 'free',
    name: '无限领零件',
    modelId: stock.modelId,
    kind: 'produce',
    outputs: [{ stockId: stock.id, amount: 1 }],
    trigger: 'manual'
  });
  assert(audit().some((a) => a.code === 'free' && a.certainty === 'proven'));
  stock.initial = -2;
  assert(audit().some((a) => a.code === 'negative'));
  assert(
    E.economicChecks(f, b[1], sealed.rows).some((a) => a.code === 'deadlock' && a.count === 502 && a.sample)
  );
  const air = E.economicChecks(f, b[0], E.experiments(f, { ...b[0], runs: 3 }).rows);
  assert(air.some((a) => a.code === 'low' && a.position != null && a.ruleId));
}
console.log(
  'PASS closed funds and depletion, profitable and neutral cycles, caps, accepted risk, unlimited producer, negative balance and live stock warnings'
);

{
  const sample = load(E.fleet()),
    e = sample.economy,
    batch = e.ecBatches[2];
  const [press, recycle] = e.ecRules.filter((a) => a.modelId === e.ecScenarios[2].targetModelId);
  const [a, b] = e.ecStocks.filter((a) => a.modelId === press.modelId);
  const issues = () =>
    E.economicChecks(P.normalize(structuredClone(sample)), batch).filter((a) => a.code === 'arbitrage');
  for (const [rule, take, give, qty] of [
    [press, a, b, 1],
    [recycle, b, a, 2]
  ]) {
    const id = (rule.recipeId = 'recipe' + rule.id);
    rule.kind = 'craft';
    delete rule.inputs;
    delete rule.outputs;
    e.ecRecipes.push({ id, name: rule.name, payment: 'start', duration: 0 });
    e.ecParts.push(
      { id: id + 'in', recipeId: id, resourceId: take.resourceId, side: 'take', amount: 1 },
      { id: id + 'out', recipeId: id, resourceId: give.resourceId, side: 'give', amount: qty }
    );
  }
  assert(issues().length, 'repeating recipes generate material');
  e.ecParts.at(-1).amount = 1;
  assert(!issues().length);
  a.initial = 10;
  e.ecStores.push({ id: 'market', name: '回收处' });
  for (const [rule, direction, price] of [
    [press, 'buy', 5],
    [recycle, 'sell', 6]
  ]) {
    const id = (rule.offerId = 'offer' + rule.id);
    rule.kind = 'shop';
    delete rule.recipeId;
    e.ecOffers.push({ id, storeId: 'market', name: rule.name, resourceId: b.resourceId, direction });
    e.ecPrices.push({ id: id + 'price', offerId: id, resourceId: a.resourceId, price });
  }
  assert.equal(issues()[0].delta, 1);
  e.ecPrices.at(-1).fixedFee = 1;
  assert(!issues().length);
  e.ecPrices.at(-1).fixedFee = 0;
  e.ecOffers.at(-1).limit = 1;
  assert(!issues().some((q) => q.certainty === 'proven'));
}
console.log(
  'PASS actual recipe and shop execution detects production and resale profit, accounting for fee and limit'
);
