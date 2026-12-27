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
const sample = B.testSample();
assert.deepEqual(sample, require('../docs/ai/examples/verification.behavior.json'));
const ready = () => source(B.testSample());
const complete = (exp) => {
  while (exp.status === 'running') exp.step();
  return exp.report();
};
{
  const s = ready(),
    d = s.behavior,
    before = structuredClone(s);
  const run = B.runCase(s, 'cycle');
  assert.equal(run.status, 'pass');
  assert.equal(run.results.length, 9);
  const problem = B.runCase(s, 'wrong');
  assert.equal(problem.status, 'fail');
  assert.equal(problem.first.time, 5);
  assert.match(problem.first.reason, /追踪/);
  const shy = B.runCase(s, 'cycle', { planId: 'shy-watch' });
  assert.equal(shy.first.time, 4);
  assert.equal(shy.first.edge, 'shy-spot');
  assert.match(shy.first.reason, /逃离/);
  const quiet = B.runCase(s, 'cycle', { inputId: 'limit', value: 3 });
  assert.equal(quiet.first.time, 2.5);
  assert.equal(B.runCase(s, 'incomplete').status, 'unverified');
  assert.equal(B.runCase(s, 'check').status, 'pending');
  assert.equal(B.runCase(s, 'missing').status, 'unverified');
  assert.deepEqual(s, before);
  const batch = new B.Experiment(s, d.behaviorExperiments[0]);
  const single = batch.step(1);
  assert(!single);
  assert.equal(batch.samples.length, 0);
  batch.pause();
  batch.step();
  assert.equal(batch.task.sim.q.op, 1);
  batch.resume();
  const report = complete(batch);
  assert.equal(report.total, 8);
  assert.equal(report.stats.pass, 2);
  assert.equal(report.stats.fail, 6);
  assert.equal(report.stats.tracking, 0.5);
  assert.equal(report.stats.discovery, 1);
  assert.equal(report.stats.returned, 4);
  assert.deepEqual(complete(new B.Experiment(s, d.behaviorExperiments[0])), report);
  const reruns = complete(batch.failures());
  assert.equal(reruns.total, 6);
  assert.equal(reruns.stats.fail, 6);
  const multi = new B.Experiment(s, {
    ...d.behaviorExperiments[0],
    dimensions: [{ inputId: 'distance', values: [2, 8] }],
    repeats: 2
  });
  assert.equal(multi.total, 32);
  assert.equal(complete(multi).stats.pass, 12);
  const partial = new B.Experiment(s, d.behaviorExperiments[0]);
  partial.step(Infinity);
  partial.cancel();
  partial.resume();
  partial.step();
  assert.equal(partial.samples.length, 1);
  assert.equal(partial.report().status, 'cancelled');
  const check = new B.Experiment(s, d.behaviorExperiments[1]),
    four = complete(check);
  assert.deepEqual(
    four.samples.map((r) => r.status),
    ['pass', 'fail', 'pending', 'unverified']
  );
  B.assess(four, 2, 'look', 'fail', '遮挡时机不清楚');
  assert.equal(four.stats.fail, 2);
  assert.equal(four.samples[2].first.reason, '人工验收 · 遮挡时机不清楚');
  assert.throws(() => B.assess(four, 2, 'look', 'pass', '旧结果'), /推演/);
  B.state(d, 'main', '孤立', 0, 0, { id: 'away' });
  const cov = B.coverage(d, report, 'watch');
  assert.equal(cov.get('states', 'away').status, 'unreachable');
  assert.equal(cov.get('transitions', 'timeout').status, 'uncovered');
  for (const [k, id] of [
    ['states', 'patrol'],
    ['transitions', 'spot'],
    ['behaviorNodes', 'check-noise'],
    ['behaviorRows', 'inside'],
    ['machines', 'search-tree']
  ])
    assert.deepEqual(cov.get(k, id).cases, ['cycle']);
  assert.equal(
    cov.items.filter((r) => r.id === 'investigate-noise' && r.side && r.status === 'covered').length,
    2
  );
  const saved = batch.save(s, '验证结果');
  const item = B.find(saved.data.behaviorInputs, 'limit');
  B.find(d.behaviorInputs, 'limit').value = 1;
  assert.equal(item.value, 10);
  assert.notEqual(B.runCase(s, 'cycle').status, 'pass');
  assert.equal(B.runCase(B.historyState(saved.data), 'cycle').status, 'pass');
}
console.log(
  'PASS first difference, multiple parameters and seeds, cancellation, retry, coverage and all four verdicts'
);
{
  const s = ready(),
    d = s.behavior;
  const c = B.find(d.behaviorCases, 'cycle');
  d.behaviorExpectations = [];
  const put = (kind, props, actorId = 'sound-01') =>
    B.append(d.behaviorExpectations, { caseId: c.id, kind, planId: 'watch', actorId, name: kind, ...props });
  put('position', { time: 6.12, x: 25.2, y: 9, tolerance: 0.21 }, 'sound-player');
  put('at', { time: 3.99, stateId: 'chase', jitter: 0.02 });
  put('never', { stateId: 'back', start: 0, end: 9.9 });
  put('order', { states: ['patrol', 'investigate', 'chase', 'search', 'back', 'patrol'] });
  put('forbid', { stepId: 'patrol-act', start: 2, end: 8 });
  put('event', { eventId: 'heard', start: 2, end: 2 });
  put('value', { inputId: 'distance', time: 1, value: 6.1, tolerance: 0.2 });
  assert.equal(B.runCase(s, c.id).status, 'pass');
  put('never', { stateId: 'approach' });
  put('forbid', { stepId: 'patrol-act' });
  const run = B.runCase(s, c.id);
  assert.equal(run.status, 'fail');
  assert.equal(run.first.time, 0);
  assert.equal(run.first.kind, 'forbid');
  assert.equal(run.results.find((a) => a.status === 'fail' && a.kind === 'never').time, 2);
  const steps = B.fromSequence(d, c, 'door-time', 'sound-01');
  assert.deepEqual(
    steps.map((a) => a.start),
    [0, 2]
  );
  assert.equal(steps[0].eventId, 'alert');
  const gate = B.find(d.transitions, 'investigate-noise');
  gate.condition = 'manual';
  d.behaviorExpectations = [];
  put('at', { time: 2, stateId: 'investigate' });
  const manual = B.runCase(s, c.id);
  assert.equal(manual.status, 'pending');
  manual.sim.answer(true);
  manual.sim.advance(2);
  const derived = B.caseFromRun(s, manual.sim, '人工通过', 'sound-01');
  assert.equal(B.runCase(s, derived.id).status, 'pending');
  assert.equal(B.runCase(s, { ...derived, answers: 'strict' }).status, 'unverified');
  B.append(d.behaviorSignals, {
    kind: 'answer',
    transitionId: gate.id,
    receiverId: 'sound-01',
    planId: c.planId,
    sceneId: c.sceneId,
    name: '预设成立',
    value: true,
    time: 1
  });
  const preset = B.runCase(s, c.id);
  assert.equal(preset.status, 'pass');
  assert(preset.preset);
  B.validate(s);
}
console.log(
  'PASS numeric and time tolerances, state windows, sequence conversion, no inherited manual answers and preset attribution'
);
{
  const s = ready(),
    d = s.behavior;
  const sim = new B.Simulation(s, 'sound');
  sim.advance(2);
  const timer = sim.q.timers.find((a) => a.edge === 'timeout');
  sim.advance(0.2);
  sim.changeTimer(timer.uid, 0.4);
  sim.advance(1);
  sim.inject({ kind: 'value', receiverId: 'sound-01', inputId: 'limit', value: 2 });
  sim.advance(0);
  const test = B.caseFromRun(s, sim, '修改计时', 'sound-01');
  const replay = B.runCase(s, test.id);
  assert.equal(replay.status, 'pass');
  assert.equal(focus(sim).at, 'back');
  assert.equal(replay.sim.q.actors.find((a) => a.solutionId === 'watch').runs[0].values.get('limit'), 2);
  B.validate(s);
  B.find(d.behaviorPlans, 'dive').priority = 90;
  B.find(d.behaviorPlans, 'watch').resume = 'continue';
  for (const value of [true, false])
    B.append(d.behaviorSignals, {
      planId: 'watch',
      sceneId: 'sound',
      kind: 'enable',
      receiverId: 'sound-01',
      name: '开关',
      solutionId: 'dive',
      value,
      time: value ? 2.5 : 3
    });
  for (const kind of ['interrupt', 'resume'])
    B.append(d.behaviorExpectations, {
      planId: 'watch',
      caseId: 'cycle',
      actorId: 'sound-01',
      name: kind,
      kind,
      solutionId: 'watch'
    });
  const run = B.runCase(s, 'cycle');
  assert(run.results.filter((a) => ['interrupt', 'resume'].includes(a.kind)).every((a) => a.status === 'pass'));
}
console.log('PASS persisted temporary inputs and timer changes, channel interruption and recovery checks');
{
  const s = X.preview(blank(), sample).result,
    d = s.behavior,
    p = d.behaviorPlans[0];
  const cases = B.planRows(d, 'behaviorCases', p.id);
  assert.equal(B.runCase(s, cases[0].id).status, 'pass');
  const batch = new B.Experiment(s, d.behaviorExperiments[0]);
  complete(batch);
  batch.save(s, '归档结果');
  const { sim } = B.runCase(s, cases[0].id);
  const saved = B.preserve(s, sim, '私人过程');
  const old = B.saveVersion(s, p.id, '保留用例');
  assert.equal(old.data.behaviorCases.length, 4);
  assert(!old.data.behaviorRecords);
  assert(!old.data.behaviorResults);
  const before = structuredClone(s);
  d.behaviorExpectations[0].states.reverse();
  s.snapshots = [{ id: 'snap', name: '之前', data: before }];
  const delta = X.delta(s, 'behavior', { snapshot: 'snap' });
  const back = X.preview(before, delta).result;
  assert.deepEqual(back.behavior.behaviorExpectations[0].states, d.behaviorExpectations[0].states);
  assert(!X.preview(back, delta).changes.some((a) => a.action !== '复用'));
  B.restoreVersion(s, old);
  B.validate(s);
  for (const scope of ['all', 'behaviorScenes', ...B.testScopes]) {
    const doc = X.exportData(s, 'behavior', { scope, ids: scope === 'all' ? [] : [d[scope][0].id] });
    const a = X.preview(blank(), doc).result;
    B.validate(a);
    P.normalize(a);
    assert(!X.preview(a, doc).changes.some((v) => v.action !== '复用'), scope);
    if (scope === 'behaviorCases') assert.equal(a.behavior.behaviorCases.length, 1);
    if (scope === 'behaviorScenes') assert.equal(a.behavior.behaviorCases.length, 0);
    if (scope === 'behaviorRecords') assert.equal(B.recall(a.behavior.behaviorRecords[0]).q.time, 12);
  }
  const source = s.exchange.source;
  const task = B.task(s, { scope: 'behaviorPlans', planId: p.id, goal: '调整判断', source });
  assert(!task.text.includes(saved.name));
  assert(!task.text.includes('归档结果'));
  assert(task.text.includes(cases[0].name));
  const reply = {
    ...X.defaults,
    mode: 'delta',
    workspace: 'behavior',
    source,
    taskId: task.record.id,
    behaviorCases: [{ id: cases[0].id, duration: 14 }],
    behaviorRecords: [{ id: saved.id, name: '冒充' }],
    behaviorExpectations: [{ id: d.behaviorExpectations[0].id, states: ['outside'] }]
  };
  const preview = X.preview(s, reply, { behaviorTask: task.record });
  assert.equal(preview.denied.length, 2);
  assert.equal(preview.result.behavior.behaviorCases[0].duration, 14);
  const copy = B.copyPlan(d, p.id, '比较组');
  B.validate(s);
  assert.equal(B.planRows(d, 'behaviorCases', copy.id).length, 4);
  assert.equal(B.planRows(d, 'behaviorRecords', copy.id).length, 0);
  B.remove(d, { behaviorScenes: new Set([d.behaviorScenes[0].id]) });
  B.validate(s);
  assert.equal(B.recall(saved).q.time, 12);
}
console.log('PASS copy, undo data, archives, delta, scoped exchange and AI field restrictions');

