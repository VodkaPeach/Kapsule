const { assert, X, P, blank } = require('./support/level-model.cjs'),
  B = window.SB;
const sample = B.labSample();
assert.deepEqual(sample, require('../docs/ai/examples/lab.behavior.json'));
const project = () => X.preview(blank(), sample).result;
function original() {
  const src = B.labSample(),
    s = blank();
  Object.assign(s, { items: src.items, groups: src.groups });
  for (const k of B.collections) s.behavior[k] = src[k] || [];
  return s;
}
{
  const s = project(),
    d = s.behavior,
    scene = d.behaviorScenes[0],
    p = d.behaviorPlans[0];
  const draft = B.readScene(d, scene.id);
  draft.scene.name = '另一次异响';
  const copied = B.saveScene(d, draft, true);
  B.validate(s);
  const test = B.readScene(d, copied);
  assert.notEqual(test.objects[0].id, draft.objects[0].id);
  assert.equal(test.signals[0].receiverId, test.objects[0].id);
  assert.equal(test.signals[1].subjectId, test.objects[1].id);
  const v = B.saveVersion(s, p.id, '保存前');
  const before = structuredClone(s);
  test.signals[0].time = 2.5;
  test.objects[0].x = 10;
  test.scene.width = 36;
  B.saveScene(d, test);
  assert(B.versionDiff(s, v).changes.some((c) => c.k === 'behaviorSignals' && c.fields.includes('time')));
  s.snapshots = [{ id: 'before', name: '保存前', data: before }];
  const delta = X.delta(s, 'behavior', { snapshot: 'before' });
  assert.equal(delta.behaviorSignals.length, 1);
  const back = X.preview(before, delta).result;
  assert.equal(B.readScene(back.behavior, copied).signals[0].time, 2.5);
  assert.equal(B.readScene(back.behavior, copied).objects[0].x, 10);
  assert.equal(B.readScene(back.behavior, copied).scene.width, 36);
  assert(!X.preview(back, delta).changes.some((r) => r.action !== '复用'));
  const data = X.exportData(s, 'behavior', { scope: 'behaviorScenes', ids: [copied] });
  const only = X.preview(blank(), data).result;
  assert.equal(only.behavior.behaviorScenes.length, 1);
  assert.equal(only.behavior.behaviorObjects.length, 2);
  assert.equal(only.behavior.behaviorSignals.length, test.signals.length);
  P.normalize(only);
  const full = X.exportData(s, 'behavior', { scope: 'all' });
  const imported = X.preview(blank(), full).result;
  B.validate(imported);
  P.normalize(imported);
  assert.equal(imported.behavior.behaviorScenes.length, 3);
  B.restoreVersion(s, v);
  B.validate(s);
  assert.equal(B.readScene(d, copied).signals[0].time, 2);
  const novel = B.derive(d, p.id, '新种');
  assert(!d.behaviorScenes.some((a) => a.planId === novel.id));
  const copiedPlan = B.copyPlan(d, p.id, '独立鱼');
  B.validate(s);
  assert.equal(d.behaviorScenes.filter((a) => a.planId === copiedPlan.id).length, 3);
  const importedCopy = blank();
  B.insertBlueprint(importedCopy, v.data);
  B.validate(importedCopy);
  assert.equal(importedCopy.behavior.behaviorScenes.length, 3);
  const source = s.exchange.source;
  const ai = B.task(s, { planId: p.id, scope: 'behaviorPlans', goal: '调整异响', source });
  assert(ai.text.includes(scene.name));
  const proposed = {
    ...X.defaults,
    workspace: 'behavior',
    mode: 'delta',
    source,
    taskId: ai.record.id,
    behaviorSignals: [{ id: draft.signals[0].id, time: 3 }]
  };
  assert.equal(
    B.readScene(X.preview(s, proposed, { behaviorTask: ai.record }).result.behavior, scene.id).signals[0].time,
    3
  );
  B.find(d.behaviorSignals, draft.signals[0].id).time = 2.2;
  const conflict = X.preview(s, proposed, { behaviorTask: ai.record });
  assert.equal(conflict.conflicts.length, 1);
  assert.equal(B.find(conflict.result.behavior.behaviorSignals, draft.signals[0].id).time, 2.2);
  const mismatch = structuredClone(s);
  mismatch.behavior.behaviorSignals[0].receiverId = test.objects[0].id;
  assert.throws(() => B.validate(mismatch), /其他测试场景/);
  B.remove(d, { behaviorScenes: new Set([copied]) });
  B.validate(s);
  assert(!d.behaviorObjects.some((r) => r.sceneId === copied));
  assert(!d.behaviorSignals.some((r) => r.sceneId === copied));
}
console.log('PASS saved scenes, independent copies, versions, scoped exports, delta and AI conflicts');
{
  const s = original();
  const sim = new B.Simulation(s, 'sound');
  sim.advance(2);
  const actor = sim.actor('sound-01'),
    r = actor.runs[0];
  assert.equal(r.at, 'investigate');
  assert.equal(r.path[1].at, 'approach');
  assert.equal(r.values.get('investigations'), 1);
  assert(sim.q.timers.some((t) => t.due === 5 && t.edge === 'timeout'));
  sim.advance(2);
  assert.equal(r.at, 'chase');
  assert(!sim.q.timers.some((t) => t.edge === 'timeout'));
  assert(sim.log.some((e) => e.kind === 'cancel' && e.time === 4 && e.due === 5));
  sim.advance(1);
  assert.equal(r.at, 'chase');
  sim.advance(1.5);
  assert.equal(r.at, 'search');
  assert.equal(sim.actor('sound-player').x, 25);
  assert.equal(r.target.known.x, 13);
  sim.advance(4.5);
  assert.equal(r.at, 'patrol');
  const all = new B.Simulation(s, 'sound');
  all.advance(11);
  assert.deepEqual(all.log, sim.log);
  assert.deepEqual(all.q, sim.q);
  assert.deepEqual(s, original());
  const spatial = new B.Simulation(s, 'wreck');
  spatial.advance(5);
  const fish = spatial.actor('wreck-01').runs[0];
  assert.equal(fish.at, 'chase');
  spatial.advance(1.1);
  assert.equal(fish.at, 'search');
  assert.equal(fish.target.known.x, 13);
  assert.notEqual(spatial.actor('wreck-02').x, 7);
}
console.log('PASS 2/4/5 second cancellation, shared clock, memory after loss, occlusion and reproducible traces');

