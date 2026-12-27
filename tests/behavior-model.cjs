const { assert, P, old, blank, ship } = require('./support/level-model.cjs');
const B = window.SB;
for (let version = 2; version <= 7; version++) {
  const before = old(version);
  if (version === 7) {
    Object.assign(before, ship(), { version });
    delete before.behavior;
    delete before.progression;
    delete before.economy;
  }
  before.snapshots = [{ id: 'saved', name: '历史', data: structuredClone(before) }];
  const original = structuredClone(before),
    upgraded = P.normalize(before);
  assert.deepEqual(before, original);
  for (const s of [upgraded, upgraded.snapshots[0].data]) {
    assert.equal(s.version, 12);
    assert.deepEqual(s.behavior, B.empty());
    assert.deepEqual(P.normalize(s), s);
  }
}
const project = ship(),
  d = project.behavior;
const cap = project.items.find((i) => i.title === '巡游鱼'),
  [a, b] = project.levelDesign.objects.filter((o) => o.capsuleId === cap.id);
const original = structuredClone(project.levelDesign),
  count = project.instances.length;
const plan = B.plan(d, '警戒巡逻'),
  graph = d.machines[0];
assert.equal(d.behaviorBindings.length, 0);
const first = B.state(d, graph.id, '巡逻', 12, 6),
  last = B.state(d, graph.id, '调查', 220, 6);
const dist = B.input(d, plan.id, '距离', 'number', 6);
const alarm = B.input(d, plan.id, '听见异响', 'event');
const edge = B.transition(d, first, last, {
  eventId: alarm.id,
  condition: 'compare',
  inputId: dist.id,
  op: 'lte',
  value: 8
});
const step = B.step(d, first.id, 'during', '沿路线游动', cap.id);
assert.equal(graph.initialId, first.id);
B.bind(d, cap.id, plan.id);
B.bind(d, cap.id, plan.id);
assert.equal(d.behaviorBindings.length, 1);
const shy = B.copyPlan(d, plan.id, '胆小型');
const alt = B.bind(d, cap.id, shy.id);
assert.equal(B.effective(project, a).plan.id, plan.id);
assert.equal(B.effective(project, b).plan.id, plan.id);
B.override(project, a, { initialId: last.id, values: [{ inputId: dist.id, value: 3 }] });
assert.equal(B.effective(project, a).initialId, last.id);
assert.equal(B.effective(project, a).values.get(dist.id), 3);
assert.equal(B.effective(project, b).values.get(dist.id), 6);
assert.equal(B.effective(project, b).initialId, first.id);
B.override(project, b, { planId: shy.id });
assert.equal(B.effective(project, b).plan.id, shy.id);
const other = B.scene(d, shy.mainId);
assert.notEqual(other.states[0].id, first.id);
assert.equal(other.transitions[0].from, other.states[0].id);
assert.equal(other.transitions[0].eventId, other.inputs.find((r) => r.kind === 'event').id);
assert.equal(other.steps[0].capsuleId, cap.id);
other.states[0].name = '警惕';
assert.equal(first.name, '巡逻');
assert.deepEqual(P.normalize(project), project);
assert.deepEqual(project.levelDesign, original);
assert.equal(project.instances.length, count);
B.override(project, a, {});
B.makeDefault(d, alt);
assert.equal(B.effective(project, a).plan.id, shy.id);
assert.equal(B.effective(project, b).plan.id, shy.id);
assert.equal(d.behaviorOverrides.length, 1);
const copy = structuredClone(project);
B.detach(copy.behavior, new Set([cap.id]));
assert.equal(copy.behavior.behaviorBindings.length, 0);
assert.equal(copy.behavior.behaviorPlans.length, 2);
assert(!copy.behavior.behaviorSteps.some((r) => r.capsuleId));
B.reconcile(copy);
assert.equal(copy.behavior.behaviorOverrides.length, 0);
assert.deepEqual(P.normalize(copy), copy);
const bad = (fn) => {
  const t = structuredClone(project);
  fn(t.behavior);
  assert.throws(() => P.normalize(t), /行为|状态|转换|事件|覆盖|参数/);
};
bad((x) => x.states.push({ ...first }));
bad((x) => (x.transitions[0].to = other.states[0].id));
bad((x) => (x.transitions[0].seconds = -1));
bad((x) => (x.behaviorBindings[0].primary = true));
bad((x) => (x.states[0].x = '1'));
bad((x) => (x.transitions[0].eventId = dist.id));
bad((x) => (x.behaviorOverrides[0].objectId = 'missing'));
bad((x) => (x.states[0].runtime = true));
assert.equal(Object.hasOwn(project.behavior, 'runtime'), false);
console.log(
  'PASS v2–v7 upgrade and snapshots, independent plan copies, shared identities, overrides and invalid references'
);
// A v8 build from before SB-01 must also stop on a behavior field found only in history.
const saved = structuredClone(project);
const current = blank();
delete current.behavior;
try {
  delete window.SB;
  assert.throws(() => P.normalize(project), /状态与行为/);
  assert.throws(
    () => P.normalize({ ...current, snapshots: [{ name: '保护', id: 's', data: project }] }),
    /状态与行为/
  );
  assert.deepEqual(project, saved);
  assert(!Object.hasOwn(P.normalize(current), 'behavior'));
} finally {
  window.SB = B;
}
assert.deepEqual(P.normalize(current).behavior, B.empty());
assert.throws(() => P.normalize({ ...current, behavior: null }), /行为/);
const clip = B.selection(B.scene(d, graph.id), new Set([first.id, last.id]));
assert.throws(() => B.paste(d, clip, shy.mainId), /依赖/);
const pasted = B.paste(d, clip, shy.mainId, true);
assert.equal(pasted.length, 2);
assert(d.transitions.some((r) => r.from === pasted[0] && r.to === pasted[1] && r.eventId !== alarm.id));
assert.deepEqual(P.normalize(project), project);
B.remove(d, { states: new Set([pasted[0]]) });
assert(!d.transitions.some((r) => r.from === pasted[0]));
assert(!d.behaviorSteps.some((r) => r.stateId === pasted[0]));
assert.deepEqual(P.normalize(project), project);
console.log(
  'PASS unsupported workspaces including historical snapshots are never rewritten, paste remaps dependencies and cascades'
);
