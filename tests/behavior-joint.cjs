'use strict';
const { assert, blank, X, P } = require('./support/level-model.cjs');
const B = window.SB;
const L = window.LD;
const level = X.preview(blank(), B.jointLevel()),
  merge = X.preview(level.result, B.jointSample()),
  s = merge.result,
  d = s.behavior;
const by = (k, id) => B.find(d[k], id);
const get = (rows, key) => rows.find((a) => a.name === key);
const fish = get(s.levelDesign.objects, '巡游鱼 02'),
  first = get(s.levelDesign.objects, '巡游鱼 01');
const start = (state = s) => new L.Walk(state, { journeyId: state.levelDesign.journeys[0].id, seed: 7 });
const door = s.levelDesign.passages.find((a) => a.name === '引擎室门').doorId;
const input = (name) => get(d.behaviorInputs, name);
const instance = (w, o = fish) => w.joint.sim.actor(o.id);
const run = (w) => instance(w).runs[0];
const phase = (w) => by('states', run(w).at)?.name;
const coords = (w, o = fish) => window.LD.xy(w.object(o.id));
assert.deepEqual(level.problems, []);
assert.deepEqual(merge.problems, []);
assert.equal(B.effective(s, first).local, undefined);
assert.equal(B.effective(s, fish).local.walk, true);
assert.deepEqual(P.normalize(s), s);
const delayed = X.preview(blank(), B.jointSample());
assert(delayed.warnings.some((a) => a.includes('待解析')));
assert(B.checks(delayed.result).some((a) => a.message.includes('待解析')));
const resolved = X.preview(delayed.result, B.jointLevel());
assert(!resolved.result.behavior.behaviorOverrides[0].objectSource);
assert.equal(
  resolved.result.behavior.behaviorOverrides[0].objectId,
  get(resolved.result.levelDesign.objects, '巡游鱼 02').id
);
const bundle = X.exportData(s, 'behavior', { scope: 'behaviorPlans', ids: [d.behaviorPlans[0].id] });
assert.equal(bundle.behaviorLinks.length, 7);
assert(!bundle.objects);
assert(!X.preview(s, bundle).changed);
assert(!X.preview(s, B.jointSample()).changed);
const base = structuredClone(s);
base.snapshots = [{ id: 'baseline', name: '原始联动', data: structuredClone(s) }];
base.behavior.behaviorLinks.find((a) => a.kind === 'point').px = 51.75;
const patch = X.delta(base, 'behavior', { snapshot: 'baseline' });
assert.equal(patch.behaviorLinks.length, 1);
assert.equal(X.preview(s, patch).result.behavior.behaviorLinks.find((a) => a.kind === 'point').px, 51.75);
const copy = structuredClone(s);
B.copyOverrides(copy.behavior, new Map([[fish.id, first.id]]));
assert.equal(copy.behavior.behaviorLinks.length, 14);
assert.deepEqual(P.normalize(copy), copy);
B.override(copy, first, {});
B.reconcile(copy);
assert.deepEqual(copy, s);
const broken = structuredClone(s);
broken.behavior.behaviorLinks.find((a) => a.kind === 'event').inputId = input('听觉范围（米）').id;
assert.throws(() => P.normalize(broken), /行为事件/);
const task = B.task(s, {
  kind: 'edit',
  scope: 'instance',
  planId: d.behaviorPlans[0].id,
  objectId: fish.id,
  goal: '调整听觉',
  inputIds: [input('听觉范围（米）').id],
  source: s.exchange.source
});
assert(task.text.includes('引擎室警报'));
const preview = X.preview(
  s,
  {
    ...X.defaults,
    workspace: 'behavior',
    mode: 'delta',
    taskId: task.record.id,
    source: s.exchange.source,
    behaviorOverrides: [
      { id: d.behaviorOverrides[0].id, values: [{ inputId: input('听觉范围（米）').id, value: 5 }], walk: false }
    ],
    behaviorLinks: [{ id: d.behaviorLinks[0].id, key: '错误目标' }]
  },
  { behaviorTask: task.record }
);
assert.equal(preview.denied.length, 2);
assert.equal(preview.result.behavior.behaviorOverrides[0].walk, true);
assert.deepEqual(preview.result.behavior.behaviorLinks, d.behaviorLinks);
console.log(
  'PASS opt-in binding, object copy and reset, typed links, deferred matching, transfer, delta, protected AI input'
);

