'use strict';
const { assert, blank, X, P, L } = require('./support/level-model.cjs');
const B = window.SB;
const s = X.preview(X.preview(blank(), B.jointLevel()).result, B.jointSample()).result;
const d = s.behavior, plan = d.behaviorPlans[0], local = d.behaviorOverrides[0];
const item = (state, title) => state.items.find((r) => r.title === title).id;
const door = item(s, '水密门'), box = item(s, '货箱');
const target = B.input(d, plan.id, '调查物品', 'capsule', box);
const reference = B.input(d, plan.id, '警戒物品', 'capsule', door);
const note = B.input(d, plan.id, '文本参数', 'text', '');
const extra = B.input(d, plan.id, '关联物品', 'capsule', '');
const only = B.id();
s.items.push({ id: only, groupId: null, title: '仅实例引用', attrs: [], notes: '', summary: '', tags: [] });
local.values.push(
  { inputId: target.id, value: door },
  { inputId: note.id, value: door },
  { inputId: extra.id, value: only }
);
Object.assign(d.transitions[0], { inputId: target.id, compareId: reference.id, op: 'eq' });
const level = X.exportData(s, 'level');
const file = X.exportData(s, 'behavior', { scope: 'behaviorPlans', ids: [plan.id] });
assert(file.items.some((r) => r.id === only));
const accept = (base, file, opt) => {
  const preview = X.preview(base, file, opt);
  assert.deepEqual(preview.problems, []);
  assert(preview.conflicts.every((r) => r.value));
  return P.normalize(X.commitData(base, preview));
};
const inspect = (state) => {
  const d = state.behavior;
  const fish = state.levelDesign.objects.find((r) => r.name === '巡游鱼 02');
  const read = (name) => B.effective(state, fish).values.get(d.behaviorInputs.find((r) => r.name === name).id);
  assert.equal(read('调查物品'), item(state, '水密门'));
  assert.equal(read('警戒物品'), item(state, '水密门'));
  assert.equal(read('关联物品'), item(state, '仅实例引用'));
  assert.equal(read('文本参数'), door);
  const walk = new L.Walk(state, { journeyId: state.levelDesign.journeys[0].id, seed: 7 });
  walk.advance(1.5);
  assert.equal(walk.joint.status()[0].rows[0].state, '调查');
  walk.advance(3);
  assert.equal(walk.q.states.get('警报'), true);
};
inspect(s);
const copy = accept(accept(blank(), level), file);
assert.notEqual(item(copy, '水密门'), door);
inspect(copy);
const first = accept(blank(), file);
const decisions = Object.fromEntries(X.preview(first, level).conflicts.map((r) => [r.t, 'remote']));
inspect(accept(first, level, { decisions }));
assert(!X.preview(copy, file).changed);
const input = copy.behavior.behaviorInputs.find((r) => r.name === '调查物品');
const override = copy.behavior.behaviorOverrides[0].values.find((v) => v.inputId === input.id);
override.value = item(copy, '货箱');
const patch = X.delta(copy, 'behavior', { origin: file.source });
assert.equal(patch.behaviorOverrides[0].values.find((v) => v.inputId === target.id).value, box);
assert.equal(patch.behaviorOverrides[0].values.find((v) => v.inputId === note.id).value, door);
const round = accept(s, patch);
assert.equal(round.behavior.behaviorOverrides[0].values.find((v) => v.inputId === target.id).value, box);
assert.equal(B.usage(d, only).length, 1);
const bad = structuredClone(s);
bad.items = bad.items.filter((a) => a.id !== only);
assert(B.checks(bad).some((r) => r.level === '错误' && r.message.includes('关联物品')));
B.detach(bad.behavior, new Set([only, door]));
assert.equal(bad.behavior.behaviorOverrides[0].values.find((a) => a.inputId === extra.id).value, '');
assert.equal(bad.behavior.behaviorOverrides[0].values.find((a) => a.inputId === note.id).value, door);
P.normalize(bad);
console.log('PASS 胶囊实例参数与同值文本分开处理，双向交换、重复导入、增量回传、缺失检查与删除');
