'use strict';
const { assert, blank, P } = require('./support/level-model.cjs'),
  E = window.EC;
function design() {
  const raw = E.workshop(),
    s = blank();
  s.items = raw.items;
  for (const k of E.collections) s.economy[k] = raw[k];
  return P.normalize(s);
}
const rule = (id, kind, more = {}) => ({ id, name: id, kind, modelId: 'wreck', ...more });
const leg = (stockId, amount) => ({ stockId, amount });
const give = (stockId, amount, id = 'give', extra = {}) =>
  rule(id, 'produce', { outputs: [leg(stockId, amount)], ...extra });
const pay = (stockId, amount, id = 'pay', extra = {}) =>
  rule(id, 'consume', { inputs: [leg(stockId, amount)], ...extra });
const wait = (n, id = 'wait', more = {}) => rule(id, 'checkpoint', { duration: n, ...more });
const move = (from, to, qty, id = 'move', extra = {}) =>
  rule(id, 'transfer', { inputs: [leg(from, qty)], outputs: [leg(to, qty)], ...extra });
const craft = (recipeId, queue = false, id = 'craft') => rule(id, 'craft', { recipeId, queue });
const run = (rules, change = () => {}, opts = {}) => {
  const s = design(),
    d = s.economy;
  d.ecRules = rules;
  d.ecChannels = rules
    .filter((a) => a.kind === 'reward')
    .map((a) => ({
      id: 'rare-' + a.id,
      ruleId: a.id,
      modelId: 'wreck',
      resourceId: 'rare',
      stockId: 'museum',
      stream: 'give'
    }));
  d.ecNodes = [];
  d.ecLinks = [];
  const stock = (id) => d.ecStocks.find((a) => a.id === id);
  change(d, stock);
  E.validate(s);
  const before = structuredClone(s),
    run = E.simulate(E.scene(s), opts);
  assert.deepEqual(s, before);
  assert.deepEqual(run.frame(run.last.index).balances, run.balances);
  return run;
};
const get = (s, id) => s.balances.get(id);
{
  const r = run([give('metal', 6), give('bag', 3, 'loot')], (d) =>
    Object.assign(d.ecBins[0], { slots: 4, maxWeight: 9, maxVolume: 4, allowed: ['scrap'] })
  );
  assert.equal(r.events[1].bins[0].slots, 2);
  for (const txt of ['4 格', '3 千克', '2 升', '不允许存放'])
    assert(r.last.reason.includes(txt), r.last.reason);
  assert.equal(get(r, 'bag'), 0);
  assert.equal(get(r, 'metal'), 6);
  for (const [overflow, remaining] of [
    ['leave', 5],
    ['partial', 5],
    ['loss', 0],
    ['redirect', 0]
  ]) {
    const r = run(
      [
        move('extra', 'metal', 10, 'collect', {
          overflow,
          ...(overflow === 'redirect' ? { overflowId: 'overflow' } : {})
        })
      ],
      (d, s) => {
        d.ecBins[0].slots = 1;
        for (const key of ['extra', 'overflow']) {
          const copy = { ...s('metal'), id: key, name: key, initial: key === 'extra' ? 10 : 0 };
          delete copy.binId;
          d.ecStocks.push(copy);
        }
      }
    );
    assert.deepEqual(
      [get(r, 'extra'), get(r, 'metal'), get(r, 'overflow')],
      [remaining, 5, overflow === 'redirect' ? 5 : 0]
    );
    assert.equal(r.last.adjustments[0].amount, 5);
  }
  const slow = run([give('metal', 21), give('metal', 1, 'plus'), pay('metal', 3)]);
  assert.equal(slow.frame(1).variables.get('swim'), 1.6);
  assert.equal(slow.frame(2).variables.get('swim'), 1.6);
  assert.equal(slow.frame(3).variables.get('swim'), 2);
  const shape = run([give('bag', 1)], (d, s) => (s('bag').geometry = true));
  assert.equal(shape.last.status, 'invalid');
  assert.match(shape.last.reason, /二维摆放未验证/);
  assert.equal(get(shape, 'bag'), 0);
  const debt = run([pay('tank', 85)], (d, s) => (s('tank').deficit = 'debt'));
  assert.equal(get(debt, 'tank'), 0);
  assert.equal(debt.state.debts.get('tank'), 5);
  const resized = run([rule('remove', 'assign', { variableId: 'size', amount: 45 })], (d, s) => {
    d.ecDefinitions.push({ id: 'size', name: '可用容量', role: 'variable', value: 100, unit: '点' });
    Object.assign(s('tank'), { capacity: '[def:size]', shrink: 'redirect', spareId: 'spareAir' });
    s('spareAir').initial = 10;
  });
  assert.deepEqual([get(resized, 'tank'), get(resized, 'spareAir')], [45, 45]);
  assert.equal(resized.last.adjustments[0].amount, 35);
  const lots = run([move('museum', 'vault', 1)], (d, s) => {
    s('museum').initial = 2;
    d.ecLots.push({
      id: 'urn',
      name: '古壶',
      stockId: 'museum',
      modelId: 'wreck',
      quantity: 1,
      originName: '失事客轮',
      quality: '完好',
      paid: 35
    });
  });
  assert.equal(lots.state.lots.get('vault')[0].id, 'urn');
  assert.equal(lots.state.lots.get('vault')[0].paid, 35);
  assert.equal(lots.state.lots.get('museum').length, 1);
  const life = run(
    [give('metal', 2), give('bag', 1, 'relic'), wait(2, 'port', { stageName: '返港' })],
    (d, s) => {
      s('metal').lifetime = 'operation';
      s('bag').lifetime = 'phase';
    }
  );
  assert.deepEqual([get(life, 'bag'), get(life, 'metal')], [0, 0]);
}
console.log(
  'PASS stack, volume, mass, allowed contents, soft effects, unverified geometry, debt, gear shrink, lot transfer and lifecycle'
);
{
  const paused = run(
    [craft('recycle', true), give('metal', 3), wait(20)],
    (d, s) => (s('metal').deficit = 'pause')
  );
  assert.equal(paused.events[1].status, 'paused');
  assert.equal(paused.events[3].resume, true);
  assert.equal(get(paused, 'parts'), 3);
  assert.equal(paused.state.paused.size, 0);
  const before = [give('metal', 3), craft('recycle', true)];
  const queued = run([...before, pay('metal', 1), wait(20)]);
  assert.match(queued.events[3].reason, /已预留/);
  assert.equal(get(queued, 'parts'), 3);
  assert.equal(get(queued, 'metal'), 0);
  assert.equal(queued.last.time, 20);
  assert.equal(queued.state.reserved.size, 0);
  const cancel = rule('cancel', 'cancel', { sourceRuleId: 'craft' });
  for (const payment of ['reserve', 'start', 'staged']) {
    const r = run([...before, cancel, wait(40)], (d) =>
      Object.assign(d.ecRecipes[0], { payment, cancelRefund: 1 })
    );
    assert.deepEqual([get(r, 'metal'), get(r, 'parts'), r.state.jobs.length], [3, 1, 0]);
    const failed = run([...before, wait(40)], (d) =>
      Object.assign(d.ecRecipes[0], { chance: 0, payment, failureRefund: 1 })
    );
    assert.deepEqual([get(failed, 'metal'), get(failed, 'parts'), failed.state.jobs.length], [3, 1, 0]);
    assert(failed.events.some((q) => q.status === 'lost'));
  }
  const two = run(
    [give('metal', 6), craft('recycle', true), craft('recycle', true, 'two'), wait(25), cancel],
    (d) => (d.ecRules.at(-1).sourceRuleId = 'two')
  );
  assert.deepEqual([get(two, 'parts'), get(two, 'metal'), two.state.jobs.length], [3, 3, 0]);
  const alternative = run([craft('recycle')], (d) => {
    d.ecParts[0].alternative = '原料';
    d.ecParts.push({ ...d.ecParts[0], id: 'alternative', resourceId: 'titanium', amount: 2 });
  });
  assert.deepEqual(
    [get(alternative, 'parts'), get(alternative, 'plates'), get(alternative, 'bench')],
    [3, 2, 1]
  );
  const stalled = run(
    [
      ...before,
      give('parts', 2, 'spare'),
      wait(20),
      pay('parts', 2),
      rule('collect', 'collect', { sourceRuleId: 'craft' })
    ],
    (d, s) => (s('parts').capacity = 3)
  );
  assert(stalled.events.some((q) => q.waiting));
  assert.equal(get(stalled, 'parts'), 3);
  assert.equal(get(stalled, 'metal'), 0);
  assert.equal(stalled.state.jobs.length, 0);
}
console.log(
  'PASS queue order, alternative, reserve, deposit, failure refund, cancellation, delayed collection after full output'
);