const original = structuredClone(s);
const legacy = start(level.result);
assert(!legacy.joint);
assert(!legacy.q.joint);
const w = start();
assert(w.joint);
assert.equal(phase(w), '巡逻');
assert.equal(run(w).values.get(input('听觉范围（米）').id), 12);
assert(!instance(w, first)?.runs.length);
assert.deepEqual(coords(w), coords(legacy));
w.advance(1);
assert.equal(phase(w), '调查');
w.advance(3);
assert.equal(phase(w), '追踪');
assert(w.q.states.get('警报'));
assert.equal(w.q.doors.get(door), 'open');
assert(w.q.queue.some((t) => t.at === 6));
assert(w.log.some((r) => r.type === 'behavior' && r.motion === 'path'));
const checkpoint = w.checkpoint('关门前');
const atFour = structuredClone(w.q);
w.advance(2);
assert.equal(w.q.doors.get(door), 'closed');
w.advance(1);
assert.equal(phase(w), '搜索');
w.advance(2);
assert.equal(phase(w), '返回');
w.advance(7);
assert.equal(phase(w), '巡逻');
assert(!w.q.states.get('警报'));
assert.equal(w.q.doors.get(door), 'open');
legacy.advance(16);
assert.deepEqual(coords(legacy, first), coords(w, first));
const end = structuredClone(w.q),
  log = structuredClone(w.log);
w.restore(checkpoint.index);
assert.deepEqual(w.q, atFour);
assert.equal(phase(w), '追踪');
assert.equal(w.q.doors.get(door), 'open');
for (const n of [2, 1, 2, 7]) w.advance(n);
assert.deepEqual(w.q, end);
assert.deepEqual(w.log, log);
w.restart();
assert.equal(phase(w), '巡逻');
assert.deepEqual(s, original);
console.log(
  'PASS level + simulation share time, detour, alarm and delayed door, complete rewind, replay and restart; second patrol remains fixed'
);

