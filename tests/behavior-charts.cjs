'use strict';
const { assert, X, P, blank } = require('./support/level-model.cjs');
const B = window.SB,
  sample = B.combination(),
  init = X.preview(blank(), sample);
assert.deepEqual(init.problems, []);
assert.deepEqual(sample, require('../docs/ai/examples/combination.behavior.json'));
const s = init.result,
  d = s.behavior,
  lookup = (key, name) => d[key].find((r) => r.name === name),
  chart = (name) => lookup('machines', name);
assert.deepEqual(P.normalize(s), s);
assert.equal(X.preview(s, sample).changed, false);
const t = chart('搜索附近'),
  table = chart('水密门通行'),
  seq = chart('警报与关门'),
  m = chart('沉船外巡逻');
const doors = B.tableData(d, table.id),
  power = doors.inputs[0].id,
  unlock = doors.inputs[1].id;
const decide = (a, b) => B.decide(d, table.id, { [power]: a, [unlock]: b });
const before = structuredClone(s);
for (const [a, b, v] of [
  [true, true, '开门'],
  [true, false, '保持锁定'],
  [false, true, '保持关闭'],
  [false, false, '保持关闭']
]) {
  const out = decide(a, b);
  assert.equal(out.results[0].outputs[0].value, v);
  assert.equal(out.defaulted, !a);
}
assert.deepEqual(s, before);
assert.deepEqual(B.analyzeTable(d, table.id), []);
assert.equal(B.formula('if([已供电] AND NOT false, (4+6)*3, 0)', { 已供电: true }).value, 30);
assert.match(B.formula('globalThis.process.exit()', {}).error, /未知/);
assert.match(B.formula('10/0', {}).error, /除数/);
const range = B.readCell('[0, 10)', { itemType: 'number' });
assert(B.matches(range, 0));
assert.equal(B.matches(range, 10), false);
assert.throws(() => B.readCell('缺电', { itemType: 'enum', choices: '开启|关闭' }));
const copy = B.copyRules(d, table.id, new Set([doors.rules[0].id]))[0];
const c = B.find(d.behaviorRows, copy);
c.priority = 120;
assert.equal(decide(true, true).results[0].id, doors.rules[0].id);
const detected = B.analyzeTable(d, table.id).map((a) => a.code);
for (const key of ['overlap', 'duplicate', 'shadowed']) assert(detected.includes(key));
table.policy = 'unique';
assert.match(decide(true, true).error, /唯一/);
table.policy = 'all';
assert.equal(decide(true, true).results.length, 2);
table.policy = 'priority';
assert.equal(decide(true, true).results[0].id, c.id);
table.policy = 'weighted';
assert.deepEqual(decide(true, true), decide(true, true));
B.remove(d, { behaviorRows: new Set([copy, doors.rules.at(-1).id]) });
assert(B.analyzeTable(d, table.id).some((a) => a.code === 'gap'));
assert.deepEqual(P.normalize(s), s);
console.log(
  'PASS typed rule table, condition partitions, priorities, duplicates, conflict, gap, stable seed and pure preview'
);
const tree = B.tree(d, t.id),
  root = tree.roots[0],
  branch = tree.below(root.id);
