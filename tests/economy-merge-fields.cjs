'use strict';
const { X, P, blank, assert } = require('./support/level-model.cjs'),
  E = window.EC,
  { token } = E;
const seed = {
  ...X.defaults,
  workspace: 'economy',
  source: 'workshop',
  ecDefinitions: [
    ...['采购价', '修复价', '清洁费', '手续费'].map((name, i) => ({
      id: 'p' + i,
      name,
      value: [12, 15, 2, 1][i]
    })),
    { id: 'total', name: '合计', formula: '[def:p0] + [def:p1]' }
  ]
};
const patch = (r) => ({ ...X.defaults, workspace: 'economy', source: seed.source, mode: 'delta', ...r });
const ok = (s, file, opts = {}) => {
  const p = X.preview(s, file, opts);
  assert.deepEqual(p.problems, []);
  return p;
};
const base = blank(),
  s = X.commitData(base, ok(base, seed)),
  defs = s.economy.ecDefinitions;
const def = (i) => '[def:' + defs[i].id + ']';
const formula = (s) => s.economy.ecDefinitions[4].formula;
const update = (expr) => patch({ ecDefinitions: [{ id: 'total', formula: expr }] });
const own = structuredClone(s);
own.economy.ecDefinitions[4].formula = def(0) + ' + ' + def(1) + ' * 2';
const remote = update('[def:p2] + [def:p1]');
const merged = ok(own, remote).result;
assert.equal(formula(merged), def(2) + ' + ' + def(1) + ' * 2');
assert.equal(E.context(E.scene(merged)).resolve('def:' + defs[4].id).value, 32);
assert.equal(ok(merged, remote).changed, false);
const different = structuredClone(s);
different.economy.ecDefinitions[4].formula = def(0) + ' + ' + def(3);
assert.equal(formula(ok(different, remote).result), def(2) + ' + ' + def(3));
const clash = update('[def:p2] - [def:p1]'),
  review = X.preview(own, clash);
assert.equal(review.conflicts.length, 1);
assert.match(review.conflicts[0].label, /表达式/);
for (const which of ['local', 'remote']) {
  const chosen = ok(own, clash, { decisions: { [review.conflicts[0].t]: which } }).result;
  assert.equal(
    formula(chosen),
    which === 'local' ? def(2) + ' + ' + def(1) + ' * 2' : def(2) + ' - ' + def(1)
  );
  assert.equal(ok(chosen, clash).changed, false);
}
const extra = update('[def:p0] + [def:p1] + [def:p2]');
assert.equal(X.preview(own, extra).conflicts.length, 1);
const mine = structuredClone(s);
mine.economy.ecDefinitions[4].formula = def(3) + ' + ' + def(1);
assert.match(X.preview(mine, remote).conflicts[0].label, /第 1 处引用/);
assert.equal(formula(s), def(0) + ' + ' + def(1));
console.log(
  'PASS independent expression and stable reference edits, conservative shape change, conflict selection and repeat'
);

const demo = E.searchSample(),
  filled = X.commitData(base, ok(base, demo)),
  d = filled.economy;
const rate = d.ecDefinitions.find((x) => x.name === '回收率'),
  hard = d.ecPlans[0],
  ordinary = d.ecPlans[1];
const changed = X.exportData(filled, 'economy', { scope: 'ecPlans', ids: [hard.id] });
changed.ecDefinitions.find((r) => r.id === rate.id).value = 84;
const selected = X.preview(filled, changed);
assert.equal(selected.conflicts.length, 1);
const impact = selected.conflicts[0];
assert.match(impact.label, /经济模型/);
assert.match(impact.overrideLabel, /数值方案/);
assert(impact.split);
const decide = (input, result, action) =>
  ok(filled, input, { decisions: { [result.conflicts[0].t]: action } }).result;
const value = (s, id) => E.context(E.scene(s, null, id)).resolve('def:' + rate.id).value;
const only = decide(changed, selected, 'override');
assert.equal(value(only, hard.id), 84);
assert.equal(value(only, ordinary.id), value(filled, ordinary.id));
assert.equal(value(only), 85);
assert.equal(value(filled, hard.id), 75);
assert.equal(ok(only, changed).changed, false);
const whole = decide(changed, selected, 'remote');
assert.equal(value(whole), 84);
assert.equal(value(whole, hard.id), 75);
const fork = ok(filled, changed, { matches: { [impact.split]: '@new' } }).result;
const clone = fork.economy.ecDefinitions.find((r) => r.id !== rate.id && r.name === rate.name);
assert.equal(clone.value, 84);
assert.equal(fork.economy.ecAdjustments.find((x) => x.planId === hard.id).definitionId, clone.id);
assert.equal(fork.economy.ecAdjustments.find((x) => x.planId === ordinary.id).definitionId, rate.id);
assert.equal(ok(fork, changed).changed, false);
console.log(
  'PASS shared base retained or updated, plan-local adjustment and fork limited to the selected plan'
);

const parent = d.ecModels[0],
  station = d.ecModels[1];
const delivery = X.exportData(filled, 'economy', { scope: 'ecModels', ids: [parent.id] });
assert.deepEqual(delivery.ecTargets, [parent.id]);
const other = structuredClone(filled);
other.economy.ecRules.push({
  id: 'outside',
  modelId: station.id,
  name: '另一处维修台的内容',
  order: 300,
  kind: 'consume',
  draft: true
});
other.economy.ecRules.push({
  id: 'inside',
  modelId: parent.id,
  name: '当前模型的旧内容',
  order: 310,
  kind: 'consume',
  draft: true
});
const replace = ok(other, delivery, { mode: 'replace' });
assert(replace.result.economy.ecRules.some((r) => r.id === 'outside'));
assert(!replace.result.economy.ecRules.some((r) => r.id === 'inside'));
assert.throws(
  () => X.preview(filled, { ...delivery, ecTargets: ['outside'] }, { mode: 'replace' }),
  /替换目标/
);
const scoped = structuredClone(filled);
scoped.snapshots = [{ id: 'before', data: filled }];
scoped.economy.ecDefinitions.find((r) => r.id === rate.id).value = 91;
const adjustment = X.delta(scoped, 'economy', { scope: 'ecPlans', ids: [hard.id], snapshot: 'before' });
assert.deepEqual(adjustment.ecTargets, [hard.id]);
const shared = X.preview(filled, adjustment);
assert.match(shared.conflicts[0].overrideLabel, /数值方案/);
const separate = decide(adjustment, shared, 'override');
assert.equal(value(separate, hard.id), 91);
assert.equal(value(separate, ordinary.id), 95);
assert.equal(value(separate), 85);
console.log(
  'PASS replace only explicit targets, retain submodel additions, keep plan scope for a value-only delta'
);