{
  let s = X.preview(blank(), sample).result;
  const d = s.behavior,
    exp = new B.Experiment(s, B.find(d.behaviorExperiments, d.behaviorExperiments.find((a) => a.plans).id));
  const first = complete(exp);
  exp.save(s, '比较记录');
  const sim = B.runCase(s, d.behaviorCases.find((a) => a.order === 1).id).sim;
  const r = B.preserve(s, sim, '现场');
  const old = structuredClone(r.data);
  for (let i = 1; i <= 2; i++) {
    const doc = X.exportData(s, 'behavior');
    s = X.preview(blank(), doc).result;
    const saved = s.behavior.behaviorRecords[0];
    assert.deepEqual(saved.data, old);
    const rerun = complete(B.retryArchived(s, s.behavior.behaviorResults[0]));
    assert.equal(rerun.stats.fail, first.stats.fail);
    assert.equal(rerun.stats.unverified, 0);
    const c = B.caseFromRun(s, B.recall(saved), '跨工程用例 ' + i);
    B.validate(s);
    assert.equal(B.runCase(s, c.id).status, 'pass');
  }
}
console.log(
  'PASS aliases across two independent projects keep evidence intact and allow rerun on current designs'
);

{
  const s = ready(),
    d = s.behavior;
  const tree = B.find(d.machines, 'search-tree');
  d.behaviorNodes = [
    { id: 'coin', nodeType: 'random', name: '选择方向', machineId: tree.id },
    ...['左', '右'].map((id, i) => ({
      id,
      name: id,
      nodeType: 'action',
      result: id,
      machineId: tree.id,
      parentId: 'coin',
      order: i + 1
    }))
  ];
  d.behaviorPlans[0].mainId = tree.id;
  const sim = new B.Simulation(s, 'sound');
  sim.advance(2);
  const c = B.caseFromRun(s, sim, '随机分支', 'sound-01', false);
  const replay = B.runCase(s, c.id).sim;
  const choices = (a) => a.log.filter((e) => e.kind === 'node' && e.nodeId === 'coin').map((e) => e.reason);
  assert(choices(sim).length >= 10);
  assert.deepEqual(choices(replay), choices(sim));
}
console.log('PASS independent case copy preserves original random draws');

{
  const file = require('../docs/ai/examples/trace.behavior.json');
  const s = X.preview(blank(), file).result;
  assert.equal(B.recall(s.behavior.behaviorRecords[0]).q.time, 3);
  assert.equal(s.behavior.behaviorResults[0].report.samples[0].status, 'pass');
  const bad = structuredClone(file);
  bad.behaviorResults[0].report.samples[0].status = 'accepted';
  assert.throws(() => X.preview(blank(), bad), /report/);
  const invalid = structuredClone(file);
  invalid.behaviorRecords[0].history.events[0].time = -3;
  assert.throws(() => X.preview(blank(), invalid), /history/);
}
console.log('PASS minimal archived sample and invalid nested evidence protection');
