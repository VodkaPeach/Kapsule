const { setup, P, X, Projects, assert, blank } = require('./support/progression-walk.cjs');
const { s, d, a, item, track, find, resource } = setup(),
  clone = structuredClone;
const start = clone(s);
const xp = track('diver'),
  request = '20–50 级降低需求，保留两端以外数值';
const task = P.authorTask(s, { kind: 'xp', ids: [xp], from: 20, to: 50, request });
const record = task.record;
assert(task.text.includes(request) && task.text.includes(record.id) && task.text.includes('growthEdits'));
assert(!task.text.includes('growthVersions'));
assert.deepEqual(
  record.rights.map(({ kind, id, fields }) => ({ kind, id, fields })),
  [{ kind: 'growthTracks', id: xp, fields: ['overrides'] }]
);
const edit = (level, value) => ({ ...task.response.growthEdits[0], level, value });
const extra = { id: 'new-reward', at: 30, trackId: xp, capsuleId: resource('point'), amount: 50 };
const shared = find('growthCurves', 'metal-cost');
const reply = {
  ...task.response,
  growthEdits: [edit(20, 600), edit(15, 500), edit(50, 1150)],
  growthRewards: [extra],
  growthCurves: [{ id: shared.id, step: 3 }]
};
const preview = (file = reply, opts = {}, state = s) =>
  X.preview(state, file, { growthTask: record, ...opts });
const allowConflicts = (fn, opts = {}) => {
  let c = fn(opts);
  const decisions = {};
  for (const f of c.conflicts) decisions[f.t] = 'remote';
  return fn({ ...opts, decisions });
};
let c = preview();
assert.deepEqual(
  c.growthReview.exceeded.map((e) => [e.k, e.field, e.level, e.selected]),
  [
    ['growthCurves', 'step', undefined, false],
    ['growthTracks', 'overrides', 15, false],
    ['growthRewards', '', 30, false]
  ]
);
assert.equal(c.growthReview.picked.length, 2);
assert(c.conflicts.some((f) => f.label.includes('氧气瓶强化')));
const accepted = allowConflicts((o) => preview(reply, o));
assert.deepEqual(accepted.problems, []);
assert.deepEqual(accepted.result.progression.growthTracks[0].overrides, { 20: 600, 50: 1150 });
for (const k of P.collections)
  if (k !== 'growthTracks') assert.deepEqual(accepted.result.progression[k], s.progression[k]);
assert(!preview(reply, {}, accepted.result).changed, 'repeat return should be inert');
const twenty = c.growthReview.rows.find((e) => e.level === 20);
const fifteen = c.growthReview.rows.find((e) => e.level === 15);
const reduced = allowConflicts((o) => preview(reply, o), { growthReject: [twenty.key] });
assert.deepEqual(reduced.result.progression.growthTracks[0].overrides, { 50: 1150 });
const expanded = allowConflicts((o) => preview(reply, o), { growthAllow: [fifteen.key] });
assert.deepEqual(expanded.result.progression.growthTracks[0].overrides, { 15: 500, 20: 600, 50: 1150 });
assert.equal(expanded.growthReview.expanded.length, 1);
const committed = X.commitData(s, reduced);
assert.equal(committed.snapshots[0].data.progression.growthTracks[0].overrides, undefined);
assert.equal(committed.exchange.records[0].workspace, 'progression');
assert.deepEqual(s, start);
assert.throws(() => X.preview(s, reply), /任务/);
for (const bad of [
  { growthTaskId: undefined },
  { growthTaskId: 'wrong' },
  { source: 'other' },
  { mode: 'full' },
  { scope: 'growthRange' },
  { workspace: 'behavior' }
])
  assert.throws(() => preview({ ...reply, ...bad }));
for (const bad of [{ matches: { a: 'b' } }, { mode: 'replace' }, { layout: 'reset' }, { copy: true }])
  assert.throws(() => preview(reply, bad));
for (const [from, to] of [
  [1, 20],
  [2, 102],
  [21, 20],
  [0, 0]
])
  assert.throws(() => P.authorTask(s, { kind: 'xp', ids: [xp], from, to, request }));
