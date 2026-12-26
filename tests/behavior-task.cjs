const { assert, X, ship } = require('./support/level-model.cjs'),
  B = window.SB;
const s = X.preview(ship(), B.ship()).result;
const d = s.behavior,
  plan = d.behaviorPlans[0],
  ids = d.states.slice(0, 2).map((a) => a.id);
d.states[0].notes = '私人备注不能导出';
s.items[0].notes = '敏感胶囊备注';
s.levelDesign.objects[0].notes = '别的工作区';
const common = {
  goal: '只改警戒范围内的说明',
  source: s.exchange.source,
  planId: plan.id,
  machineId: plan.mainId,
  ids,
  categories: ['text']
};
const { record, text } = B.task(s, common);
assert(!text.includes('私人备注') && !text.includes('敏感胶囊备注') && !text.includes('别的工作区'));
assert(text.includes(d.states[0].id));
assert(text.includes(d.behaviorInputs[0].name));
const saved = JSON.parse(JSON.stringify(record)),
  opt = { behaviorTask: saved };
const file = {
  ...X.defaults,
  workspace: 'behavior',
  mode: 'delta',
  taskId: saved.id,
  source: saved.source,
  states: [
    { id: ids[0], description: '绕船巡游', x: 90 },
    { id: d.states[3].id, name: '改范围外' }
  ],
  items: [{ id: s.items[0].id, title: '改共享胶囊' }],
  delete: { states: [ids[1]] }
};
const safe = X.preview(s, file, opt);
assert.equal(safe.denied.length, 4);
assert.equal(safe.result.behavior.states[0].description, '绕船巡游');
assert.equal(safe.result.behavior.states[0].x, 0);
assert.deepEqual(safe.result.items, s.items);
assert.deepEqual(safe.result.behavior.states.slice(1), d.states.slice(1));
const other = structuredClone(s);
other.behavior.states[0].description = '本地改名';
file.baseline = { [X.token('states', ids[0])]: X.baseOf(other.behavior.states[0]) };
const conflict = X.preview(other, file, opt);
assert.equal(conflict.conflicts.length, 1);
assert.equal(conflict.result.behavior.states[0].description, '本地改名');
assert.equal(
  X.preview(other, file, { ...opt, decisions: { [conflict.conflicts[0].t]: 'remote' } }).result.behavior.states[0]
    .description,
  '绕船巡游'
);
for (const patch of [{ taskId: 'fake' }, { source: 'fake' }, { states: [] }])
  assert.throws(() => X.preview(s, { ...file, ...patch }, opt), /任务|范围/);
assert.throws(() => X.preview(s, { ...B.minimal(), taskId: saved.id, source: saved.source }, opt), /回传模式/);
assert.throws(() => X.preview(s, file), /任务/);
assert.throws(() => X.preview(s, file, { ...opt, mode: 'replace' }), /替换/);
const stale = structuredClone(s);
B.bind(stale.behavior, stale.items.find((a) => a.title === '水密门').id, plan.id);
assert.throws(() => X.preview(stale, file, opt), /使用方已变化/);
const fresh = B.task(s, { ...common, kind: 'new' }).record,
  proposal = { ...B.minimal(), taskId: fresh.id, source: fresh.source };
const created = X.preview(s, proposal, { behaviorTask: fresh });
assert.equal(created.result.behavior.behaviorPlans.length, 2);
assert.deepEqual(created.problems, []);
const analyze = B.task(s, { ...common, kind: 'analysis' }).record;
assert.throws(() => X.preview(s, { ...file, taskId: analyze.id }, { behaviorTask: analyze }), /分析任务/);
console.log(
  'PASS scoped task, private fields, saved baseline vs local edit, blocked indirect and out-of-scope writes, analysis only and standalone additions'
);
const fish = s.levelDesign.objects.filter((a) => a.capsuleId === d.behaviorBindings[0].capsuleId);
const [one, two] = fish;
const [distance, limit] = d.behaviorInputs.filter((a) => a.kind === 'number');
const makeRequest = (state) =>
  B.task(state, {
    ...common,
    goal: '仅修改 02 号的听觉范围',
    scope: 'instance',
    objectId: two.id,
    inputIds: [limit.id]
  });
