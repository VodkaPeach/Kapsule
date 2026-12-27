'use strict';
const { X, P, blank, assert } = require('./support/level-model.cjs'),
  E = window.EC;
const initial = blank(),
  s = X.commitData(initial, X.preview(initial, E.searchSample())),
  d = s.economy;
const [sale, grid] = d.ecStudies,
  ctx = E.prepareStudy(s, grid.id);
const a = E.study(s, sale.id),
  b = E.study(s, grid.id);
const matrix = E.studyMatrix(ctx, b.rows, { x: 0, y: 1, metric: 'profit' });
assert.equal(matrix.xs.length, 4);
assert.equal(matrix.ys.length, 3);
assert.equal(matrix.cells.length, 12);
assert(matrix.cells.every((q) => q.count === 3));
const slice = E.studyRows(ctx, b.rows, { values: { 2: 100 } });
assert.equal(slice.length, 12);
assert.deepEqual(
  [E.studyRows(ctx, b.rows, { state: 'met' }).length, E.studyRows(ctx, b.rows, { state: 'missed' }).length],
  [11, 25]
);
const fixed = E.studyMatrix(ctx, slice, { x: 0, y: 1, metric: 'profit' });
assert(fixed.cells.every((q) => q.count === 1));
for (const axis of [0, 1, 2]) {
  const plot = E.sensitivity(ctx, b.rows, { axis, metric: 'profit' });
  assert(plot.points.length >= 3);
  if (axis === 2) {
    assert.equal(plot.pairs, 12);
    assert.equal(plot.meanChange, -100);
    assert.equal(plot.slope, -1);
  }
}
const trend = E.sensitivity(ctx, b.rows.slice(0, 1), { axis: 0, metric: 'profit' });
assert.equal(trend.slope, null);
const diff = E.studyComparison(s, sale.id, a.best);
assert.equal(diff.first.position, 2);
assert.equal(diff.first.after.name, '返航出售一件遗物');
assert.equal(diff.first.after.wallet - diff.first.before.wallet, 27);
assert.equal(diff.deltas.profit, 27);
assert.equal(diff.deltas.expense, 0);
assert(diff.formulas.some((x) => x.name === '成功打捞一件的净收益' && x.before === 125 && x.after === 152));
assert.deepEqual(
  diff.parameters.map((x) => [x.name, x.before, x.after]),
  [['回收率', 75, 84]]
);
const compare83 = E.studyComparison(s, sale.id, a.best, a.rows[8]);
assert.equal(compare83.deltas.profit, 3);
assert.equal(E.studyComparison(s, sale.id, a.best, a.best).first, null);
console.log(
  'PASS slice, heatmap aggregation, fee sensitivity, matched random conditions and first changed cash flow'
);
const copy = structuredClone(s),
  before = structuredClone(s);
const fresh = E.saveCandidate(copy, sale.id, a.best, '回收率 84%', true);
assert(fresh.planId && fresh.batchId);
assert.notEqual(fresh.planId, ctx.planId);
const next = P.normalize(copy);
assert.equal(next.economy.ecPlans.length, d.ecPlans.length + 1);
assert.equal(next.economy.ecBatches.length, d.ecBatches.length + 1);
assert.equal(E.experiments(next, next.economy.ecBatches.at(-1)).rows[0].profit, 152);
assert.equal(E.experiments(next, next.economy.ecBatches[3]).rows[0].profit, 125);
assert.deepEqual(next.items, before.items);
assert.deepEqual(next.economy.ecDefinitions, before.economy.ecDefinitions);
assert.throws(() => E.saveCandidate(copy, sale.id, { ...a.best, values: [83] }, '篡改组合'), /组合|参数/);
const spec = ctx.spec,
  payload = { version: 1, design: s, spec, engine: 'studies' };
const task = E.taskSlices(payload);
const first = task.take(30000, 5);
assert.equal(first.rows.length, 5);
const restart = E.taskSlices(payload, 5);
assert.deepEqual(restart.take(30000, 2).rows, b.rows.slice(5, 7));
assert.deepEqual(s, before);
console.log('PASS copy plan and batch, preserve definitions, refuse mismatched rows, resume by combination');
