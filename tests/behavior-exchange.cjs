const { assert, P, X, ship, blank, L } = require('./support/level-model.cjs');
const B = window.SB;
const schema = require('../docs/ai/workspace.schema.json');
for (const k of B.collections) {
  assert.deepEqual(
    Object.keys(schema.$defs[k].properties).sort(),
    ['id', 'unset', ...Object.keys(B.fields[k])].sort(),
    k
  );
}
for (const [name, make] of [
  ['minimal', B.minimal],
  ['full', B.ship],
  ['delta', B.deltaSample]
]) {
  const v = require('../docs/ai/examples/' + name + '.behavior.json');
  assert.deepEqual(make(), v);
  X.parse(v);
}
const small = X.preview(blank(), B.minimal());
assert.deepEqual(small.problems, []);
assert(!X.preview(small.result, B.minimal()).changed);
assert(small.result.behavior.states[1].x > 0);
const level = ship(),
  base = X.preview(level, B.ship());
assert.deepEqual(base.problems, []);
const s = base.result,
  d = s.behavior;
assert.equal(s.items.filter((i) => i.title === '巡游鱼').length, 1);
assert.deepEqual(level.levelDesign, s.levelDesign);
assert.equal(s.instances.length, 0);
const cap = s.items.find((i) => i.title === '巡游鱼');
assert.equal(d.behaviorBindings[0].capsuleId, cap.id);
assert(!X.preview(s, B.ship()).changed);
const edit = X.preview(s, B.deltaSample());
assert.equal(edit.counts.更新, 2);
assert(!X.preview(edit.result, B.deltaSample()).changed);
assert.equal(X.commitData(s, edit).snapshots.length, 1);
const s2 = X.commitData(s, edit);
assert.deepEqual(X.commitData(s2, X.preview(s2, B.deltaSample())), s2);
const round = X.exportData(s, 'behavior');
const external = X.preview(blank(), round);
assert.deepEqual(external.problems, []);
assert(!X.preview(external.result, round).changed);
assert.equal(external.result.levelDesign.objects.length, 0);
assert(!X.preview(s, round).changed);
const t = d.transitions[0],
  p = d.behaviorPlans[0];
for (const [scope, id] of [
  ['behaviorPlans', p.id],
  ['machines', p.mainId],
  ['selection', t.from],
  ['behaviorInputs', t.inputId]
]) {
  const file = X.exportData(s, 'behavior', { scope, ids: [id] });
  assert.equal(X.canReplace(file), scope === 'behaviorPlans');
  assert(!X.preview(s, file).changed, scope);
  const fresh = X.preview(blank(), file);
  assert.deepEqual(fresh.problems, []);
  assert(!X.preview(fresh.result, file).changed);
  if (scope === 'selection') assert.equal(file.transitions.length, 0);
}
const other = structuredClone(s);
other.behavior.transitions[0].priority = 88;
const incoming = structuredClone(round);
incoming.transitions[0].priority = 92;
incoming.transitions[0].description = '近处才触发';
const conflict = X.preview(other, incoming);
assert.equal(conflict.conflicts.length, 1);
assert.equal(conflict.result.behavior.transitions[0].priority, 88);
assert.equal(conflict.result.behavior.transitions[0].description, '近处才触发');
const resolved = X.preview(other, incoming, { decisions: { [conflict.conflicts[0].t]: 'remote' } });
assert.equal(resolved.result.behavior.transitions[0].priority, 92);
const moving = structuredClone(round);
moving.states[0].x = 789;
moving.transitions[0].curve = 24;
assert(!X.preview(s, moving).changed);
assert.equal(X.preview(s, moving, { layout: 'file' }).result.behavior.states[0].x, 789);
const add = B.copyPlan(d, p.id, '胆小型');
B.bind(d, cap.id, add.id);
const protectedPlan = structuredClone(B.scene(d, add.mainId).states);
const mine = X.exportData(s, 'behavior', { scope: 'behaviorPlans', ids: [p.id] });
mine.items.find((i) => i.id === cap.id).title = '全部改名';
const guard = X.preview(s, mine);
assert(guard.conflicts.some((c) => c.label.includes('胆小型')));
assert.equal(guard.result.items.find((i) => i.id === cap.id).title, cap.title);
const replace = X.exportData(s, 'behavior', { scope: 'behaviorPlans', ids: [p.id] });
replace.transitions.splice(1, 1);
const result = X.preview(s, replace, { mode: 'replace' });
assert.deepEqual(result.problems, []);
assert.equal(result.counts.删除, 1);
assert.deepEqual(B.scene(result.result.behavior, add.mainId).states, protectedPlan);
assert.throws(() => X.preview(s, { ...B.deltaSample(), delete: { items: ['fish'] } }), /不能彻底删除/);
assert.throws(
  () => X.preview(s, { ...B.deltaSample(), transitions: [{ id: 'timeout', seconds: 3, unset: ['seconds'] }] }),
  /unset/
);
assert.throws(
  () => X.preview(s, { ...B.deltaSample(), transitions: [{ id: 'timeout', mystery: true }] }),
  /mystery/
);
const bad = B.ship();
bad.transitions[0].to = '不存在';
assert.throws(() => X.preview(s, bad), /找不到状态/);
console.log(
  'PASS behavior file modes, duplicate import, no layout drift, explicit replacement, conflict resolution and shared dependencies'
);
const o = s.levelDesign.objects.find((o) => o.capsuleId === cap.id);
B.override(s, o, { initialId: t.to, values: [{ inputId: t.inputId, value: 2 }] });
const saved = X.exportData(s, 'behavior');
const unresolved = X.preview(blank(), saved);
assert(unresolved.warnings.some((a) => a.includes('待解析')));
assert(unresolved.result.behavior.behaviorOverrides[0].objectSource);
const del = X.preview(s, {
  ...X.defaults,
  mode: 'delta',
  source: s.exchange.source,
  workspace: 'graph',
  delete: { items: [cap.id] }
});
assert.equal(del.result.behavior.behaviorBindings.length, 0);
assert.equal(del.result.behavior.behaviorOverrides.length, 0);
assert.equal(del.result.behavior.behaviorPlans.length, 2);
assert.deepEqual(P.normalize(del.result), del.result);
const before = structuredClone(s);
const map = B.scene(d, p.mainId);
delete map.states[0].description;
map.transitions[0].priority = 73;
map.steps[0].order = 4;
B.remove(d, { transitions: new Set([map.transitions[2].id]) });
s.snapshots = [{ id: 'origin', name: '原始', data: before }];
const delta = X.delta(s, 'behavior', { snapshot: 'origin' });
assert(delta.states[0].unset.includes('description'));
const change = X.preview(before, delta);
assert.deepEqual(change.problems, []);
assert.equal(change.result.behavior.transitions.length, before.behavior.transitions.length - 1);
assert.equal(B.find(change.result.behavior.behaviorSteps, map.steps[0].id).order, 4);
assert(!Object.hasOwn(change.result.behavior.states[0], 'description'));
assert(!X.preview(change.result, delta).changed);
const changed = structuredClone(before);
changed.behavior.transitions[2].priority = 1;
assert(X.preview(changed, delta).conflicts.some((r) => r.label.includes('本地已修改')));
console.log(
  'PASS pending level overrides, shared cleanup, snapshot delta, field removal, execution order and locally edited delete'
);

