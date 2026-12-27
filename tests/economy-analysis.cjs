'use strict';
const { X, blank, assert } = require('./support/level-model.cjs'),
  E = window.EC;
const initial = blank(),
  doc = E.fleet(),
  c = X.preview(initial, doc);
assert.equal(c.batches.length, 3);
assert.equal(c.batches[0].preview.maxRounds, 30000);
assert.match(
  X.economyFigure(c, (x) => x),
  /30,?000/
);
const s = X.commitData(initial, c),
  spec = { ...s.economy.ecBatches[0], runs: 20 };
const { rows } = E.experiments(s, spec);
const filter = (opts) => E.filterExperiments(rows, opts);
assert.equal(filter({ cohort: 'remaining', round: 6 }).length, 19);
assert.deepEqual(
  filter({ cohort: 'interrupted' }).map((a) => a.sample),
  [13]
);
assert.deepEqual(
  filter({ cohort: 'any', metric: 'wallet', low: 0, high: 0 }).map((a) => a.sample),
  [13]
);
assert.equal(filter({ cohort: 'success' }).length, rows.filter((a) => a.exitSuccess).length);
const groups = E.histogram(rows, 'profit');
assert.equal(
  groups.reduce((s, g) => s + g.count, 0),
  20
);
assert.equal(groups.at(-1).fraction, 1);
assert.equal(groups[0].sample, 13);
assert.equal(E.histogram(rows.slice(0, 2), 'wallet').length, 1);
const statement = E.combineStatements(rows);
assert.equal(statement.unit, '金币');
assert.equal(statement.initial, 10000);
assert.equal(statement.final - statement.initial, statement.income - statement.expense);
assert.equal(statement.lines.find((a) => a.name === '购买补给').amount, 57500);
assert.equal(E.combineStatements(rows, 'phase').expense, statement.expense);
console.log(
  'PASS batch preview, filter by survivor, zero, outcome, histogram boundary, same-unit flows by phase and rule'
);

for (const [name, example] of Object.entries({
  full: E.fleet(),
  delta: E.fleetDelta(),
  minimal: E.fleetMinimal()
})) {
  assert.deepEqual(
    require('../docs/ai/examples/experiments-' + name + '.economy.json'),
    JSON.parse(JSON.stringify(example))
  );
}
const earlier = E.voyage();
delete earlier.ecBatches;
delete earlier.ecCases;
const before = X.commitData(initial, X.preview(initial, earlier));
const upgrade = X.preview(before, doc);
assert.deepEqual(upgrade.conflicts, []);
assert.deepEqual(upgrade.problems, []);
assert.deepEqual(upgrade.warnings, []);
const after = X.commitData(before, upgrade);
assert.equal(after.economy.ecScenarios[0].id, before.economy.ecScenarios[0].id);
assert.equal(after.economy.ecBatches[0].scenarioId, before.economy.ecScenarios[0].id);
assert.equal(after.economy.ecCases.length, 4);
const local = structuredClone(after);
local.economy.ecBatches[0].runs = 300;
const conflict = X.preview(local, E.fleetDelta());
assert.equal(conflict.conflicts.length, 1);
assert.deepEqual([conflict.conflicts[0].before, conflict.conflicts[0].after], [300, 2000]);
assert(conflict.problems.length);
assert.equal(local.economy.ecBatches[0].runs, 300);
assert.throws(
  () => X.preview(after, { ...E.fleetDelta(), ecBatches: [{ id: 'fleet', runs: 0 }] }),
  /独立实验次数/
);
assert.throws(
  () => X.preview(after, { ...E.fleetDelta(), ecBatches: [{ id: 'fleet', accountIds: ['wallet', 'tank'] }] }),
  /同一种资源/
);
assert.throws(() => E.removeObject(after, 'ecBatches', after.economy.ecBatches[0].id), /数值验证用例/);
assert.deepEqual(
  E.trend(rows, 'wallet', 36)
    .slice(30)
    .map((a) => a.p50),
  [null, null, null, null, null, null]
);
assert.equal(E.trend(rows, 'wallet', 30)[5].present, 19);
assert.equal(E.trend(rows, 'wallet', 30)[4].present, 20);
console.log(
  'PASS documented JSON, additive EC04 upgrade, run conflict, linked case deletion, malformed sample counts and cross-unit accounts'
);

const changes = E.experiments(s, { ...spec, inflationLimit: 10, runs: 3 }).rows;
const warning = E.economicChecks(s, { ...spec, inflationLimit: 10 }, changes).find(
  (a) => a.code === 'inflation'
);
assert(warning);
assert.equal(E.filterExperiments(changes, { incident: 'inflation' }).length, warning.count);
const invalid = [{ valid: false, sample: 1, stop: 'blocked', incidents: [] }];
assert.equal(E.filterExperiments(invalid, { cohort: 'incomplete', incident: 'unverified' }).length, 1);
console.log(
  'PASS dynamic checks lead to the matching samples even for invalid runs and threshold violations'
);