assert.equal(B.tickTree(d, t).result, '成功搜索');
const distance = lookup('behaviorInputs', '声源距离（米）');
assert.equal(B.tickTree(d, t, {}, { values: new Map([[distance.id, 18]]) }).result, '继续巡逻');
B.graft(d, branch[1].id, root.id, branch[0].id);
assert.equal(B.tickTree(d, t).result, '继续巡逻');
const order = B.tree(d, t.id).nodes.map((n) => n.id);
B.treeLayout(d, t, true);
t.direction = 'right';
B.treeLayout(d, t, true);
assert.deepEqual(
  B.tree(d, t.id).nodes.map((n) => n.id),
  order
);
assert.equal(B.tickTree(d, t).result, '继续巡逻');
assert.throws(() => B.graft(d, root.id, branch[0].id), /自己/);
const added = B.wrap(d, new Set([branch[1].id]), 'cooldown');
assert.equal(B.tree(d, t.id).below(added.id)[0].id, branch[1].id);
const extracted = B.extractTree(d, branch[0].id, '核对声源 · 共享');
assert.equal(B.tree(d, extracted.id).roots.length, 1);
const clone = B.cloneChart(d, extracted.id, '独立核对').m;
assert.equal(B.tree(d, clone.id).nodes.length, B.tree(d, extracted.id).nodes.length);
assert.equal(B.tickTree(d, clone).result, '成功搜索');
assert.deepEqual(P.normalize(s), s);
const times = B.timeline(d, seq.id);
assert.deepEqual(
  times.rows.map((a) => a.start),
  [0, 0, 2]
);
const events = times.rows.filter((r) => r.eventId);
assert.deepEqual(
  B.compareTimeline(d, seq.id, [
    { eventId: events[0].eventId, time: 0 },
    { eventId: events[1].eventId, time: 2.5 }
  ]).map((a) => a.status),
  ['一致', '延迟']
);
assert.deepEqual(
  B.compareTimeline(d, seq.id, [
    { name: '额外消息', time: 0 },
    { eventId: events[1].eventId, time: 1 }
  ]).map((a) => a.status),
  ['遗漏', '额外', '提前']
);
assert.equal(B.invoke(d, { targetId: seq.id }, new Map()).status, 'unknown');
console.log(
  'PASS caller input/output mapping, tree order separate from layout, extraction, independent copy, sequence vs actual trace'
);
const sc = B.scene(d, m.id),
  event = (name) => lookup('behaviorInputs', name).id;
let r = B.begin(sc);
const advance = (name, advance = 0) => (r = B.tick(sc, r, { events: name ? [event(name)] : [], advance }));
advance('听见异响');
assert.deepEqual(B.pathOf(sc, r), ['调查', '靠近声源']);
advance('到达声源');
assert.deepEqual(B.pathOf(sc, r), ['调查', '仔细聆听']);
advance('发现玩家');
assert.deepEqual(B.pathOf(sc, r), ['追踪']);
const chase = sc.stateMap.get(r.at),
  investigate = lookup('states', '调查');
const edge = B.transition(d, chase, investigate, { eventId: event('听见异响') });
const tick = (prev, ...events) => B.tick(B.scene(d, m.id), prev, { events: events.map(event) });
r = tick(r, '听见异响');
assert.deepEqual(B.pathOf(sc, r), ['调查', '仔细聆听']);
edge.entryId = lookup('states', '靠近声源').id;
r = tick(tick(r, '发现玩家'), '听见异响');
assert.deepEqual(B.pathOf(sc, r), ['调查', '靠近声源']);
const spot = d.transitions.find((t) => t.from === investigate.id && t.eventId === event('发现玩家'));
assert.deepEqual(B.pathOf(sc, tick(r, '发现玩家', '到达声源')), ['追踪']);
spot.priority = 50;
assert.deepEqual(B.pathOf(sc, tick(r, '发现玩家', '到达声源')), ['调查', '仔细聆听']);
B.transition(d, investigate, investigate, { eventId: event('警报'), retain: true });
const kept = B.tick(B.scene(d, m.id), r, { events: [event('警报')], advance: 1 });
assert.equal(kept.entered, r.entered);
const derived = B.copyPlan(d, m.planId, '独立警戒');
assert.deepEqual(P.normalize(s), s);
assert.equal(
  B.tickTree(
    d,
    d.machines.find((a) => a.planId === derived.id && a.name === '独立核对')
  ).result,
  '成功搜索'
);
console.log(
  'PASS nested state entry, completion, history, parent priority, child tie, retained progress, plan remapping'
);
for (const scope of ['machines', 'behaviorPlans', 'selection', 'all']) {
  const baseline = X.preview(blank(), sample).result,
    design = baseline.behavior;
  const id =
    scope === 'machines'
      ? design.machines[1].id
      : scope === 'selection'
        ? design.states[1].id
        : design.behaviorPlans[0].id;
  const file = X.exportData(baseline, 'behavior', { scope, ids: [id] });
  const roundtrip = X.preview(blank(), file);
  assert.deepEqual(roundtrip.problems, [], scope);
  assert(!X.preview(roundtrip.result, file).changed, scope);
}
const task = B.task(s, {
  scope: 'machines',
  categories: ['rules'],
  goal: '只调整树的顺序',
  planId: t.planId,
  machineId: t.id,
  source: s.exchange.source
});
assert(task.record.rights.some((a) => a.k === 'behaviorNodes'));
assert(!task.record.rights.some((a) => a.k === 'behaviorRows'));
const original = structuredClone(s);
s.snapshots = [{ id: 'base', name: '基准', data: original }];
root.order = 30;
const patch = X.delta(s, 'behavior', { snapshot: 'base' });
assert.equal(patch.behaviorNodes[0].order, 30);
assert(!patch.behaviorRows?.length);
assert.deepEqual(X.preview(original, patch).problems, []);
console.log('PASS typed chart exports, scoped tasks, idempotent import and semantic order delta');