{
  const place = rule('chest', 'reward', { dropId: 'crate', rewardStep: 'place' });
  const roll = rule('reveal', 'reward', { sourceRuleId: 'chest', rewardStep: 'roll' });
  const pick = rule('pick', 'reward', { sourceRuleId: 'chest', rewardStep: 'pick' });
  const steps = ['chest', 'reveal', 'reveal', 'pick', 'open', 'pick', 'pick'];
  const rewards = run(
    [place, roll, pick, pay('bag', 1, 'open')],
    (d, s) => {
      s('bag').capacity = 1;
      s('bag').initial = 1;
    },
    { steps }
  );
  assert.equal(rewards.events[3].status, 'skipped');
  assert.equal(rewards.events[4].status, 'failed');
  assert.deepEqual(rewards.events[4].draws, rewards.events[6].draws);
  assert.equal(rewards.last.status, 'skipped');
  assert.equal(get(rewards, 'metal'), 3);
  assert.equal(get(rewards, 'bag'), 1);
  assert.equal(rewards.state.pity.get('cargo') <= 1, true);
  const pity = run([rule('gold', 'reward', { dropId: 'cargo' })], (d) => {
    d.ecDrops[1].pity = 1;
  });
  assert.equal(pity.last.draws[0].pity, true);
  assert.equal(get(pity, 'museum'), 1);
  const all = run([rule('all', 'reward', { dropId: 'cargo' })], (d) => {
    d.ecDrops[1].draws = 5;
  });
  assert.equal(all.last.draws.length, 3);
  assert.equal(get(all, 'museum'), 1);
  assert.equal(get(all, 'charts'), 1);
  const recursive = run(
    [place, roll],
    (d) => (d.ecRewards.find((a) => a.id === 'compartment').nestedId = 'crate')
  );
  assert.equal(recursive.last.status, 'invalid');
  assert.match(recursive.last.reason, /循环/);
  const end = rule('dock', 'result', { endingId: 'return' });
  const receive = rule('receive', 'claim', { sourceRuleId: 'dock' });
  const outcome = run([give('museum', 1), end, receive], (d) => (d.ecDisposals[0].method = 'defer'), {
    steps: ['give', 'dock', 'dock', 'receive', 'receive']
  });
  assert.equal(outcome.events[3].status, 'skipped');
  assert.equal(outcome.state.lots.get('vault')[0].id, outcome.events[1].lotChanges[0][1][0].id);
  assert.equal(get(outcome, 'vault'), 1);
  assert.equal(outcome.last.status, 'skipped');
  assert.equal(outcome.frame(2).balances.get('vault'), 0);
  const still = run([give('bag', 1), wait(1)]);
  assert.equal(still.outcome, 'running');
  assert.equal(still.settled, '');
  assert.equal(still.last.net, 0);
  assert.equal(still.last.estimated, 300);
  for (const [roundAt, gain] of [
    ['unit', 27],
    ['deal', 28],
    ['round', 28],
    ['final', 28]
  ]) {
    const settlement = run([pay('wallet', 100), give('bag', 3), end], (d) => {
      Object.assign(d.ecDisposals[1], {
        method: 'sell',
        targetId: 'wallet',
        price: 9.35,
        roundAt,
        rounding: 'floor'
      });
      Object.assign(d.ecModels[0], { accounting: 'cost', cost: 100 });
    });
    assert.deepEqual(
      [settlement.last.wallet, settlement.last.expense, settlement.last.income, settlement.last.profit],
      [400 + gain, 100, gain, gain - 100]
    );
    assert.equal(get(settlement, 'bag'), 0);
  }
  const bucket = run([give('wallet', 9.35, 'coins', { roundAt: 'round', rounding: 'floor', cycles: 3 })]);
  assert.equal(bucket.last.net, 28);
}
console.log(
  'PASS fixed, conditional and weighted nested rewards, no retry reroll, shared settlement, delayed claims and four rounding stages'
);
{
  const drain = pay('tank', 1, 'drain', { trigger: 'continuous' });
  const period = give('wallet', 1, 'payday', { trigger: 'period', period: 4, runs: 3 });
  const checkpoint = wait(10, 'walk', { parallel: 'out' });
  const advance = run([drain, period, checkpoint, wait(15, 'swim', { parallel: 'out' }), wait(1, 'extra')]);
  assert.deepEqual([advance.last.time, get(advance, 'tank'), advance.last.net], [16, 64, 3]);
  assert.deepEqual(
    advance.events.filter((a) => a.id === 'payday').map((a) => a.time),
    [4, 8, 12]
  );
  const accelerated = run(
    [
      pay('tank', '[def:speed]', 'oxygen', { trigger: 'continuous' }),
      wait(10),
      rule('speedUp', 'assign', { variableId: 'speed', amount: 1.5 }),
      wait(5, 'fast')
    ],
    (d) => (d.ecDefinitions.find((a) => a.id === 'speed').role = 'variable')
  );
  assert.equal(get(accelerated, 'tank'), 62.5);
  const signal = run(
    [
      pay('tank', 7, 'need', { shortage: 'drain' }),
      give('wallet', 1, 'signal', { trigger: 'event', listen: 'air' })
    ],
    (d, s) => {
      s('tank').initial = 5;
      s('tank').onEmpty = 'air';
    }
  );
  assert.equal(signal.last.net, 1);
  assert.equal(signal.events[1].adjustments[0].amount, 2);
  const low = run([
    pay('tank', 60),
    give('wallet', 1, 'warn', {
      trigger: 'quantity',
      condition: '[stock:tank] < [def:fillQty]',
      rearm: 'again'
    }),
    give('tank', 30, 'fill'),
    pay('tank', 40, 'drain')
  ]);
  assert.equal(low.last.net, 2, JSON.stringify(low.issues));
  const priority = run([
    rule('later', 'assign', { variableId: 'swim', amount: 2, priority: 1, moment: 5, trigger: 'delay' }),
    rule('first', 'assign', { variableId: 'swim', amount: 1, priority: 5, moment: 5, trigger: 'delay' }),
    wait(6)
  ]);
  assert.equal(priority.variables.get('swim'), 2);
  assert.equal(priority.events[1].name, 'first');
  const cycle = run([give('wallet', 1, 'again', { passId: 'again' })], (d) => (d.ecModels[0].stepLimit = 20));
  assert.match(cycle.last.reason, /计算上限/);
  const branch = run([
    pay('wallet', 1000, 'pay', { failId: 'b' }),
    give('wallet', 30, 'a'),
    give('wallet', 2, 'b')
  ]);
  assert.equal(branch.last.net, 2);
  const calls = run([rule('self', 'call', { childId: 'wreck' })]);
  assert.match(calls.last.reason, /递归/);
  assert.deepEqual(calls.initial, calls.balances);
}
console.log(
  'PASS elapsed rates, parallel duration, recurring limits, depleted events, rearm, priority, branching and cycle protection'
);
