'use strict';
const { assert, blank, X, P } = require('./support/level-model.cjs');
const B = window.SB;
function source(input = B.labSample()) {
  const s = blank();
  s.items = input.items;
  s.groups = input.groups;
  for (const k of B.collections) s.behavior[k] = input[k] || [];
  return s;
}
const focus = (sim) => sim.run(sim.actor('sound-01'), 'watch');
const sample = B.salvage(),
  s = source(sample);
assert.deepEqual(sample, require('../docs/ai/examples/salvage.behavior.json'));
B.validate(s);
const test = B.runCase(s, 'collect'),
  sim = test.sim;
assert.equal(test.status, 'pass', test.first?.reason);
assert.equal(test.results.length, 20);
const first = sim.log.find((e) => e.actor === 'partner' && e.kind === 'target' && e.value === 'swimmer');
assert.equal(first.time, 4);
assert.equal(first.scores[0].source, 'team');
assert.equal(first.scores[0].confidence, 0.65);
assert.equal(
  sim.log.find(
    (e) => e.actor === 'partner' && e.senseId === 'shy-eyes' && e.kind === 'sense' && e.topic === 'found'
  ).time,
  4.3
);
assert.equal(
  sim.log.find((e) => e.actor === 'scout' && e.kind === 'target' && e.value === 'swimmer').scores[0].source,
  'sensed'
);
const interrupted = sim.log.find((e) => e.kind === 'interrupt');
assert.equal(interrupted.time, 5);
assert(interrupted.interrupted && interrupted.action === 'cancel' && interrupted.plan === 'open');
assert(!sim.run(sim.actor('swimmer'), 'open').active);
for (const [actor, eventId] of [
  ['gate', 'seal-door'],
  ['swimmer', 'flash']
]) {
  const msg = sim.log.find((e) => e.kind === 'event' && e.actor === actor && e.eventId === eventId);
  assert.equal(msg.time, 5);
  assert.equal(msg.sender, 'chest');
  assert.deepEqual(msg.via, ['chest']);
}
const repeated = B.runCase(s, 'collect');
assert.deepEqual(repeated.sim.log, sim.log);
assert.equal(B.runCase(s, 'cycle').status, 'pass');
console.log(
  'PASS live sensing, team report before direct observation, bait, powered hatch, key, alarm, interrupt, recovery and deterministic replay'
);
const mismatch = source(B.salvage()),
  local = B.find(mismatch.behavior.behaviorInputs, 'seal-door');
local.name = '开箱警报';
delete local.sharedKey;
assert.equal(B.runCase(mismatch, 'collect').status, 'fail', '同名事件不能穿透未关联的方案');
const checks = B.checks(s);
for (const msg of ['遮挡', '循环调用', '离开状态后计时'])
  assert(checks.some((c) => c.planId === 'fault' && c.message.includes(msg)));
assert(!checks.some((c) => c.planId !== 'fault' && c.level === '错误'));
const c = X.preview(blank(), sample);
assert.deepEqual(c.problems, []);
const original = c.result;
assert.equal(X.preview(original, sample).changes.filter((e) => e.action !== '复用').length, 0);
const copy = P.normalize(JSON.parse(JSON.stringify(original)));
assert.deepEqual(copy, original);
const project = X.preview(blank(), X.exportData(copy, 'behavior')).result;
for (const state of [original, copy, project]) {
  const t = B.runCase(state, state.behavior.behaviorCases.find((r) => r.name.includes('取得遗物')).id);
  assert.equal(t.status, 'pass', t.first?.reason);
  assert.equal(t.results.length, 20);
}
console.log(
  'PASS standalone counterexamples, public event isolation, repeated import, project restoration and translated identities'
);