const minimal = X.exportData(before, 'behavior', { excludeCapsules: before.items.map((r) => r.id) });
assert(!minimal.items.length && !minimal.groups.length);
assert.deepEqual(minimal.behaviorBindings[0].capsuleRef, {
  key: cap.id,
  name: cap.title,
  source: s.exchange.source
});
assert(!X.preview(before, minimal).changed);
const held = X.preview(blank(), minimal);
assert(!held.result.items.length);
assert(held.warnings.some((m) => m.includes('外部引用待解析')));
assert(B.pending(held.result.behavior).length > 7);
assert(!X.preview(held.result, minimal).changed);
const match = X.preview(held.result, X.exportData(before, 'behavior'));
assert(!B.pending(match.result.behavior).length);
assert.equal(match.result.behavior.behaviorOverrides.length, 1);
assert(!X.preview(match.result, minimal).changed);
const one = X.exportData(before, 'behavior', { scope: 'selection', ids: [t.to] });
const local = X.preview(blank(), one);
assert(local.result.behavior.machines[0].chartRef);
assert(!X.preview(local.result, one).changed);
assert(!X.preview(before, one).changed);
const wholeFile = X.preview(local.result, X.exportData(before, 'behavior'));
assert(!B.pending(wholeFile.result.behavior).length);
const partial = X.preview(before, {
  ...X.defaults,
  workspace: 'behavior',
  mode: 'delta',
  source: before.exchange.source,
  delete: { states: [t.to], behaviorInputs: [t.inputId] }
});
assert.equal(partial.result.behavior.behaviorOverrides.length, 0);
assert(partial.warnings.some((m) => m.includes('已失效的覆盖')));
assert(partial.changes.some((c) => c.k === 'behaviorOverrides' && c.action === '删除'));
assert.throws(
  () =>
    X.preview(before, {
      ...X.defaults,
      workspace: 'behavior',
      mode: 'delta',
      source: before.exchange.source,
      behaviorOverrides: [
        { ...before.behavior.behaviorOverrides[0], values: [{ inputId: t.inputId, value: false }] }
      ]
    }),
  /实例参数覆盖无效/
);
console.log(
  'PASS external identities, selected chart recovery, instance overrides after a partial delete and invalid incoming overrides'
);

const reviewed = X.preview(blank(), B.ship()).result;
reviewed.behavior.states[0].final = true;
reviewed.behavior.behaviorSteps[0].draft = true;
const issues = B.checks(reviewed);
for (const c of issues) B.review(reviewed.behavior, c, 'confirm', '已核对');
const withReviews = X.exportData(reviewed, 'behavior');
const another = X.preview(blank(), withReviews).result;
assert.equal(B.checks(another).filter((c) => c.review).length, issues.length);
assert(!X.preview(another, withReviews).changed);
another.behavior.transitions[0].priority = 13;
assert(!B.checks(another).find((c) => c.rule === 'final').review);
reviewed.behavior.states[0].notes = '本机备注';
withReviews.states[0].notes = '外部备注';
const both = X.preview(reviewed, withReviews);
assert.equal(both.conflicts.length, 1);
assert.equal(both.result.behavior.states[0].notes, '本机备注');
assert.equal(
  X.preview(reviewed, withReviews, { decisions: { [both.conflicts[0].t]: 'remote' } }).result.behavior.states[0]
    .notes,
  '外部备注'
);
console.log(
  'PASS review evidence across translated identities and conflicts on an optional field added by both sides'
);
