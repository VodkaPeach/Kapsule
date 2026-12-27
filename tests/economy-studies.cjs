'use strict';
const { X, blank, P, assert } = require('./support/level-model.cjs'),
  E = window.EC;
assert.deepEqual(Object.keys(E.measures), E.schema.ecWatches.spec.metric);
assert.deepEqual(Object.keys(E.studyMeasures), E.schema.ecGoals.spec.measure);
const load = (doc, s = blank()) => {
  const p = X.preview(s, doc);
  assert.deepEqual(p.problems, []);
  assert.deepEqual(p.warnings, []);
  return X.commitData(s, p);
};
const s = load(E.studyMinimal()),
  d = s.economy,
  study = d.ecStudies[0],
  m = E.byId(s);
const before = structuredClone(s),
  preview = E.studyPreview(s, study.id);
assert.deepEqual([preview.space, preview.runs, preview.experiments, preview.maxRounds], [61, 61, 61, 61]);
const solved = E.study(s, study.id);
assert.equal(solved.rows.length, 61);
assert.equal(solved.best.values[0], 144);
assert.equal(solved.best.goals[0].value, 0);
assert.equal(solved.best.goals[1].value, 144);
assert.equal(solved.best.metrics.balance, 36);
assert.equal(solved.rows.find((a) => a.values[0] === 143).feasible, false);
assert.equal(solved.passing, 37);
assert.equal(solved.complete, true);
assert.deepEqual(s, before, 'trial cannot alter the source');
console.log(
  'PASS 90 s of exploration with 30 s reserved × 1.2 oxygen per second, minimum capacity 144, untouched baseline'
);

const price = load(E.searchSample()),
  p = price.economy,
  [sale, grid] = p.ecStudies;
const search = E.study(price, sale.id);
const row = (v) => search.rows.find((r) => r.values[0] === v);
assert.equal(row(83).metrics.profit, 149);
assert.equal(row(84).metrics.profit, 152);
assert.equal(search.best.values[0], 84);
assert.equal(search.best.goals[0].value, 152);
assert.equal(search.best.metrics.wallet, 652);
const bound = E.linearBoundary(price, sale.id);
assert(Math.abs(bound.threshold / 100 - 5 / 6) < 1e-10);
assert.equal(bound.value, 84);
assert.equal(bound.before, 83);
assert.equal(bound.limit, 'minimum');
assert.equal(E.linearBoundary(s, study.id).value, 144);
const no = structuredClone(price);
no.economy.ecGoals[0].target = 800;
const close = E.study(no, sale.id);
assert.equal(close.passing, 0);
assert.equal(close.complete, true);
assert.equal(close.best.values[0], 90);
assert.equal(close.best.goals[0].gap, 630);
const change = no.economy.ecDefinitions.find((d) => d.id === p.ecGoals[0].definitionId);
change.formula = '[def:' + p.ecAxes[0].definitionId + '] * [def:' + p.ecAxes[0].definitionId + ']';
assert.equal(E.linearBoundary(no, sale.id), null, 'nonlinear products must not be extrapolated');
console.log('PASS sale 83% to 149, 84% to 152, exact 5/6 bound, infeasible grid and nonlinear refusal');

const gridInfo = E.studyPreview(price, grid.id);
assert.deepEqual(
  [gridInfo.space, gridInfo.runs, gridInfo.experiments, gridInfo.maxRounds],
  [36, 36, 3600, 3600]
);
const snapshot = structuredClone(price);
const all = E.study(price, grid.id);
assert.equal(all.valid, 36);
assert.equal(all.experiments, 3600);
assert.equal(new Set(all.rows.map((a) => a.values.join(':'))).size, 36);
assert(all.rows.every((a) => a.count === 100 && a.valid));
assert(
  all.rows.find((a) => a.values[0] === 90).metrics.profit <
    all.rows.find((a) => a.values[0] === 180).metrics.profit
);
assert.deepEqual(price, snapshot);
console.log('PASS 4 × 3 × 3 real combinations × 100 independent voyages');

{
  const doc = structuredClone(price),
    data = doc.economy;
  const what = data.ecStudies[1],
    axes = data.ecAxes.filter((a) => a.studyId === what.id);
  const task = data.ecBatches.find((b) => b.id === what.batchId);
  task.runs = 2;
  what.mode = 'single';
  const single = E.study(doc, what.id);
  assert.deepEqual(single.rows[0].values, [120, 1, 100]);
  assert.equal(single.rows.length, 8);
  assert(single.rows.slice(1).every((r) => r.values.filter((x, i) => x !== [120, 1, 100][i]).length === 1));
  axes[1].locked = true;
  assert.equal(E.studyPreview(doc, what.id).runs, 6);
  what.mode = 'grid';
  data.ecPins.find((a) => a.planId === what.planId && a.definitionId === axes[2].definitionId).locked = true;
  const frozen = E.study(doc, what.id);
  assert.equal(frozen.rows.length, 4);
  assert(frozen.rows.every((a) => a.values[1] === 1 && a.values[2] === 100));
  what.mode = 'sample';
  what.limit = 20;
  what.seed = 'search-sea';
  Object.assign(axes[0], { lower: 93, upper: 182 });
  delete axes[0].values;
  const draws = E.study(doc, what.id);
  assert.equal(draws.complete, false);
  assert.equal(draws.rows.length, 20);
  assert(draws.rows.every((a) => a.values[0] >= 93 && a.values[0] <= 182));
  assert.equal(new Set(draws.rows.map((a) => a.values[0])).size, 20);
  const rest = [...E.studySeries(doc, what.id, 9)].filter(Boolean);
  assert.deepEqual(rest, draws.rows.slice(9));
  what.seed = 'next';
  assert.notDeepEqual(E.study(doc, what.id).rows[0].values, draws.rows[0].values);
  console.log(
    'PASS one-at-a-time baseline, pinned locks, random range and deterministic resume without prefix replay'
  );
}
{
  const doc = structuredClone(s),
    data = doc.economy;
  data.ecStudies[0].constraint =
    '[def:' + data.ecGoals[0].definitionId + '] >= [def:' + data.ecGoals[0].definitionId + '] * 0';
  const constrained = E.study(doc, study.id);
  assert.equal(constrained.excluded, 24);
  assert.equal(constrained.experiments, 37);
  assert.equal(constrained.best.values[0], 144);
  data.ecStudies[0].limit = 4;
  const limited = E.study(doc, study.id);
  assert.equal(limited.rows.length, 4);
  assert.equal(limited.complete, false);
  assert.equal(limited.rows.at(-1).values[0], 180);
  data.ecGoals[0].target = 90;
  assert.equal(E.study(doc, study.id).outcome, 'partial');
  delete data.ecStudies[0].limit;
  assert.equal(E.study(doc, study.id).outcome, 'infeasible');
  data.ecStudies[0].constraint = '[def:' + data.ecGoals[0].definitionId + '] / 0 > 1';
  assert.equal(E.study(doc, study.id).outcome, 'unverified');
  const solo = structuredClone(s);
  delete solo.economy.ecStudies[0].batchId;
  const equations = E.study(solo, study.id);
  assert.equal(equations.best.values[0], 144);
  assert.equal(equations.experiments, 0);
  console.log(
    'PASS condition before simulation, finite grid exhaustion vs partial search vs formula error and formula-only study'
  );
}
