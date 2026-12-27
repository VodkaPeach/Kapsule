const { setup, P, X, Projects, blank, assert } = require('./support/progression-walk.cjs');
const { s, a, d, item, find, track, plan, profile } = setup();
const send = (scope, ids, extra = {}) => X.exportData(s, 'progression', { scope, ids, ...extra });
const pull = (file) => {
  const c = X.preview(blank(), file);
  assert.deepEqual(c.problems, []);
  Projects.normalize(c.result);
  assert(!X.preview(c.result, file).changed, file.scope + ' should be idempotent');
  return c.result;
};
const chosen = send('selection', [item('salvage')]);
assert.deepEqual(
  new Set(chosen.growthItems.map((n) => n.id)),
  new Set(['study', 'blueprint', 'get', 'skill', 'salvage'].map(item))
);
assert.equal(chosen.growthGraphs.length, 2);
assert.equal(chosen.growthPaths.filter((p) => p.itemId === item('get')).length, 3);
assert(!pull(chosen).progression.growthConditions.some((r) => r.pending));
const ref = send('growthItems', [item('salvage')], { dependencies: 'references' });
assert.equal(ref.growthItems.length, 1);
assert.equal(ref.items.length, 0);
assert(ref.growthRefs.some((r) => r.id === item('skill')));
const partial = pull(ref);
const skill = partial.progression.growthConditions.find((r) => r.kind === 'item');
assert.equal(skill.pending.name, a.caption('growthItems', item('skill')));
assert.equal(partial.progression.growthConditions.filter((r) => r.parentId).length, 2);
assert.equal(
  P.eligibility(P.index(partial), partial.progression.growthItems[0], { quests: { 救援任务: true } }).state,
  null
);
const branches = send('growthBranches', [item('get')]);
assert.deepEqual(
  new Set(branches.growthScope.focus.growthItems),
  new Set(['get', 'skill', 'salvage', 'survey', 'hold'].map(item))
);
assert.equal(branches.growthGraphs.length, 3);
pull(branches);
const graphs = send('growthGraphs', [a.growthItems.get(item('salvage')).graphId]);
assert(graphs.growthGraphs.length > 1);
assert.equal(graphs.growthScope.focus.growthGraphs.length, 1);
const replaced = X.preview(s, graphs, { mode: 'replace' });
assert.deepEqual(replaced.problems, []);
assert.deepEqual(
  replaced.result.progression,
  d,
  'a supporting graph must not be treated as a replacement target'
);
const zone = send('growthZones', [d.growthZones[0].id]);
const group = send('growthLimits', [d.growthLimits[0].id]);
for (const file of [zone, group]) {
  assert(file.growthItems.some((r) => r.id === item('salvage')));
  assert(file.growthItems.some((r) => r.id === item('survey')));
  assert(!X.canReplace(file));
  pull(file);
}
const expanded = send('selection', [item('skill')], {
  dependencies: 'extended',
  extra: { growthTracks: [track('diver')] }
});
assert(expanded.growthItems.some((r) => r.id === item('deep')));
assert(expanded.growthRewards.length);
pull(expanded);
for (const kind of [
  'growthTracks',
  'growthCurves',
  'growthShared',
  'growthStats',
  'growthProfiles',
  'growthPlans',
  'growthCases',
  'growthRespecs',
  'growthSettlements',
  'growthResets'
]) {
  const file = send(kind, [d[kind][0].id]);
  assert.equal(file[kind][0].id, d[kind][0].id);
  assert(!X.canReplace(file));
  pull(file);
}
const walkthrough = send('growthCases', [d.growthCases[0].id]);
assert(walkthrough.growthPlans.length && walkthrough.growthSteps.length && walkthrough.growthProfiles.length);
assert.equal(P.batchCases(P.index(pull(walkthrough))).run().passed, 1);
const selected = send('growthRange', [item('tank')], { from: 2, to: 4, rangeKind: 'growthItems' });
assert.equal(selected.growthTiers.length, 0);
assert(!selected.growthCosts.some((r) => r.at === 5));
assert(!selected.growthConditions.some((r) => r.at === 5));
assert(!X.canReplace(selected));
pull(selected);
const xp = send('growthRange', [track('diver')], { from: 20, to: 50, rangeKind: 'growthTracks' });
assert.equal(xp.growthTracks.length, 1);
assert.equal(xp.growthCurves.length, 1);
assert.equal(xp.growthScope.from, 20);
pull(xp);
assert.throws(() => send('growthRange', [item('get')], { from: 6, to: 4 }), /等级区间/);
assert.throws(() => X.parse({ ...selected, growthScope: undefined }), /等级区间/);
assert.throws(
  () => X.parse({ ...selected, growthScope: { focus: { growthItems: [item('get')] }, from: 2, to: 3 } }),
  /范围/
);
console.log(
  'PASS progression scope, branch, complete graphs, references, walk dependencies, levels and re-import'
);

const beyond = {
  id: 'extra-level',
  at: 55,
  amount: 1,
  trackId: track('diver'),
  capsuleId: d.growthRewards[0].capsuleId
};
const farther = X.preview(s, { ...xp, growthRewards: [beyond] });
assert.equal(farther.growthReview.exceeded.length, 1);
assert.deepEqual(farther.result.progression, d);
const start = structuredClone(s);
start.snapshots = [{ id: 'initial', data: s }];
const newGraph = P.makeGraph(start.progression, '新增技能');
const patch = X.delta(start, 'progression', {
  scope: 'growthGraphs',
  ids: [newGraph.id],
  snapshot: 'initial'
});
assert.deepEqual(patch.growthGraphs, [newGraph]);
assert.equal(X.preview(s, patch).result.progression.growthGraphs.at(-1).name, newGraph.name);
const base = structuredClone(s);
base.progression.growthTracks[0].overrides = { 1: 100, 25: 326, 70: 467 };
const updates = structuredClone(base);
updates.snapshots = [{ id: 'xp', data: base }];
delete updates.progression.growthTracks[0].overrides;
const xpEdit = X.delta(updates, 'progression', {
  scope: 'growthRange',
  ids: [track('diver')],
  snapshot: 'xp',
  rangeKind: 'growthTracks',
  from: 20,
  to: 40
});
assert.deepEqual(xpEdit.growthEdits, [
  { kind: 'growthTracks', id: track('diver'), field: 'overrides', level: 25, clear: true }
]);
const confirm = X.preview(base, xpEdit);
assert.equal(confirm.conflicts.length, 1);
assert.match(confirm.conflicts[0].label, /也用于/);
assert.deepEqual(
  X.preview(base, xpEdit, { decisions: { [confirm.conflicts[0].t]: 'remote' } }).result.progression
    .growthTracks[0].overrides,
  { 1: 100, 70: 467 }
);
const trimmed = structuredClone(s);
trimmed.progression.growthCosts = trimmed.progression.growthCosts.filter(
  (r) => r.id !== find('growthCosts', 'metal').id
);
const del = X.delta(trimmed, 'progression', {
  scope: 'selection',
  ids: [item('get')],
  origin: P.ship().source
});
assert.deepEqual(del.delete.growthCosts, ['metal']);
assert(!del.delete.growthItems);
console.log('PASS range additions, clear deltas, new graph over older snapshot, selection-scoped deletion');