const instance = makeRequest(s);
assert(instance.text.includes(two.name));
assert(!instance.text.includes(one.id) && !instance.text.includes(distance.id));
const changes = (req) => ({
  ...X.defaults,
  workspace: 'behavior',
  mode: 'delta',
  source: req.record.source,
  taskId: req.record.id,
  behaviorOverrides: [
    {
      id: req.record.rights[0].id,
      objectId: two.id,
      capsuleId: two.capsuleId,
      values: [
        { inputId: limit.id, value: 8 },
        { inputId: distance.id, value: 444 }
      ],
      initialId: d.states[2].id
    }
  ],
  behaviorInputs: [{ id: limit.id, value: 88 }]
});
const result = X.preview(s, changes(instance), { behaviorTask: instance.record });
assert.equal(result.denied.length, 3);
assert.equal(B.effective(result.result, two).values.get(limit.id), 8);
assert.deepEqual(B.effective(result.result, one), B.effective(s, one));
assert.equal(B.effective(result.result, two).initialId, B.effective(s, two).initialId);
assert.equal(B.effective(result.result, two).values.get(distance.id), distance.value);
assert.deepEqual(result.result.levelDesign, s.levelDesign);
const withLocal = result.result,
  retained = makeRequest(withLocal);
const reply = changes(retained);
reply.behaviorOverrides[0].values[0].value = 7;
const current = withLocal.behavior.behaviorOverrides[0];
current.values.push({ inputId: distance.id, value: 4 });
const keep = X.preview(withLocal, reply, { behaviorTask: retained.record });
assert.deepEqual(keep.problems, []);
assert.equal(B.effective(keep.result, two).values.get(distance.id), 4);
current.values[0].value = 11;
const different = X.preview(withLocal, reply, { behaviorTask: retained.record });
assert.equal(different.conflicts.length, 1);
assert.equal(B.effective(different.result, two).values.get(limit.id), 11);
reply.behaviorOverrides[0].objectId = one.id;
assert.throws(() => X.preview(withLocal, reply, { behaviorTask: retained.record }), /实例或胶囊不符/);
console.log(
  'PASS one-instance task, first override, isolation of flag/parameter and shared plan, local edits and retarget protection'
);
const layout = B.task(s, { ...common, categories: ['layout'] }).record;
const position = {
  ...X.defaults,
  workspace: 'behavior',
  mode: 'delta',
  source: layout.source,
  taskId: layout.id,
  states: [{ id: ids[0], x: 112 }]
};
const rearranged = structuredClone(s);
rearranged.behavior.states[0].x = 88;
const collision = X.preview(rearranged, position, { behaviorTask: layout, layout: 'file' });
assert.equal(collision.conflicts.length, 1);
assert.equal(collision.result.behavior.states[0].x, 88);
assert.equal(X.preview(s, position, { behaviorTask: layout, layout: 'file' }).result.behavior.states[0].x, 112);
console.log('PASS an authorized layout task preserves newer changes until a conflict decision');
const moved = structuredClone(s);
const movedPlan = B.plan(moved.behavior, '新归属');
const loose = B.state(moved.behavior, plan.mainId, '待移动');
const issued = B.task(moved, { ...common, ids: [loose.id] }).record;
loose.machineId = movedPlan.mainId;
B.validate(moved);
assert.throws(
  () =>
    X.preview(
      moved,
      {
        ...X.defaults,
        mode: 'delta',
        workspace: 'behavior',
        source: issued.source,
        taskId: issued.id,
        states: [{ id: loose.id, name: '越界改名' }]
      },
      { behaviorTask: issued }
    ),
  /所属方案/
);
console.log('PASS a task cannot follow a state into another plan');
