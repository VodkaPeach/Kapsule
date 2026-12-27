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
const plan = d.behaviorPlans[0],
  inputs = d.behaviorInputs,
  duration = get(inputs, '调查时长'),
  limit = get(inputs, '听觉范围（米）');
const options = {
  source: s.exchange.source,
  goal: '调整调查时长',
  planId: plan.id,
  scope: 'instance',
  objectId: fish.id,
  inputIds: [duration.id, limit.id]
};
const request = B.task(s, options);
const task = JSON.parse(JSON.stringify(request.record));
assert(request.text.includes('调查时长') && !request.text.includes(first.id));
function reply(r, extra) {
  return { ...X.defaults, workspace: 'behavior', mode: 'delta', source: r.source, taskId: r.id, ...extra };
}
{
  const only = JSON.parse(JSON.stringify(B.task(s, { ...options, inputIds: [duration.id] }).record));
  const reopened = P.normalize(JSON.parse(JSON.stringify(s)));
  const search = d.behaviorSteps.find((row) => row.stateId === get(d.states, '搜索').id && row.speed);
  const file = reply(only, {
    behaviorOverrides: [{ id: only.rights[0].id, values: [{ inputId: duration.id, value: 8 }] }],
    behaviorSteps: [{ id: search.id, speed: 999 }]
  });
  assert.equal(B.effective(reopened, fish).values.get(duration.id), 5);
  const accepted = X.preview(reopened, file, { behaviorTask: only });
  assert.equal(accepted.denied.length, 1);
  assert.deepEqual(accepted.problems, []);
  assert.equal(B.effective(accepted.result, fish).values.get(duration.id), 8);
  assert.equal(B.effective(accepted.result, first).values.get(duration.id), 5);
  assert.deepEqual(accepted.result.behavior.behaviorSteps, d.behaviorSteps);
  assert.deepEqual(accepted.result.behavior.behaviorInputs, inputs);
  assert.equal(X.preview(accepted.result, file, { behaviorTask: only }).changed, false);
  console.log('PASS restored task allows the 5 to 8 second change for 02 alone, never edits shared search');
}
const response = reply(task, {
  behaviorOverrides: [
    {
      id: task.rights[0].id,
      values: [
        { inputId: duration.id, value: 2 },
        { inputId: limit.id, value: 8 }
      ],
      walk: false
    }
  ],
  states: [{ id: d.states[0].id, x: 900 }],
  behaviorInputs: [{ id: duration.id, value: 999 }]
});
const baseline = structuredClone(s);
d.states[0].x = -420;
d.behaviorOverrides[0].values[0].value = 11;
const opt = { behaviorTask: task };
const c = X.preview(s, response, opt);
assert.equal(c.denied.length, 3);
assert.equal(c.conflicts.length, 1);
assert.equal(c.taskChoices.length, 2);
assert.equal(B.effective(c.result, fish).values.get(limit.id), 11);
assert.equal(B.effective(c.result, fish).values.get(duration.id), 2);
assert.equal(
  B.effective(
    X.preview(s, response, { ...opt, decisions: { [c.conflicts[0].t]: 'remote' } }).result,
    fish
  ).values.get(limit.id),
  8
);
const partial = X.preview(s, response, { ...opt, behaviorSkip: [c.taskChoices[1].key] });
assert.deepEqual(partial.conflicts, []);
assert.deepEqual(partial.result.behavior.states, d.states);
assert.deepEqual(partial.result.behavior.behaviorInputs, inputs);
assert.deepEqual(B.effective(partial.result, first), B.effective(s, first));
assert.deepEqual(partial.result.levelDesign, s.levelDesign);
const repeated = X.preview(partial.result, response, { ...opt, behaviorSkip: [c.taskChoices[1].key] });
assert(!repeated.changed);
const walk = start(partial.result);
walk.advance(3.2, { auto: true });
assert(walk.joint.sim.log.some((r) => r.kind === 'enter' && r.time === 3 && r.text.includes('返回')));
const sc = B.scene(d, plan.mainId);
const current = B.effective(partial.result, fish);
let run = B.begin(sc, current);
run = B.tick(sc, run, { events: [get(inputs, '听见异响').id] });
assert.equal(B.timers(sc, run)[0].at, 2);
const expired = structuredClone(baseline);
B.find(expired.behavior.behaviorInputs, duration.id).scope = 'local';
assert.throws(() => X.preview(expired, response, opt), /不再允许/);
assert.throws(() => B.task(expired, { ...options, inputIds: [duration.id] }), /勾选/);
console.log(
  'PASS independently selectable instance changes, conflict on one value, replay, actual effective timeout in both engines, immutable bindings'
);
const extra = B.task(s, {
  ...options,
  kind: 'extend',
  scope: 'behaviorPlans',
  includeLevel: false,
  includeScenes: false,
  includeCases: false
});
assert(!extra.text.includes(fish.id));
const additions = reply(extra.record, {
  states: [{ id: 'new-watch', machineId: plan.mainId, name: '安静观察', x: 290, y: 0 }],
  transitions: [
    {
      id: 'new-link',
      machineId: plan.mainId,
      from: d.states[0].id,
      to: 'new-watch',
      trigger: 'timeout',
      secondsId: duration.id,
      seconds: 4
    }
  ],
  behaviorOverrides: [{ id: 'bad', objectId: first.id, capsuleId: first.capsuleId }]
});
const expanded = X.preview(s, additions, { behaviorTask: extra.record });
assert.equal(expanded.denied.length, 1);
assert.equal(expanded.result.behavior.states.length, d.states.length + 1);
assert.equal(expanded.result.behavior.transitions.at(-1).to, expanded.result.behavior.states.at(-1).id);
assert.throws(
  () =>
    X.preview(
      s,
      { ...additions, states: [{ ...additions.states[0], machineId: 'outside' }] },
      { behaviorTask: extra.record }
    ),
  /依赖|任务/
);
P.normalize(expanded.result);
const test = X.preview(blank(), B.testSample()).result;
const td = test.behavior;
const independent = td.behaviorPlans.find((a) => a.name === '游泳');
const source = test.exchange.source;
const t = B.task(test, { source, goal: '新增用例', planId: independent.id, kind: 'cases' });
assert.equal(t.record.rights.length, 0);
const add = reply(t.record, {
  behaviorScenes: [{ ...td.behaviorScenes[0], id: 'scene', planId: independent.id }],
  behaviorCases: [{ ...td.behaviorCases[0], id: 'new-test', sceneId: 'scene', planId: independent.id }],
  states: [{ id: 'not-allowed', machineId: independent.mainId, name: '新增状态', x: 0, y: 0 }]
});
const cases = X.preview(test, add, { behaviorTask: t.record });
assert.equal(cases.denied.length, 1);
assert.equal(cases.result.behavior.behaviorCases.length, td.behaviorCases.length + 1);
assert.deepEqual(cases.result.behavior.states, td.states);
const primary = td.behaviorPlans[0],
  sample = td.behaviorCases[0];