{
  const workspace = X.preview(blank(), sample).result,
    design = workspace.behavior;
  const row = design.behaviorRows.find((r) => r.name === '等待解锁');
  const target = design.behaviorCells.find((a) => a.rowId === row.id && a.literal === '保持锁定');
  const external = design.behaviorCells.find((a) => a.literal === '开门');
  const process = design.behaviorNodes.find((a) => a.nodeType === 'call');
  const { record } = B.task(workspace, {
    scope: 'selection',
    ids: [row.id],
    planId: design.behaviorPlans[0].id,
    machineId: row.machineId,
    source: workspace.exchange.source,
    goal: '只改未解锁时的提示'
  });
  assert(record.rights.some((a) => a.k === 'behaviorCells' && a.id === target.id));
  const delta = {
    ...X.defaults,
    workspace: 'behavior',
    mode: 'delta',
    taskId: record.id,
    source: record.source,
    behaviorCells: [
      { id: target.id, literal: '未解锁', rowId: external.rowId },
      { id: external.id, literal: '允许' }
    ],
    behaviorNodes: [{ id: process.id, name: '越界修改' }]
  };
  const right = record.rights.find((r) => r.k === 'behaviorCells' && r.id === target.id);
  assert(!right.fields.includes('rowId'));
  const all = B.task(workspace, {
    scope: 'behaviorPlans',
    planId: row.planId || design.behaviorPlans[0].id,
    source: workspace.exchange.source,
    goal: '检查可改规则'
  }).record;
  assert(all.rights.some((r) => r.k === 'behaviorSteps'));
  assert(all.rights.every((r) => r.k !== 'behaviorSteps' || !r.fields.includes('transitionId')));
  // Receiving a response to an older task must enforce the same ownership constraints.
  right.fields.push('rowId');
  const limit = X.preview(workspace, delta, { behaviorTask: record });
  assert.equal(limit.denied.length, 3);
  assert.equal(B.find(limit.result.behavior.behaviorCells, target.id).literal, '未解锁');
  assert.deepEqual(B.find(limit.result.behavior.behaviorCells, external.id), external);
  assert.deepEqual(B.find(limit.result.behavior.behaviorNodes, process.id), process);
  const source = structuredClone(workspace);
  for (const [key, name] of [
    ['behaviorNodes', '核对声源'],
    ['behaviorNodes', '沿路线返回'],
    ['behaviorRows', '等待解锁'],
    ['behaviorMessages', '警报'],
    ['behaviorActors', '水密门'],
    ['behaviorColumns', '距离']
  ]) {
    const id = design[key].find((a) => a.name === name).id;
    const out = X.exportData(workspace, 'behavior', { scope: 'selection', ids: [id] });
    const again = X.preview(blank(), out);
    assert.deepEqual(again.problems, [], name);
    assert(!X.preview(again.result, out).changed);
    if (name === '核对声源') {
      assert.equal(out.behaviorNodes.length, 4);
      assert.equal(out.machines.length, 2);
      assert.equal(
        B.tickTree(
          again.result.behavior,
          again.result.behavior.machines.find((a) => a.kind === 'tree')
        ).result,
        '成功搜索'
      );
    }
    if (name === '沿路线返回') assert.equal(out.machines.length, 1);
    if (name === '警报') assert.equal(out.behaviorActors.length, 2);
    if (name === '等待解锁') {
      assert.equal(out.behaviorRows.length, 1);
      assert.equal(out.behaviorCells.length, 3);
    }
  }
  assert.deepEqual(source, workspace);
  console.log(
    'PASS detached selections and call dependencies, restricted row and cell rights with protected owners'
  );
}
