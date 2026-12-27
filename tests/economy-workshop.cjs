'use strict';
const { X, blank, P, assert } = require('./support/level-model.cjs'),
  E = window.EC;
const copy = structuredClone,
  sample = E.workshop(),
  delta = E.workshopDelta();
for (const [name, fn] of [
  ['full', 'workshop'],
  ['delta', 'workshopDelta'],
  ['minimal', 'workshopMinimal']
]) {
  assert.deepEqual(require('../docs/ai/examples/operations-' + name + '.economy.json'), E[fn]());
}
function load(data, base = blank(), options = {}) {
  const before = copy(base),
    c = X.preview(base, data, options);
  assert.deepEqual(c.problems, []);
  assert.deepEqual(c.warnings, []);
  assert.deepEqual(base, before);
  return X.commitData(base, c);
}
const s = load(sample),
  d = s.economy;
const upgraded = load(sample, load(E.labSample()));
assert.equal(upgraded.economy.ecNodes.length, d.ecNodes.length);
assert.equal(E.simulate(E.scene(upgraded)).last.net, 135);
assert.equal(E.simulate(E.scene(upgraded), { outcome: 'failure' }).last.net, -100);
const simulate = (s, model, opts) => E.simulate(E.scene(s, model), opts);
const id = (k, name) => d[k].find((q) => q.name === name).id;
const stock = (name) => id('ecStocks', name),
  rule = (name) => id('ecRules', name);
const run = simulate(s);
assert.deepEqual(run.issues, []);
assert.deepEqual(
  [run.last.net, run.last.wallet, run.last.expense, run.last.time, run.last.income],
  [135, 635, 120, 70, 255]
);
assert.equal(run.outcome, 'success');
assert.equal(run.settled, id('ecEndings', '安全返港'));
assert.equal(d.ecNodes.filter((q) => q.stockId === stock('玩家钱包')).length, 3);
assert.equal(run.balances.get(stock('基地设备')), 1);
assert.equal(run.balances.get(stock('仓库零件')), 1);
assert.equal(run.balances.get(stock('随身维修包')), 1);
assert.equal(run.balances.get(stock('商人钱箱')), 1745);
assert.deepEqual(
  run.state.lots.get(stock('潜水装备')).map((a) => [a.name, a.durability, run.balances.get(a.insideId)]),
  [
    ['主瓶', 90, 85],
    ['备用瓶', 60, 60]
  ]
);
const sold = run.events.find((e) => e.name === '出售遗物');
assert.equal(sold.lines[0].total, 255);
assert.equal(run.frame(sold.index - 1).lots.get(stock('打捞背包'))[0].quality, '普通');
assert.equal(run.frame(sold.index).lots.get(stock('打捞背包')).length, 0);
assert.equal(run.events.find((e) => e.name === '检修设备').nested.at(-1).expense, 20);
assert.deepEqual(run.frame(1).balances.get(stock('玩家钱包')), 400);
assert.deepEqual(run.frame(run.last.index).balances, run.balances);
assert.equal(simulate(load(E.workshopMinimal())).last.changes[0].after, 120);
assert.deepEqual(simulate(P.normalize(s)).events, run.events);
assert.deepEqual(simulate(s).events, run.events);
assert.equal(load(sample, s), s);
const revised = load(delta, s);
assert.equal(simulate(revised).last.net, 125);
assert.equal(simulate(revised.snapshots[0].data).last.net, 135);
assert.equal(load(delta, revised), revised);
assert.deepEqual(P.normalize(revised).economy, revised.economy);
const changed = copy(s);
changed.items.find((q) => q.title === '打捞遗物').attrs.find((q) => q.key === '基础价值').value = '400';
const rerun = simulate(changed);
assert.equal(rerun.last.net, 220);
assert(rerun.events.some((e) => e.assets >= 400));
const fail = simulate(s, undefined, { outcome: 'failure' });
assert.equal(fail.last.wallet, 400);
assert.equal(fail.outcome, 'failure');
assert.equal(fail.balances.get(stock('打捞背包')), 0);
assert.equal(fail.balances.get(stock('背包废金属')), 0);
assert.equal(fail.last.time, 35);
assert.deepEqual(
  fail.events.filter((q) => q.changes.some((a) => a.stockId === stock('玩家钱包'))).map((q) => q.name),
  ['购买补给']
);
console.log('PASS salvage, return, trade, repair, manufacture, redepart, stage deltas and snapshot recovery');
for (const k of ['ecModels', 'ecStores', 'ecOffers', 'ecBins', 'ecEndings', 'ecDrops', 'ecRecipes']) {
  const doc = X.exportData(s, 'economy', { scope: k, ids: [d[k][0].id] });
  assert.equal(load(doc, s), s);
  const foreign = load(doc);
  assert.equal(load(doc, foreign), foreign);
  if (k === 'ecModels') {
    assert.equal(foreign.economy.ecModels.length, 2);
    assert.equal(simulate(foreign).last.wallet, 635);
  }
  if (k === 'ecStores') assert.equal(foreign.economy.ecPrices.length, 2);
  if (k === 'ecDrops') assert.equal(foreign.economy.ecDrops.length, 2);
}
const twin = copy(s),
  other = E.copyModel(twin.economy, d.ecModels[0].id, X.uid);