const tune = (fn) => {
  const scene = structuredClone(s),
    b = scene.behavior,
    l = scene.levelDesign;
  const point = b.behaviorLinks.find((a) => a.kind === 'point'),
    a = B.find(b.behaviorSteps, point.stepId);
  const wall = get(l.objects, '涡轮外壳');
  fn({ scene, b, l, point, a, wall });
  return scene;
};
for (const [result, edit] of [
  ['blocked', ({ point }) => Object.assign(point, { px: 51, py: 29 })],
  [
    'unreachable',
    ({ wall, l }) => {
      l.levels[0].boundary = [
        [42, 23.2],
        [58, 23.2],
        [58, 36],
        [42, 36]
      ];
      l.objects.push({ ...wall, id: 'sealed', name: '封舱', kind: 'rect', x: 52, y: 30, w: 1, h: 17 });
    }
  ],
  ['timeout', ({ a }) => (a.deadline = 0.25)]
]) {
  const mock = tune(edit);
  const test = start(mock);
  test.advance(1.5);
  const end = instance(test).outcome;
  assert.equal(end.result, result);
  assert.equal(end.time, result === 'timeout' ? 1.25 : 1.1);
  assert.equal(instance(test).motion, undefined);
  assert(!test.q.block);
  assert(!run(test).waiting.length);
}
{
  const doc = tune(({ l, wall, a, point }) => {
    Object.assign(point, { px: 51, py: 29 });
    a.onFailure = 'retry';
    l.triggers.push({
      id: 'unblock',
      name: '卸下外壳',
      levelId: l.levels[0].id,
      event: { type: 'timer', seconds: 1.35 },
      once: true,
      responses: [{ type: 'disable', target: { kind: 'object', ref: wall.id } }]
    });
  });
  const t = start(doc);
  t.advance(1.4);
  assert.equal(instance(t).motion.retry, 1.6);
  const last = coords(t);
  t.advance(0.35);
  assert.notDeepEqual(coords(t), last);
  t.advance(1.5);
  assert.equal(instance(t).outcome.result, 'success');
  const recovering = start(
    tune(({ a, point }) => {
      Object.assign(point, { px: 51, py: 29 });
      a.onFailure = 'return';
    })
  );
  recovering.advance(1.1);
  assert.equal(instance(recovering).motion.mode, 'return');
  recovering.advance(0.2);
  assert.equal(instance(recovering).outcome.result, 'success');
}
console.log(
  'PASS stationary blocker, sealed deck, precise action timeout, retry after a live obstacle is removed and automatic return'
);
{
  const mock = tune(({ b }) => (b.transitions[0].condition = 'manual'));
  const t = start(mock);
  t.advance(3);
  assert.equal(t.q.pending.kind, 'behavior');
  assert.equal(t.q.t, 1);
  const cursor = t.cursor;
  const pending = structuredClone(t.q);
  t.perform({ type: 'answer', value: 'yes' });
  assert.equal(phase(t), '调查');
  t.restore(cursor);
  assert.deepEqual(t.q, pending);
  t.perform({ type: 'answer', value: 'no' });
  assert.equal(phase(t), '巡逻');
  assert(!t.q.pending);
  assert(!t.q.joint.pending);
  const ans = L.recordRun(t);
  assert.equal(ans.inputs.at(-1).action.value, 'no');
  const saved = structuredClone(mock);
  saved.levelDesign.runs.push(ans);
  assert.deepEqual(P.normalize(saved).levelDesign.runs[0], ans);
}
{
  const mock = tune(({ b, l }) => {
    l.triggers = [];
    const base = { overrideId: b.behaviorOverrides[0].id, planId: b.behaviorPlans[0].id };
    for (const [kind, key, more] of [
      ['stop', '休眠'],
      ['start', '唤醒'],
      ['set', '下潜', { inputId: input('听觉范围（米）').id, value: 7 }]
    ]) {
      b.behaviorLinks.push({ ...base, id: kind, kind, key, ...more });
    }
  });
  const t = start(P.normalize(mock)),
    signal = (key) => t.perform({ type: 'signal', key });
  signal('听见异响');
  assert.equal(phase(t), '巡逻');
  signal('下潜');
  assert.equal(run(t).values.get(input('听觉范围（米）').id), 7);
  signal('休眠');
  assert.equal(run(t).enabled, false);
  const at = coords(t);
  t.advance(1);
  assert.deepEqual(coords(t), at);
  signal('唤醒');
  t.advance(0.5);
  assert.notDeepEqual(coords(t), at);
  signal('近处声响');
  assert.equal(phase(t), '调查');
  const branch = structuredClone(mock);
  branch.behavior.behaviorOverrides[0].walk = false;
  const other = start(branch);
  assert(!other.joint);
  other.advance(1);
  const baseline = start(level.result);
  baseline.advance(1);
  assert.deepEqual(coords(other), coords(baseline));
}
console.log(
  'PASS manual question rewinds without the old answer, saved evidence, exact keys, parameter, start, stop and explicit opt-out'
);
{
  const base = start(),
    track = base.joint.tracks.get(fish.id);
  const raw = { x: 52, y: 32 },
    off = { x: 47, y: 26 };
  const expected = {
    leave: L.xy(track.at(1)),
    nearest: [45, 26],
    next: [45, 32],
    start: [52, 32],
    spawn: [52, 32]
  };
  for (const mode of Object.keys(B.backTo)) {
    const p = B.home(track, off, 1, mode, raw);
    assert.deepEqual(p.point, expected[mode]);
    if (p.time != null) assert(L.dist(L.xy(track.at(p.time)), p.point) < 1e-5);
    const mock = tune(({ b }) => {
      const back = get(b.states, '返回');
      b.behaviorSteps.find((a) => a.stateId === back.id).backTo = mode;
    });
    const t = start(mock);
    t.advance(18);
    assert.equal(phase(t), '巡逻', mode);
    const at = t.frames.find(
      (f) => f.t > 9 && f.q.joint.actors.find((o) => o.id === fish.id).runs[0].at === get(d.states, '巡逻').id
    );
    const pose = at.q.joint.actors.find((o) => o.id === fish.id);
    const dest = B.home(track, pose, 1, mode, raw);
    assert(L.dist(L.xy(pose), dest.point) < 0.06, mode);
  }
  assert.deepEqual(B.home(track, off, 1, 'spawn', { x: 48, y: 29 }).point, [48, 29]);
  const mock = tune(({ l, b, a, point }) => {
    l.triggers = [];
    a.travel = 'flee';
    a.distance = 6;
    a.speed = 2;
    a.turnSpeed = 60;
    point.px = 51;
    point.py = 32;
    b.behaviorOverrides[0].initialId = get(d.states, '调查').id;
  });
  const t = start(mock);
  const pos = coords(t);
  t.advance(0.5);
  assert(Math.abs(L.dist(pos, coords(t)) - 1) < 0.0001);
  assert(L.dist(coords(t), [51, 32]) > L.dist(pos, [51, 32]));
}
console.log('PASS five return targets use the live patrol clock, startup override and escape direction');

