'use strict';
const { X, blank, assert } = require('./support/level-model.cjs'),
  E = window.EC;
const base = blank(),
  s = X.commitData(base, X.preview(base, E.fleetMinimal())),
  job = s.economy.ecBatches[0];
const config = { ...job, runs: 7, store: 'specified', keepers: '3,6' };
const payload = { design: s, spec: config, version: 1, engine: 'experiments' };
const original = structuredClone(payload);
const batch = E.taskSlices(payload, 0);
const first = batch.take(500, 2),
  second = batch.take(500, 2);
assert.deepEqual(
  first.rows.map((r) => r.sample),
  [1, 2]
);
assert.deepEqual(
  second.rows.map((r) => r.sample),
  [3, 4]
);
assert.equal(first.details.length, 0);
assert.deepEqual(
  second.details.map((r) => r.sample),
  [3]
);
assert.equal(second.details[0].events.at(-1).at, 30);
const restart = E.taskSlices(structuredClone(payload), 4).take(500, 10);
assert.deepEqual(
  restart.details.map((r) => r.sample),
  [6]
);
assert.equal(restart.done, true);
const all = [first, second, restart].flatMap((p) => p.rows);
assert.deepEqual(all, E.experiments(s, config).rows);
assert.equal(all.length, 7);
assert.deepEqual(payload, original);
assert(E.batchPreview(s, config).bytes > 0);
assert(E.batchPreview(s, config).millis > 0);
console.log(
  'PASS completed experiment checkpoint, explicit details, repeatable resume without overlap, preflight estimate'
);
