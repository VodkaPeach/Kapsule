'use strict';
const { assert, blank, X, P } = require('./support/level-model.cjs');
const B = window.SB;

const L = window.LD;
const level = X.preview(blank(), B.jointLevel()),
  merge = X.preview(level.result, B.jointSample()),
  s = merge.result,
  d = s.behavior;
const get = (rows, key) => rows.find((a) => a.name === key);
const fish = get(s.levelDesign.objects, '巡游鱼 02'),
  first = get(s.levelDesign.objects, '巡游鱼 01');
const p = d.behaviorPlans[0],
  i = get(d.behaviorInputs, '调查时长');
const doc = {
  ...X.defaults,
  workspace: 'behavior',
  source: s.exchange.source,
  mode: 'delta',
  behaviorInputs: [{ id: i.id, value: 8 }]
};
const preview = (dest, state = s) => X.preview(state, doc, { behaviorReview: true, behaviorDestination: dest });
const blocked = preview();
assert(blocked.destination.impacts.some((v) => v.includes('巡游鱼 02')));
assert.throws(() => X.commitData(s, blocked), /共享/);
const only = 'object/' + fish.id;
const file = preview(only);
assert.deepEqual(file.problems, []);
const scoped = X.commitData(s, file);
assert.equal(B.effective(scoped, first).values.get(i.id), 5);
assert.equal(B.effective(scoped, fish).values.get(i.id), 8);
assert.deepEqual(scoped.behavior.behaviorLinks, s.behavior.behaviorLinks);
assert.deepEqual(scoped.behavior.behaviorInputs, s.behavior.behaviorInputs);
assert.equal(scoped.snapshots.length, 1);
assert.deepEqual(scoped.exchange.links, s.exchange.links);
assert(!preview(only, scoped).changed);
const copy = X.commitData(s, preview('copy'));
assert.equal(copy.behavior.behaviorPlans.length, d.behaviorPlans.length + 1);
const plan = copy.behavior.behaviorPlans.at(-1);
assert.notEqual(plan.id, p.id);
const family = B.family(copy.behavior, plan.id);
assert.equal(get(family.behaviorInputs, '调查时长').value, 8);
assert.equal(family.transitions.find((a) => a.secondsId).secondsId, get(family.behaviorInputs, '调查时长').id);
assert.deepEqual(copy.behavior.behaviorBindings, d.behaviorBindings);
assert.equal(B.effective(copy, fish).values.get(i.id), 5);
assert.equal(B.effective(preview('all').result, fish).values.get(i.id), 8);
console.log(
  'PASS shared protection, route to an instance, preserve linkage and baseline, independent plan with references or explicit global update'
);
const x = X.preview(blank(), B.salvage()).result,
  bd = x.behavior,
  [parent, child] = bd.behaviorPlans;
const root = B.family(bd, parent.id),
  base = get(root.behaviorInputs, '听觉范围（米）');
const allowed = bd.behaviorInputs.find((a) => a.planId === child.id && a.baseId === base.id);
const delta = (rows) => ({
  ...X.defaults,
  workspace: 'behavior',
  source: x.exchange.source,
  mode: 'delta',
  ...rows
});
const derived = X.preview(x, delta({ behaviorInputs: [{ id: base.id, value: 13 }] }), {
  behaviorReview: true,
  behaviorDestination: 'derived/' + child.id
});
assert.deepEqual(derived.problems, []);
const updated = B.find(derived.result.behavior.behaviorInputs, allowed.id);
assert.equal(updated.value, 13);
assert(updated.ownFields.includes('value'));
assert.equal(B.find(derived.result.behavior.behaviorInputs, base.id).value, 10);
const siren = get(bd.behaviorInputs, '开箱警报');
const change = { behaviorInputs: [{ id: siren.id, sharedKey: 'broken' }] };
const impact = X.preview(x, delta(change), { behaviorReview: true });
assert(impact.destination.impacts.some((v) => v.includes('封锁命令')));
assert(impact.problems.length);
const task = (planId, fields = {}) =>
  B.task(x, { goal: '检查范围', scope: 'behaviorPlans', planId, source: x.exchange.source, ...fields });
const response = (t, data) => X.preview(x, delta({ taskId: t.id, ...data }), { behaviorTask: t });
assert.throws(() => response(task(siren.planId).record, change), /公共事件|范围/);
const context = task(parent.id, {
  includeCases: false,
  includeScenes: false,
  kind: 'analysis',
  includeChecks: false
});
for (const term of ['舱室钥匙', '遗物宝箱', '游泳', '封锁命令', '货舱 · 取得遗物'])
  assert(!context.text.includes(term), term);
const active = root.states[0];
const nested = get(root.machines, '搜索附近');
const holder = root.behaviorSteps.find((r) => r.targetId === nested.id);
bd.behaviorSteps.push({ ...holder, id: B.id(), stateId: active.id, order: 20 });
B.independent(bd, child.id);
const request = task(parent.id, { scope: 'machines', machineId: nested.id });
assert(request.text.includes('共享子行为有多个调用位置'));
assert(!request.record.rights.some((r) => r.k === 'behaviorNodes' && r.id === root.behaviorNodes[0].id));
assert.throws(
  () => response(request.record, { behaviorNodes: [{ id: root.behaviorNodes[0].id, name: '越界' }] }),
  /共享子行为/
);
const extraCaller = bd.behaviorSteps.pop();
assert.throws(
  () =>
    response(JSON.parse(JSON.stringify(request.record)), {
      behaviorNodes: [{ id: root.behaviorNodes[0].id, name: '旧任务不扩权' }]
    }),
  /共享子行为/
);
const singleUse = task(parent.id, { scope: 'machines', machineId: nested.id });
assert(singleUse.record.rights.some((r) => r.k === 'behaviorNodes'));
bd.behaviorSteps.push(extraCaller);
assert.throws(
  () =>
    response(singleUse.record, { behaviorNodes: [{ id: root.behaviorNodes[0].id, name: '新增调用方后再接收' }] }),
  /共享子行为/
);
const explicit = task(parent.id);
const valid = response(explicit.record, {
  behaviorNodes: [{ id: root.behaviorNodes[0].id, name: '核对搜索方向' }]
});
assert.deepEqual(valid.problems, []);
assert.equal(valid.result.behavior.behaviorNodes[0].name, '核对搜索方向');
console.log(
  'PASS derived-only override, indirect public event, private context exclusion and shared subtree with a deliberately enlarged scope'
);