assert.deepEqual(B.jointLevel(), require('../docs/ai/examples/engine-room.level.json'));
assert.deepEqual(B.jointSample(), require('../docs/ai/examples/engine-room.behavior.json'));
{
  const s = require('./support/behavior-profiles.cjs').fishProfiles();
  const d = s.behavior,
    planId = d.behaviorPlans[0].id,
    sample = d.behaviorExperiments[0],
    second = s.levelDesign.objects.find((a) => a.name === '巡游鱼 02');
  const profiles = B.levelProfiles(s, planId).slice(0, 2);
  const exp = B.append(d.behaviorExperiments, {
    planId,
    name: '两条鱼的听觉范围',
    caseIds: sample.caseIds,
    profiles
  });
  const run = new B.Experiment(s, exp);
  const complete = (e) => {
    while (e.status === 'running') e.step();
    return e.report();
  };
  assert.deepEqual(
    profiles.map((p) => p.values.find((a) => a.inputId === sample.inputId).value),
    [10, 4]
  );
  const speed = get(d.behaviorInputs, '游速').id;
  assert.deepEqual(
    profiles.map((p) => p.values.find((a) => a.inputId === speed).value),
    [2.5, 3.5]
  );
  assert(!JSON.stringify(profiles).includes(second.id));
  B.override(s, second, {});
  assert.deepEqual(
    complete(run).samples.map((a) => a.status),
    ['pass', 'fail']
  );
  assert.deepEqual(
    complete(new B.Experiment(s, { ...exp, plans: sample.plans })).samples.map((a) => a.status),
    ['pass', 'fail', 'fail', 'fail']
  );
  assert.equal(complete(new B.Experiment(s, { ...exp, inputId: sample.inputId, values: [10] })).stats.pass, 2);
  run.save(s, '实例对照');
  P.normalize(s);
  const file = X.exportData(s, 'behavior', { scope: 'behaviorExperiments', ids: [exp.id] });
  const target = X.preview(blank(), file);
  assert.deepEqual(target.problems, []);
  assert.deepEqual(target.result.levelDesign, blank().levelDesign);
  const captured = target.result.behavior.behaviorExperiments[0];
  assert.notEqual(captured.profiles[0].initialId, profiles[0].initialId);
  assert.deepEqual(
    complete(new B.Experiment(target.result, captured)).samples.map((a) => a.status),
    ['pass', 'fail']
  );
  const transfer = X.preview(blank(), X.exportData(s, 'behavior'));
  assert.deepEqual(transfer.problems, []);
  const retry = complete(B.retryArchived(transfer.result, transfer.result.behavior.behaviorResults[0]));
  assert.equal(retry.stats.fail, 1);
  assert.equal(retry.stats.size, 1);
  assert.equal(retry.samples[0].variation.profile.name, profiles[1].name);
  profiles[0].initialId = d.states.find((a) => a.machineId !== d.behaviorPlans[0].mainId).id;
  assert.throws(() => P.normalize(s), /初始状态/);
  console.log(
    'PASS level profile snapshots, text and local attribute overrides, independent plan/parameter axes, portable experiment and replay of remapped failures'
  );
}
{
  const s = structuredClone(merge.result),
    d = s.behavior;
  const main = d.behaviorPlans[0];
  Object.assign(main, { resume: 'continue', interrupt: 'pause' });
  const evade = B.plan(d, '被水流推开');
  evade.priority = 100;
  for (const p of [main, evade]) B.append(d.behaviorChannels, { planId: p.id, name: '移动', mode: 'exclusive' });
  const flow = B.state(d, evade.mainId, '漂移');
  B.append(d.behaviorSteps, {
    kind: 'move',
    speed: 0.5,
    when: 'enter',
    destination: '54，32',
    order: 1,
    stateId: flow.id
  });
  const action = d.behaviorSteps.find((a) => a.kind === 'move');
  action.deadline = 0.8;
  const session = start(P.normalize(s));
  session.advance(1.2);
  const sim = session.joint.sim,
    swimmer = sim.actor(fish.id),
    watch = sim.run(swimmer, main.id);
  sim.enable(swimmer, evade.id, true);
  session.advance(1);
  assert(watch.paused.motion);
  assert.equal(swimmer.motion.plan, evade.id);
  sim.enable(swimmer, evade.id, false);
  session.advance(0.1);
  assert.equal(swimmer.motion.plan, main.id);
  assert(swimmer.motion.path.length > 1);
  assert.equal(watch.waiting[0].deadline, 2.8);
  session.advance(0.55);
  assert.equal(swimmer.outcome.time, 2.8);
  assert.equal(swimmer.outcome.result, 'timeout');
  console.log(
    'PASS a higher priority swimmer takes the movement channel, then a fresh path and the original remaining deadline resume'
  );
}