const p = B.task(test, { source, goal: '增补检查', kind: 'extend', planId: primary.id });
assert.throws(
  () =>
    X.preview(
      test,
      reply(p.record, { states: [{ id: 'unseen', machineId: primary.mainId, name: '新增', x: 1, y: 1 }] }),
      { behaviorTask: p.record }
    ),
  /间接/
);
const ordinary = X.preview(test, {
  ...X.defaults,
  workspace: 'behavior',
  source,
  mode: 'delta',
  states: [{ id: 'new-state', machineId: primary.mainId, name: '新增', x: 1, y: 1 }]
});
assert.equal(ordinary.changes.filter((a) => a.k === 'states' && a.action === '新增').length, 2);
console.log(
  'PASS authorized extensions, cases without edit rights, dependencies and implicit inherited additions'
);
td.states[0].notes = '绝密记录';
td.behaviorObjects[0].notes = '私人坐标';
test.items[0].notes = '私人外观';
td.behaviorScenes[1].name = '其他私人场景';
const { sim, ...report } = B.runCase(test, sample.id);
const before = JSON.stringify(B.plain(sim.q));
const packet = B.failurePacket(sim, { from: 1, to: 3, sample: report });
assert.equal(JSON.stringify(B.plain(sim.q)), before);
assert.equal(packet.before.time, 1);
assert.equal(packet.after.time, 3);
assert(packet.events.every((a) => a.time >= 1 && a.time <= 3));
assert(
  packet.events.some((a) => a.kind === 'condition' && a.evidence?.some((t) => t.left === 6 && t.right === 10))
);
assert(
  packet.after.timers.length &&
    packet.before.actors.some((o) => o.plans.some((r) => r.values.length)) &&
    packet.expected.length
);
assert(packet.observed.results.length && packet.initial.length);
const analysis = B.analysisTask(sim, { from: 1, to: 3, sample: report, goal: '核对条件', source });
for (const text of ['私人', '绝密', '其他私人场景', 'behaviorVersions', 'levelDesign', 'behaviorResults'])
  assert(!analysis.text.includes(text), text);
assert(analysis.text.includes('待验证的假设'));
assert.throws(
  () =>
    X.preview(test, reply(analysis.record, { states: [{ id: td.states[0].id, name: '越界' }] }), {
      behaviorTask: analysis.record
    }),
  /分析任务/
);
const light = B.failurePacket(sim, {
  from: 2,
  to: 2,
  includeDesign: false,
  sample: report,
  includeExpected: false
});
assert(!light.design && !light.observed);
assert.throws(() => B.failurePacket(sim, { from: -1 }), /范围/);
const req = B.task(test, {
  goal: '分析',
  source,
  kind: 'analysis',
  planId: primary.id,
  includeCases: false,
  includeScenes: false,
  includeLevel: false
});
assert(!req.text.includes('其他私人场景') && !req.text.includes(sample.name));
(async () => {
  const results = await B.checkCases(
    ordinary,
    () => {},
    () => true
  );
  assert(results.some((a) => a.status === 'pass'));
  assert.equal(
    await B.checkCases(
      ordinary,
      () => {},
      () => false
    ),
    undefined
  );
  console.log(
    'PASS historical evidence window, actual conditions and timers, privacy, no write path, cancellable tests against the preview'
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