const edited = clone(s);
edited.progression.growthTracks[0].overrides = { 20: 700, 10: 10 };
const lie = X.exportData(edited, 'progression').baseline;
const diverged = preview({ ...reply, baseline: lie }, {}, edited);
assert(
  diverged.conflicts.some((f) => f.label.includes('20 级')),
  'the local task baseline must win over the submitted one'
);
const broad = {
  ...task.response,
  growthEdits: undefined,
  growthTracks: [
    {
      id: xp,
      overrides: { 19: 490, 20: 501, 21: 509, 51: 1210 },
      amount: 100000,
      name: '更名',
      max: 20,
      curveId: shared.id
    }
  ],
  items: [{ id: resource('point'), title: '更改共享胶囊' }],
  delete: { growthItems: [item('study')] }
};
const wide = allowConflicts((o) => preview(broad, o));
assert.deepEqual(wide.problems, []);
assert.equal(wide.growthReview.exceeded.length, 8);
assert.deepEqual(wide.result.progression.growthTracks[0], {
  ...d.growthTracks[0],
  overrides: { 20: 501, 21: 509 }
});
assert.deepEqual(wide.result.items, s.items);
assert.deepEqual(wide.result.progression.growthItems, d.growthItems);
assert.throws(() => preview({ ...task.response, growthEdits: [edit(20, -1)] }), /正数/);
const raw = {
  ...P.deltaSample(),
  growthCosts: [{ id: 'metal', amount: 15 }],
  growthEffects: [{ id: 'tool', amount: 2 }],
  growthItems: [{ id: 'study', name: '新研究' }]
};
const old = clone(s);
const inspected = X.preview(s, raw, { growthReview: true });
assert.equal(inspected.growthReview.rows.length, 3);
const onlyCosts = X.preview(s, raw, {
  growthReview: true,
  growthReject: inspected.growthReview.rows.filter((e) => e.k !== 'growthCosts').map((e) => e.key)
});
assert.deepEqual(onlyCosts.problems, []);
assert.equal(onlyCosts.result.progression.growthCosts[0].amount, 15);
assert.deepEqual(onlyCosts.result.progression.growthEffects, d.growthEffects);
assert.deepEqual(onlyCosts.result.progression.growthItems, d.growthItems);
assert.deepEqual(s, old);
const newFile = P.minimal();
const fresh = X.preview(blank(), newFile, { growthReview: true });
const first = fresh.growthReview.rows.find((e) => e.k === 'growthItems');
const broken = X.preview(blank(), newFile, { growthReview: true, growthReject: [first.key] });
assert(broken.problems.some((p) => p.includes('漏选')));
assert(!broken.changed);
assert.throws(() => X.commitData(blank(), broken));
for (const [kind, preset] of Object.entries(P.taskKinds)) {
  const id = preset.scope === 'growthBranches' ? item('get') : d[preset.scope]?.[0]?.id;
  const next = P.authorTask(s, { kind, ids: id ? [id] : [], request: '任务要求', from: 20, to: 50 });
  assert(next.text.includes('任务要求'));
  if (kind === 'inspect')
    assert.throws(
      () => X.preview(s, { ...next.response, delete: {} }, { growthTask: next.record }),
      /分析任务/
    );
  if (kind === 'graph') {
    const add = {
      ...next.response,
      growthGraphs: [{ id: 'fresh', name: '新图' }],
      growthItems: [{ id: 'foo', name: '新成长项', graphId: 'fresh' }],
      growthPaths: [{ id: 'intro', itemId: 'foo' }]
    };
    const res = X.preview(s, add, { growthTask: next.record });
    assert.deepEqual(res.problems, []);
    assert.equal(res.result.progression.growthItems.length, d.growthItems.length + 1);
    assert(!X.preview(res.result, add, { growthTask: next.record }).changed);
  }
}
console.log(
  'PASS local AI permissions, candidate recheck, selected fields, approved expansion, partial dependency guards and unchanged original'
);

const unfunded = X.preview(blank(), newFile, {
  growthReview: true,
  growthReject: fresh.growthReview.rows.filter((e) => e.k === 'growthConditions').map((e) => e.key)
});
assert(!unfunded.changed);
assert.match(unfunded.problems.join(), /漏选.*前置条件/);
const sample = X.preview(blank(), P.ship(), { growthReview: true });
const price = sample.growthReview.rows.find((e) => e.k === 'growthCosts' && e.source === 'metal');
const free = X.preview(blank(), P.ship(), { growthReview: true, growthReject: [price.key] });
assert(!free.changed);
assert.match(free.problems.join(), /漏选.*资源成本/);
assert.equal(fifteen.conflict, undefined);
assert.equal(fifteen.shared, undefined);
assert.match(twenty.shared.title, /潜水员等级/);
assert.equal(twenty.conflict, undefined);
assert.equal(
  inspected.growthReview.rows.find((e) => e.k === 'growthCosts').name,
  '获得切割器 → 自行制造 → 废金属'
);
assert.equal(
  wide.result.items.some((i) => i.properties),
  false
);
console.log('PASS added paths cannot lose their gates or prices when accepting a subset');
const settlement = P.authorTask(s, { kind: 'settlement', scope: 'all', request: '拟定失败保留规则' });
assert(
  !settlement.record.rights.some((r) =>
    ['growthCosts', 'growthEffects', 'growthItems', 'growthTracks'].includes(r.kind)
  )
);
const overstep = X.preview(
  s,
  { ...settlement.response, growthCosts: [{ id: d.growthCosts[0].id, amount: 99 }] },
  { growthTask: settlement.record }
);
assert.equal(overstep.growthReview.exceeded.length, 1);
assert(!overstep.changed);
console.log('PASS settlement task cannot change unrelated acquisition costs');