{
  const left = X.preview(blank(), B.jointLevel()).result;
  const src = X.preview(left, B.jointSample()).result;
  let n = 0;
  for (const seed of [1, 70, 257]) {
    const w = new L.Walk(src, { journeyId: src.levelDesign.journeys[0].id, seed });
    w.advance(6, { auto: true });
    const stop = w.cursor;
    w.advance(25, { auto: true });
    const prior = structuredClone(w.log);
    const times = w.log.filter((a) => a.behaviorKind === 'transition').map((a) => [a.t, a.text]);
    assert.deepEqual(
      times.map((a) => a[0]),
      [1, 4, 7, 9, 10.9]
    );
    assert(!w.q.block && w.q.finished);
    const after = structuredClone(w.q);
    w.restore(stop);
    w.advance(25, { auto: true });
    assert.deepEqual(w.q, after);
    assert.deepEqual(w.log, prior);
    n++;
  }
  console.log('PASS complete automatic journey, duration, 3 seeds and door checkpoint reruns', n);
}
for (const n of [5, 30, 100]) {
  const trial = structuredClone(s),
    t = trial.behavior,
    z = trial.levelDesign;
  z.triggers = [];
  const original = z.patrols.find((a) => a.objectId === fish.id);
  for (let i = 1; i < n; i++) {
    const id = 'load-' + i;
    z.objects.push({ ...fish, id, name: '巡游鱼 ' + id });
    z.patrols.push({ ...original, id: 'track' + i, objectId: id });
    B.copyOverrides(t, new Map([[fish.id, id]]));
  }
  P.normalize(trial);
  const now = performance.now(),
    w = start(trial);
  w.advance(0.5);
  const point = w.cursor;
  w.advance(0.5);
  const elapsed = Math.round(performance.now() - now),
    q = structuredClone(w.q);
  assert.equal(w.joint.status().length, n);
  assert(!w.q.block);
  assert.equal(w.q.t, 1);
  w.restore(point);
  w.advance(0.5);
  assert.deepEqual(w.q, q);
  console.log(n, 'actors / 1s joint fixed patrol in', elapsed, 'ms. rewind and replay identical');
}