const meet = (s = original(), opt = {}) =>
  new B.Simulation(s, { ...B.readScene(s.behavior, 'sound'), signals: [] }, { throwErrors: true, ...opt });
const ev = (eventId, time = 0) => ({ kind: 'event', receiverId: 'sound-01', eventId, time });
const edit = (kind, extras) => ({ kind, receiverId: 'sound-01', ...extras });
function changes(sim, rows, dt = 0) {
  sim.inject(rows);
  sim.advance(dt);
}
function run(sim) {
  return sim.actor('sound-01').runs[0];
}
{
  const s = original(),
    d = s.behavior;
  d.transitions.push({
    id: 'spot-patrol',
    machineId: 'main',
    from: 'patrol',
    to: 'chase',
    priority: 99,
    eventId: 'seen'
  });
  for (const rows of [
    [ev('heard'), ev('seen')],
    [ev('seen'), ev('heard')]
  ]) {
    const sim = meet(s);
    changes(sim, rows);
    assert.equal(run(sim).at, 'chase');
    assert.equal(run(sim).values.get('investigations'), 0);
    assert(sim.log.some((e) => e.kind === 'reject' && e.edge === 'investigate-noise'));
    d.transitions.reverse();
    d.states[0].x += 123.45;
  }
  const parent = B.find(d.transitions, 'spot');
  parent.priority = 50;
  const sim = meet(s);
  changes(sim, ev('heard'));
  changes(sim, [ev('seen'), ev('near')]);
  assert.equal(run(sim).at, 'investigate');
  assert.equal(run(sim).path[1].at, 'listen-here');
  const t = B.find(d.transitions, 'to-listen');
  assert(sim.log.some((a) => a.edge === t.id && a.kind === 'transition'));
  changes(sim, ev('seen'));
  assert.equal(run(sim).at, 'chase');
  const base = original();
  base.behavior.behaviorSteps.push({
    id: 'see',
    when: 'enter',
    stateId: 'investigate',
    kind: 'emit',
    inputId: 'seen'
  });
  const chain = meet(base);
  changes(chain, ev('heard'));
  const hops = chain.log.filter((v) => v.kind === 'transition');
  assert.equal(hops.length, 2);
  assert.equal(hops[0].time, hops[1].time);
  assert(hops[0].round < hops[1].round);
  assert.equal(run(chain).at, 'chase');
}
console.log('PASS same-time batch order independence, child tie precedence and deferred effects');
{
  const s = original(),
    d = s.behavior;
  B.find(d.transitions, 'investigate-noise').condition = 'manual';
  const sim = meet(s, { history: 200 });
  changes(sim, ev('heard'));
  assert.equal(sim.q.pending.key, 'investigate-noise');
  const point = sim.snapshot();
  sim.answer(false);
  sim.advance(0);
  assert.equal(run(sim).at, 'patrol');
  sim.restore(point);
  sim.answer(true);
  sim.advance(0);
  assert.equal(run(sim).at, 'investigate');
  const strict = meet(s, { mode: 'strict' });
  changes(strict, ev('heard'));
  assert.match(strict.q.stop.reason, /缺少自动判断/);
  const auto = meet(s, { mode: 'preset', answers: new Map([['investigate-noise', true]]) });
  changes(auto, ev('heard'));
  assert.equal(run(auto).at, 'investigate');
  assert(auto.log.some((r) => r.kind === 'condition' && r.preset));
  const busy = original();
  busy.behavior.transitions.push({
    id: 'loop',
    from: 'patrol',
    to: 'patrol',
    trigger: 'condition',
    machineId: 'main'
  });
  const loop = meet(busy);
  assert.equal(loop.q.time, 0);
  assert.equal(loop.q.stop.path.length, 64);
  assert.match(loop.q.stop.reason, /巡逻 → 巡逻/);
  assert(!meet().q.stop);
}
console.log(
  'PASS strict, preset and interactive answers, restoring a pending question and bounded zero-time cycles'
);
{
  const s = original(),
    d = s.behavior;
  const action = {
    id: 'echo',
    stateId: 'investigate',
    when: 'enter',
    kind: 'timer',
    waitEventId: 'lost',
    seconds: 2,
    order: 2
  };
  d.behaviorSteps.push(action);
  for (const policy of ['cancel', 'keep', 'object']) {
    action.timerPolicy = policy;
    const sim = meet(s);
    changes(sim, [ev('heard'), ev('seen', 1)], 2);
    assert.equal(run(sim).at, policy === 'cancel' ? 'chase' : 'search');
  }
  action.timerPolicy = 'keep';
  const sim = meet(s);
  changes(sim, ev('heard'));
  sim.changeTimer(sim.q.timers.find((a) => a.stepId === action.id).uid, 4);
  changes(sim, ev('seen', 1), 3);
  assert.equal(run(sim).at, 'chase');
  sim.advance(1);
  assert.equal(run(sim).at, 'search');
  const schedule = meet();
  changes(schedule, { ...ev('heard', 0.25), interval: 0.25, count: 4 }, 1);
  assert.deepEqual(
    schedule.log.filter((e) => e.kind === 'event').map((e) => e.time),
    [0.25, 0.5, 0.75, 1]
  );
  const stable = original();
  stable.behavior.transitions.push({
    id: 'stable',
    from: 'patrol',
    to: 'chase',
    trigger: 'condition',
    condition: 'compare',
    inputId: 'power',
    value: true,
    held: 1.35,
    machineId: 'main'
  });
  const hold = meet(stable);
  changes(
    hold,
    [
      edit('value', { inputId: 'power', value: false, time: 0.5 }),
      edit('value', { inputId: 'power', value: true, time: 0.8 })
    ],
    2.14
  );
  assert.equal(run(hold).at, 'patrol');
  hold.advance(0.01);
  assert.equal(run(hold).at, 'chase');
}
console.log('PASS timer ownership counterexample, live timer edits, fixed repeats and sustained conditions');
{
  const s = original(),
    d = s.behavior;
  const p = B.find(d.behaviorPlans, 'watch');
  p.resume = 'continue';
  const priority = B.find(d.behaviorPlans, 'dive');
  priority.priority = 90;
  const sim = meet(s);
  changes(
    sim,
    [
      ev('heard'),
      edit('enable', { solutionId: 'dive', value: true, time: 1 }),
      edit('enable', { solutionId: 'dive', value: false, time: 3 })
    ],
    3.5
  );
  const r = sim.run(sim.actor('sound-01'), 'watch');
  assert.equal(r.at, 'investigate');
  assert.equal(r.path[0].entered, 2);
  assert.equal(sim.q.timers.find((t) => t.edge === 'timeout').due, 5);
  sim.advance(1.5);
  assert.equal(r.at, 'back');
  assert(sim.log.some((e) => e.kind === 'interrupt' && e.by === 'dive'));
  assert(sim.log.some((e) => e.kind === 'resume'));
  assert.equal(sim.actor('sound-player').channels.size, 3);
  p.interruptEventId = 'alert';
  const guard = meet(s);
  changes(guard, edit('enable', { solutionId: 'dive', value: true }));
  assert.equal(guard.actor('sound-01').channels.get('移动').id, 'watch');
  changes(guard, ev('alert'));
  assert.equal(guard.actor('sound-01').channels.get('移动').id, 'dive');
}
console.log('PASS parallel channels, explicit preemption permissions and remaining time on resume');
{
  const s = original(),
    d = s.behavior;
  const tree = B.find(d.machines, 'search-tree');
  tree.sampling = 'interval';
  tree.interval = 0.25;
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
  const sim = meet(s, { history: 40 }),
    first = sim.snapshot();
  sim.advance(3);
  const log = sim.log.filter((a) => a.kind === 'node' && a.nodeId === 'coin').map((a) => a.reason);
  assert.equal(log.length, 13);
  assert(new Set(log).size > 1);
  sim.restore(first);
  sim.advance(3);
  assert.deepEqual(
    sim.log.filter((a) => a.kind === 'node' && a.nodeId === 'coin').map((a) => a.reason),
    log
  );
  const next = meet(s);
  next.addActor({ id: 'unrelated', kind: 'actor', name: '另一条鱼', capsuleId: 'fish', x: 0, y: 0 });
  next.advance(3);
  assert.deepEqual(
    next.log
      .filter((a) => a.kind === 'node' && a.actor === 'sound-01' && a.nodeId === 'coin')
      .map((a) => a.reason),
    log
  );
  const hub = new B.Simulation(original(), 'sound', { history: 20 });
  hub.step('transition');
  assert.equal(hub.q.time, 2);
  assert.equal(run(hub).at, 'investigate');
  const position = hub.snapshot();
  hub.step('transition');
  assert.equal(hub.q.time, 4);
  hub.restore(position);
  hub.step('transition');
  assert.equal(hub.q.time, 4);
  hub.step('into');
  assert.equal(hub.log.at(-1).kind, 'call');
  assert.equal(hub.q.depth, 1);
  hub.step('out');
  assert.equal(hub.log.at(-1).kind, 'return');
  assert.equal(hub.q.depth, 0);
  hub.back();
  assert.equal(hub.q.depth, 1);
  assert.equal(run(hub).values.get('allow'), false);
}
console.log('PASS seeded sampling, isolation from unrelated actors, nested call stepping and local values');

