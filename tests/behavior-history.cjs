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
{
  const s = source(),
    sim = new B.Simulation(s, 'sound', { defer: true }),
    h = new B.History(sim);
  h.breaks = [
    { kind: 'time', time: 1.3, id: 'time' },
    { kind: 'transition', transitionId: 'investigate-noise', expression: '[声源距离（米）] < 10', id: 'go' },
    { id: 'node', kind: 'nodeStart', nodeId: 'check-noise', hits: 2, once: true }
  ];
  sim.advance(13);
  assert.equal(sim.paused.id, 'time');
  assert.equal(sim.q.time, 1.3);
  h.resume().advance(11);
  assert.equal(sim.paused.id, 'go');
  assert.equal(sim.q.time, 2);
  const p = sim.snapshot();
  h.resume().advance(10);
  assert.equal(sim.paused.id, 'node');
  assert.equal(sim.paused.count, 2);
  h.resume().advance(B.seconds(12 - sim.q.time));
  assert.equal(sim.q.time, 12);
  const actual = sim.snapshot();
  const h0 = h.current;
  assert.deepEqual(h.seek(p.q.op).q, p.q);
  const op = sim.log.find((a) => a.kind === 'enter' && a.state === 'investigate').op;
  assert.equal(focus(h.seek(op)).values.get('investigations'), 0);
  assert.equal(focus(h.seek(op + 1)).values.get('investigations'), 1);
  assert.equal(focus(h.seek(null, 4.2)).at, 'chase');
  assert.equal(h.seek(null, 0.8).q.time, 0.8);
  h.breaks = [];
  h.seek(op);
  const branch = h.fork('提早追踪', '验证中间步骤');
  const alt = h.resume();
  alt.inject({ kind: 'event', name: '看见', receiverId: 'sound-01', eventId: 'seen', time: 0 });
  alt.advance(0);
  assert.equal(focus(alt).at, 'chase');
  assert.deepEqual(h.select(h0.id).snapshot(), actual);
  assert.equal(h.select(branch.id).q.time, 2);
  h.remove(branch.id);
  assert.deepEqual(h.sim.snapshot(), actual);
  const saved = B.preserve(s, sim, '保存判断', '当时');
  B.validate(s);
  assert.deepEqual(B.recall(saved).q, actual.q);
  const output = X.exportData(s, 'behavior', { scope: 'behaviorRecords', ids: [saved.id] });
  const loaded = X.preview(blank(), output).result;
  assert.deepEqual(B.recall(loaded.behavior.behaviorRecords[0]).q, actual.q);
  P.normalize(loaded);
  assert.deepEqual(B.recall(loaded.behavior.behaviorRecords[0]).q, actual.q);
}
console.log('PASS time, expression, counted breakpoints, same-tick branching and archived playback');
{
  const s = source(),
    d = s.behavior;
  B.find(d.transitions, 'investigate-noise').condition = 'manual';
  const sim = new B.Simulation(s, 'sound', { defer: true }),
    h = new B.History(sim);
  sim.advance(2);
  const p = sim.snapshot();
  assert(sim.q.pending);
  sim.answer(true);
  sim.advance(0);
  const t = sim.q.timers.find((a) => a.edge === 'timeout');
  sim.changeTimer(t.uid, 0.5);
  sim.advance(0.5);
  assert.equal(focus(sim).at, 'back');
  assert.deepEqual(B.recall(B.preserve(s, sim, '人工')).q, sim.q);
  assert.deepEqual(h.seek(p.q.op).q, p.q);
  const alt = h.resume();
  assert(alt.q.pending);
  alt.answer(false);
  alt.advance(0);
  assert.equal(focus(alt).at, 'patrol');
  assert.equal(focus(sim).at, 'back');
  assert.equal(h.branches.length, 2);
}
console.log('PASS manual response and changed timer are confined to the chosen branch');
{
  const s = source(),
    d = s.behavior;
  B.find(d.behaviorPlans, 'dive').priority = 90;
  const sim = new B.Simulation(s, 'sound', { defer: true });
  const h = new B.History(sim);
  h.breaks = [{ id: 'interrupt', name: '中断前', kind: 'interrupt', actorId: 'sound-01' }];
  sim.inject({ kind: 'enable', name: '游泳', receiverId: 'sound-01', solutionId: 'dive', time: 3, value: true });
  sim.advance(11);
  assert.equal(sim.paused.id, 'interrupt');
  assert.equal(sim.q.time, 3);
  assert(focus(sim).active);
  assert.equal(sim.actor('sound-01').channels.get('移动').id, 'watch');
  assert(!sim.log.some((a) => a.kind === 'interrupt'));
  h.resume().step();
  assert(!focus(sim).active);
  assert(sim.log.some((a) => a.kind === 'interrupt' && a.interrupted));
  const q = structuredClone(sim.q);
  assert.deepEqual(h.back().q.jobs[0].kind, 'arbitrate');
  assert.equal(focus(h.sim).active, true);
  h.resume().step();
  assert.deepEqual(h.sim.q, q);
}
console.log('PASS pause before losing the channel, restoring the entire in-flight operation');
{
  const s = source(),
    next = structuredClone(s),
    sim = new B.Simulation(s, 'sound');
  sim.advance(1.5);
  B.find(next.behavior.behaviorInputs, 'limit').value = 4;
  const v = B.revise(sim, next, sim.config);
  v.advance(0.5);
  sim.advance(0.5);
  assert.equal(focus(sim).at, 'investigate');
  assert.equal(focus(v).at, 'patrol');
  const record = B.preserve(next, v, '调整参数');
  B.validate(next);
  assert.deepEqual(B.recall(record).q, v.q);
  const edit = structuredClone(s);
  edit.behavior.states = edit.behavior.states.filter((a) => a.id !== 'investigate');
  assert.throws(() => B.revise(sim, edit, sim.config), /当前状态/);
  B.find(next.behavior.behaviorInputs, 'limit').kind = 'integer';
  assert.throws(() => B.revise(sim, next, sim.config), /变量结构/);
}
console.log('PASS retry from a compatible checkpoint, archived designs and incompatible edits');
