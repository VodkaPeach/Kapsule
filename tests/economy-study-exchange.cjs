'use strict';
const { X, blank, P, assert } = require('./support/level-model.cjs'),
  E = window.EC;
const source = E.searchSample(),
  origin = blank(),
  check = (state, raw) => {
    const c = X.preview(state, raw);
    assert.deepEqual(c.problems, []);
    assert.deepEqual(c.warnings, []);
    return c;
  };
for (const [kind, doc] of Object.entries({ minimal: E.studyMinimal(), full: source, delta: E.searchDelta() }))
  assert.deepEqual(doc, require('../docs/ai/examples/studies-' + kind + '.economy.json'));
const full = check(origin, source),
  s = X.commitData(origin, full),
  d = s.economy;
assert.equal(full.studies.length, 2);
assert.equal(full.studies[1].preview.experiments, 3600);
assert.match(
  X.economyFigure(full, (a) => a),
  /3,?600/
);
assert.equal(check(s, source).changed, false);
const exportOne = X.exportData(s, 'economy', { scope: 'ecStudies', ids: [d.ecStudies[0].id] });
assert.equal(exportOne.ecAxes.length, 1);
assert.equal(exportOne.ecGoals.length, 3);
assert.equal(exportOne.ecStudies.length, 1);
assert.equal(exportOne.ecBatches.length, 1);
assert.equal(exportOne.ecModels.length, 1);
const copy = X.commitData(origin, check(origin, exportOne));
assert.equal(E.study(copy, copy.economy.ecStudies[0].id).best.values[0], 84);
assert.equal(check(copy, exportOne).changed, false);
const edit = E.searchDelta(),
  next = X.commitData(s, check(s, edit));
assert.equal(E.study(next, d.ecStudies[0].id).best.values[0], 87);
assert.equal(check(next, edit).changed, false);
const missing = { ...source, ecAxes: source.ecAxes.map((row, i) => (i ? row : { ...row, step: 0 })) };
assert.throws(() => X.preview(s, missing), /step|步长/);
assert.throws(() => E.removeObject(s, 'ecBatches', d.ecBatches[4].id), /参数实验/);
const id = d.ecStudies[1].id;
E.removeObject(s, 'ecStudies', id);
assert(!d.ecAxes.some((a) => a.studyId === id));
assert(!d.ecGoals.some((a) => a.studyId === id));
P.normalize(s);
assert.equal(d.ecPlans.length, 2);
assert.equal(d.ecBatches.length, 5);
console.log(
  'PASS search preview, objective delta 87%, partial import, duplicate, required dependencies and domain ownership'
);