{
  const s = original(),
    d = s.behavior;
  d.behaviorSteps.push(
    { id: 'local-wait', stateId: 'approach', kind: 'wait', seconds: 0.25, when: 'enter', order: 1 },
    {
      id: 'local-write',
      stateId: 'approach',
      kind: 'increase',
      inputId: 'investigations',
      amount: 7,
      when: 'enter',
      order: 2
    },
    {
      id: 'local-next',
      stateId: 'approach',
      kind: 'goto',
      targetStateId: 'listen-here',
      when: 'enter',
      order: 3
    },
    { id: 'call-local', stateId: 'patrol', kind: 'call', targetId: 'focus', when: 'enter', order: 1 }
  );
  const sim = meet(s);
  sim.advance(0.2);
  assert(run(sim).calls.has('call-local'));
  sim.advance(0.05);
  assert.equal(sim.q.stop, undefined);
  assert.equal(run(sim).values.get('investigations'), 0);
  const completed = sim.log.find((a) => a.kind === 'return' && a.result === '已到达');
  assert.equal(completed.time, 0.25);
  assert.equal(completed.values.get('investigations'), 7);
  assert.equal(run(sim).waiting.length, 0);
  const rec = original();
  rec.behavior.behaviorSteps.push({
    id: 'nested',
    stateId: 'patrol',
    kind: 'call',
    targetId: 'main',
    when: 'enter'
  });
  assert.match(meet(rec).q.stop.reason, /循环调用.*沉船外巡逻.*沉船外巡逻/);
}
{
  const s = original(),
    d = s.behavior;
  d.behaviorPlans[0].resume = 'continue';
  B.find(d.behaviorPlans, 'dive').priority = 99;
  const sim = meet(s);
  changes(
    sim,
    [
      ev('heard'),
      edit('sense', { senseId: 'eyes', subjectId: 'sound-player', value: true, time: 1 }),
      edit('enable', { solutionId: 'dive', value: true, time: 2 }),
      edit('sense', { senseId: 'eyes', subjectId: 'sound-player', value: false, time: 3 }),
      edit('enable', { solutionId: 'dive', value: false, time: 10 })
    ],
    10
  );
  assert(sim.log.some((a) => a.kind === 'resume' && a.mode === 'restart'));
  assert.equal(sim.run(sim.actor('sound-01'), 'watch').at, 'patrol');
}
console.log('PASS precise nested state waits, local writes, recursion paths and expired target recovery');

