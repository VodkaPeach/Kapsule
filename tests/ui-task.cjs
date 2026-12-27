'use strict';
const { assert, X, blank } = require('./support/level-model.cjs');
const { fixture } = require('./ui-scope.cjs');
const U = window.UID;
const { state, bag, style } = fixture(),
  d = state.uiDesign;
const sheet = d.uiPlans[0],
  game = d.gameScenes.find((r) => r.name === '打捞');
const c = U.context(state, { game: game.id, sheet: sheet.id, input: 'touch' });
const plan = c.scheme,
  quick = plan.nodes.find((n) => !n.hud);
const map = d.uiLayouts.find((r) => r.nodeId === 'map');
const spec = {
  name: '只改打捞',
  goal: '把打捞地图缩到 80，核对补氧区域',
  kind: 'edit',
  scope: 'uiPlans',
  ids: [sheet.id],
  game: game.id,
  nodeIds: ['map', quick.id],
  categories: ['visual'],
  create: ['uiLayouts']
};
const { record, prompt, input } = U.makeTask(c, spec);
assert(!prompt.includes('data:image'));
assert(!prompt.includes('只在本地'));
assert.match(prompt, /只改打捞/);
assert.match(prompt, /文案策划/);
assert(input.plans.some((p) => p.id === plan.id));
assert(!input.uiPages.length);
const packet = (task, rows) => ({
  ...X.defaults,
  workspace: 'ui',
  source: task.source,
  uiTaskId: task.id,
  mode: 'delta',
  ...rows
});
const nodes = structuredClone(plan.nodes);
nodes.find((n) => n.id === quick.id).x += 80;
const flow = structuredClone(d.uiFlows[0]);
flow.nodes[0].x++;
const move = {
  ...map,
  id: 'new-control',
  kind: 'control',
  scope: 'combo',
  planId: plan.id,
  nodeId: quick.id,
  deviceId: '16:9',
  values: { x: 440 }
};
const bad = packet(record, {
  uiLayouts: [{ id: map.id, values: { w: 82, h: 80 } }, move],
  plans: [{ id: plan.id, nodes, bindings: [] }],
  uiFlows: [flow],
  delete: { uiPages: [bag.id] }
});
assert.throws(() => X.preview(state, bad), /任务/);
assert.throws(() => X.preview(state, bad, { uiTask: { ...record, id: 'bad' } }), /任务/);
assert.throws(() => X.preview(state, bad, { uiTask: record, copy: true }), /任务/);
const a = X.preview(state, bad, { uiTask: record });
assert.deepEqual(a.problems, []);
assert(a.denied.length >= 4);
assert.match(a.denied.join(' '), /探索|其他场景/);
assert.match(a.denied.join(' '), /绑定/);
assert.match(a.denied.join(' '), /流程/);
assert.deepEqual(a.result.controls, state.controls);
assert.deepEqual(a.result.uiDesign.uiPages, d.uiPages);
assert.deepEqual(a.result.uiDesign.uiFlows, d.uiFlows);
assert.deepEqual(a.result.uiDesign.uiLayouts.find((v) => v.id === map.id).values, { w: 82, h: 80 });
assert.equal(a.result.uiDesign.uiLayouts.length, d.uiLayouts.length + 1);
assert.throws(() => X.commitData(state, a), /范围/);
const choose = Object.fromEntries(a.uiReview.rows.map((v) => [v.key, v.id === map.id]));
const b = X.preview(state, bad, {
  uiTask: record,
  uiChoices: choose,
  confirmScope: true,
  created: a.opt.created
});
const saved = X.commitData(state, b);
assert.equal(saved.uiDesign.uiLayouts.length, d.uiLayouts.length);
assert.equal(saved.snapshots.length, 1);
assert.deepEqual(saved.snapshots[0].data, state);
assert.deepEqual(saved.controls, state.controls);
assert.equal(U.compose(U.context(saved, { game: game.id })).find((v) => v.n.id === 'map').a.w, 82);
assert.equal(
  U.compose(U.context(saved, { game: d.gameScenes[0].id })).find((v) => v.n.id === 'map').a.w,
  130
);
console.log(
  'PASS task identity, source, denied cross-scene shared control and control bindings, separate graph edits, select a single override and revert one transaction'
);
const forged = packet(record, {
  uiLayouts: [
    { id: map.id, gameId: d.gameScenes[0].id, values: { w: 72, h: 80 } },
    { ...move, id: 'other', scope: 'scene', uiId: sheet.id, gameId: d.gameScenes[0].id }
  ],
  uiWaivers: [{ id: 'waive', name: '伪造', stamp: 'x' }]
});
const f = X.preview(state, forged, { uiTask: record });
assert(!f.changed);
assert(f.denied.length >= 3);
const now = structuredClone(state);
now.uiDesign.uiLayouts.find((r) => r.id === map.id).values.w = 121;
const stale = X.preview(now, { ...bad, baseline: X.exportData(now, 'ui').baseline }, { uiTask: record });
assert(stale.conflicts.some((q) => q.label.includes('宽度')));
const task = U.makeTask(c, {
  ...spec,
  kind: 'fix',
  scope: 'uiPages',
  ids: [bag.id],
  game: '',
  nodeIds: [],
  modify: [X.token('uiStyles', style.id)]
});
assert(task.input.uiPages.length === 1);
const ext = packet(task.record, { uiStyles: [{ id: style.id, values: { color: '#112233' } }] });
const result = X.preview(state, ext, { uiTask: task.record });
assert(!result.changed);
assert.match(result.denied.join(' '), /丢弃确认/);
const del = U.makeTask(c, {
  ...spec,
  kind: 'edit',
  scope: 'uiPages',
  ids: [d.uiPages.at(-1).id],
  nodeIds: [],
  game: '',
  remove: true
});
const drop = X.preview(state, packet(del.record, { delete: { uiPages: del.record.ids } }), {
  uiTask: del.record
});
assert.equal(drop.result.uiDesign.uiPages.length, d.uiPages.length - 1);
console.log(
  'PASS reject changed owner, check waivers and unexpected additions, compare against local trusted task baseline, shared style users and explicit deletion'
);
const empty = blank();
const fresh = U.makeTask(U.context(empty), {
  kind: 'new',
  goal: '新建水深仪表',
  name: '新建面板',
  create: ['uiPlans'],
  source: 'k-test'
});
assert(!fresh.prompt.includes('升级样本'));
assert(!fresh.prompt.includes('data:image'));
const fromZero = { ...packet(fresh.record, { uiPlans: U.minimal().uiPlans }), mode: 'full' };
const data = X.preview(empty, fromZero, { source: 'k-test', uiTask: fresh.record });
assert.deepEqual(data.problems, []);
assert.equal(data.result.uiDesign.uiPlans.length, 1);
assert.equal(data.result.items.length, 0);
console.log('PASS create from zero with explicit allowlist and no project content');