assert.equal(simulate(P.normalize(twin), other).last.wallet, 635);
const pre = X.preview(twin, delta);
for (const label of ['维修预算', '回收废金属', '回收遗物', '废金属'])
  assert(pre.conflicts.some((a) => a.label.includes(label) && a.label.includes('副本')));
const keep = load(delta, twin, { decisions: Object.fromEntries(pre.conflicts.map((a) => [a.t, 'local'])) });
assert.equal(simulate(keep, other).last.wallet, 635);
assert.throws(() => E.removeObject(twin, 'ecStores', d.ecStores[0].id), /解除/);
const store = E.duplicateObject(twin.economy, 'ecStores', d.ecStores[0].id, '分店');
const offers = twin.economy.ecOffers.filter((a) => a.storeId === store);
assert.equal(offers.length, 2);
assert.equal(twin.economy.ecPrices.filter((a) => offers.some((q) => q.id === a.offerId)).length, 2);
E.removeObject(twin, 'ecStores', store);
assert.equal(twin.economy.ecPrices.length, 2);
for (const fn of [
  (d) => (d.ecLinks[0].stockId = stock('随身氧气瓶')),
  (d) => (d.ecRules.find((q) => q.name === '检修设备').childId = d.ecModels[0].id),
  (d) => (d.ecLots[0].insideId = d.ecLots[1].insideId),
  (d) => (d.ecRules[0].failId = rule('支付维修费')),
  (d) => (d.ecDisposals[0].targetId = stock('打捞背包'))
]) {
  const bad = copy(s);
  fn(bad.economy);
  assert.throws(() => E.validate(bad));
}
console.log(
  'PASS partial exchange includes nested models and stores, shared changes protected, reference validation'
);
const tryStep = (ids, modify = () => {}, options = {}) => {
  const draft = copy(s);
  modify(draft.economy);
  E.validate(draft);
  const before = copy(draft);
  const result = simulate(draft, undefined, {
    steps: ids.map((id) => (typeof id === 'string' ? rule(id) : id)),
    ...options
  });
  assert.deepEqual(draft, before);
  return result;
};
const init = (name, n) => (d) => (d.ecStocks.find((q) => q.name === name).initial = n);
const ruleRow = (d, name) => d.ecRules.find((q) => q.name === name);
const full = tryStep(['制造维修包'], (d) => {
  init('基地设备', 0)(d);
  init('仓库钛合金', 0)(d);
  d.ecLots = d.ecLots.filter((q) => q.stockId !== stock('仓库零件'));
  init('仓库零件', 0)(d);
  d.ecStocks.find((q) => q.name === '随身维修包').capacity = 0;
  delete ruleRow(d, '制造维修包').when;
});
for (const name of ['基地设备', '仓库钛合金', '仓库零件', '随身维修包'])
  assert(full.last.reason.includes(name), full.last.reason);
assert.deepEqual(full.balances, full.initial);
assert.deepEqual(full.state.jobs, []);
const denied = tryStep(['撤离判定', '出售遗物'], (d) => {
  init('商人钱箱', 200)(d);
  init('打捞背包', 2)(d);
});
assert.equal(denied.last.status, 'failed');
assert.deepEqual(denied.initial, denied.balances);
assert.match(denied.last.reason, /商人钱箱.*55/);
const partial = tryStep(['加购氧气', '加购氧气'], (d) => {
  d.ecOffers[1].partial = true;
  ruleRow(d, '加购氧气').times = 5;
});
assert.equal(partial.events[1].quantity, 1);
assert.equal(partial.last.status, 'failed');
assert.equal(partial.last.wallet, 460);
assert.equal(partial.balances.get(stock('随身氧气瓶')), 115);
assert.equal(partial.balances.get(stock('商人钱箱')), 2040);
const fee = tryStep(['加购氧气'], (d) => {
  init('随身氧气瓶', 120)(d);
  Object.assign(ruleRow(d, '加购氧气'), { feeStockId: stock('玩家钱包'), failureFee: 5 });
});
assert.deepEqual(
  fee.events.map((e) => e.wallet),
  [500, 500, 495]
);
assert.equal(fee.last.expense, 5);
console.log(
  'PASS all missing tools, materials and output capacity reported together, partial shop and failed fees'
);