{
  for (const [policy, expected] of [
    ['pause', 4],
    ['restart', 5]
  ]) {
    const s = original(),
      d = s.behavior;
    d.behaviorSteps.push({
      id: 'echo',
      stateId: 'patrol',
      kind: 'timer',
      seconds: 3,
      when: 'enter',
      timerPolicy: policy,
      waitEventId: 'alert'
    });
    const sim = meet(s);
    changes(sim, [ev('heard', 1), edit('state', { stateId: 'patrol', time: 2 })], 2);
    assert.equal(sim.q.timers.filter((t) => t.stepId === 'echo').length, 1);
    assert.equal(sim.q.timers.find((t) => t.stepId === 'echo').due, expected);
  }
  const s = original();
  s.behavior.behaviorSteps.push(
    { id: 'first', stateId: 'patrol', kind: 'wait', when: 'enter', order: 1, seconds: 8, deadline: 3 },
    { id: 'next', stateId: 'patrol', kind: 'increase', inputId: 'investigations', when: 'enter', order: 2 }
  );
  const sim = meet(s);
  sim.changeTimer(sim.q.timers.find((a) => a.due === 8).uid, 1.25);
  sim.advance(1.25);
  assert.equal(run(sim).values.get('investigations'), 1);
  assert.equal(sim.q.timers.filter((a) => a.stepId === 'first').length, 0);
  const late = meet(s);
  late.advance(5);
  assert.equal(run(late).values.get('investigations'), 0);
  assert(late.log.some((a) => a.stepId === 'first' && a.result === 'failure'));
}
console.log('PASS paused versus restarted clocks, wait overrides and deadline cleanup');