const takeover = structuredClone(state);
const extraPlan = structuredClone(c.scheme);
extraPlan.id = 'alternate';
extraPlan.name = '其他控制';
takeover.controls.plans.push(extraPlan);
U.attach(takeover);
const cc = U.context(takeover, c.settings);
const cm = U.makeTask(cc, spec).record;
const combo = { ...move, id: 'off-plan-combo', planId: extraPlan.id };
const bleed = X.preview(takeover, packet(cm, { uiLayouts: [combo] }), { uiTask: cm });
assert(!bleed.changed && bleed.denied.length);
const hidden = takeover.uiDesign.uiLayouts.find((v) => v.kind === 'control');
const sharedChange = packet(cm, { uiLayouts: [{ id: hidden.id, values: { hidden: false } }] });
assert(!X.preview(takeover, sharedChange, { uiTask: cm }).changed);
const originallyLocked = structuredClone(state);
U.context(originallyLocked).owner.nodes.find((n) => n.id === 'map').locked = true;
const locked = X.preview(
  originallyLocked,
  packet(record, { uiLayouts: [{ id: map.id, values: { w: 67, h: 80 } }] }),
  { uiTask: record }
);
assert(!locked.changed);
assert.match(locked.denied.join(' '), /锁定/);
const all = U.makeTask(c, { ...spec, scope: 'all', game: '', nodeIds: [] }).record;
const visual = structuredClone(plan.nodes);
visual.find((n) => n.id === 'map').w += 2;
const whole = X.preview(state, packet(all, { plans: [{ id: plan.id, nodes: visual }] }), { uiTask: all });
assert.equal(whole.result.controls.plans[0].nodes.find((n) => n.id === 'map').w, 132);
const collision = structuredClone(state),
  cs = collision.uiDesign.uiPlans;
const ownId = U.context(collision).owner.nodes.find((n) => n.id === 'map').id;
const fake = U.create(collision.uiDesign.uiPlans, '独立 HUD', {
  recommendedId: plan.id,
  nodes: [{ ...plan.nodes.find((n) => n.id === ownId), id: quick.id }]
});
const target = U.context(collision, { sheet: fake.id, plan: plan.id });
const guarded = U.makeTask(target, {
  ...spec,
  shared: true,
  ids: [fake.id],
  game: '',
  nodeIds: [quick.id],
  targets: [JSON.stringify(['uiPlans', fake.id, quick.id])]
}).record;
const edit = structuredClone(fake);
edit.nodes[0].x++;
const reply = X.preview(collision, packet(guarded, { uiPlans: [edit], plans: [{ id: plan.id, nodes }] }), {
  uiTask: guarded
});
assert.deepEqual(reply.result.controls, collision.controls);
assert.equal(reply.result.uiDesign.uiPlans.at(-1).nodes[0].x, edit.nodes[0].x);
const foreign = structuredClone(bag);
foreign.nodes[0].styleId = U.create(d.uiStyles, '未提供的样式', { values: { color: '#f4f5f6' } }).id;
const newRef = X.preview(state, packet(task.record, { uiPages: [foreign] }), { uiTask: task.record });
assert(!newRef.changed);
assert.match(newRef.denied.join(' '), /引用/);
console.log(
  'PASS locked layers, same node id with different owners, hidden references, paired controls from another scheme, shared overlays and explicit whole-workspace HUD edits'
);

{
  const example = structuredClone(state);
  const context = U.context(example);
  const settings = U.newDelivery(context, { name: '随身瓶复核', embed: false, notes: '留给策划的内部说明' });
  U.saveDelivery(context, settings);
  const job = U.makeTask(context, {
    scope: 'uiDeliveries',
    ids: [settings.id],
    goal: '改成竖屏',
    categories: ['logic'],
    create: ['uiDeliveries']
  });
  assert(!job.prompt.includes('留给策划的内部说明'));
  const reply = (rows) =>
    X.preview(example, packet(job.record, { uiDeliveries: rows }), { uiTask: job.record });
  const edit = {
    id: settings.id,
    situations: [{ ...settings.situations[0], rotated: true }],
    all: true,
    legacyImages: true,
    embed: true,
    mode: 'formal'
  };
  const change = reply([edit]);
  assert.deepEqual(change.problems, []);
  assert.equal(change.denied.length, 4);
  const result = change.result.uiDesign.uiDeliveries[0];
  assert.deepEqual(result, { ...settings, situations: edit.situations });
  const item = {
    id: 'ui-delivery-safe',
    name: '告警交接',
    situations: [{ sheetRef: context.sheet.id }],
    embed: false
  };
  assert(reply([item]).changed);
  for (const prop of [{ legacyImages: true }, { embed: true }, { mode: 'formal' }, { all: true }]) {
    const attempt = reply([{ ...item, ...prop }]);
    assert(!attempt.changed && attempt.denied.length);
  }
  console.log(
    'PASS UI tasks may select delivery frames, cannot grant permissions, broaden scope or confirm formal delivery'
  );
}
