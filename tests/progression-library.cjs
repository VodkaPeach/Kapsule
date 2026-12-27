const { setup, P, X, Projects, assert, blank } = require('./support/progression-walk.cjs');
const { s, a, d, item, find, resource } = setup();
const clone = structuredClone;
const tech = d.growthGraphs[0];
const capture = (scope, ids, version = false) =>
  P.capture(s, { name: '首次强化', description: '调整强化之前', scope, ids, version });
const snapshot = capture('growthGraphs', [tech.id], true);
d.growthVersions.push(snapshot);
assert.deepEqual(P.snapshotDiff(s, snapshot), []);
assert.equal(snapshot.file.growthGraphs.length, 1);
assert(!snapshot.file.growthVersions && !snapshot.file.growthTemplates);
const original = clone(s);
find('growthCosts', 'metal').amount = 32;
find('growthItems', 'get').x += 800;
find('growthItems', 'get').name = '获得破拆工具';
find('growthConditions', 'shop').value = 4;
find('growthCurves', 'metal-cost').step = 50;
find('growthShared', 'gear-ten').maxLevel = 15;
find('growthTracks', 'diver').max = 200;
find('growthRewards', 'points').amount = 3;
find('growthEffects', 'tool').amount = 2;
find('items', 'cutter').title = '破拆工具';
find('items', 'suit').attrs[0].value = '130';
const extra = P.makeItem(d, tech.id, '临时分支', -31, 661);
const changes = P.snapshotDiff(s, snapshot);
for (const k of [
  'growthItems',
  'growthConditions',
  'growthCosts',
  'growthEffects',
  'growthCurves',
  'growthShared',
  'growthTracks',
  'growthRewards',
  'items'
])
  assert(changes.some((c) => c.k === k));
assert(changes.some((c) => c.fields.includes('x')));
assert(changes.some((c) => c.k === 'items' && c.fields.includes('attrs')));
const before = clone(s);
const replay = P.libraryPlan(s, snapshot, { restore: true });
const restored = P.index(replay.state),
  n = restored.growthItems.get(item('get'));
assert.deepEqual(s, before);
assert.deepEqual(
  restored.d.growthGraphs.map((r) => r.id),
  d.growthGraphs.map((r) => r.id),
  'restore keeps prior graph order'
);
assert.deepEqual(
  restored.d.growthCosts.map((r) => r.id),
  original.progression.growthCosts.map((r) => r.id)
);
assert.equal(restored.d.growthVersions.length, 2);
assert.match(restored.d.growthVersions.at(-1).name, /恢复前/);
assert.equal(n.name, '获得切割器');
assert(!restored.growthItems.has(extra.id));
assert.equal(restored.items.get(n.capsuleId).title, '破拆工具');
assert.equal(restored.items.get(resource('suit')).attrs[0].value, '130');
assert.equal(restored.growthCosts.get(find('growthCosts', 'metal').id).amount, 10);
const fork = restored.growthCosts.get(find('growthCosts', 'bottle').id).curveId;
assert.equal(restored.growthCurves.get(fork).step, 1.5);
assert.equal(restored.growthCurves.get(find('growthCurves', 'metal-cost').id).step, 50);
assert.equal(restored.growthShared.get(restored.growthItems.get(item('tank')).ruleId).maxLevel, 10);
const newTrack = restored.growthConditions.get(find('growthConditions', 'rank').id).targetId;
assert.equal(restored.growthTracks.get(newTrack).max, 101);
assert.equal(restored.d.growthRewards.find((r) => r.trackId === newTrack).amount, 1);
assert.equal(restored.growthTracks.get(find('growthTracks', 'diver').id).max, 200);
assert.equal(restored.growthRewards.get(find('growthRewards', 'points').id).amount, 3);
assert.equal(restored.growthConditions.get(find('growthConditions', 'practice').id).targetId, item('get'));
assert(replay.warnings.some((t) => t.includes('快照副本')));
const revert = P.libraryPlan(replay.state, restored.d.growthVersions.at(-1), { restore: true });
assert.equal(P.index(revert.state).growthItems.get(extra.id).name, extra.name);
const another = P.libraryPlan(s, snapshot, { version: true, name: '另一份装备图' });
const alt = P.index(another.state);
assert.equal(alt.growthGraphs.size, 4);
assert.equal(alt.growthGraphs.get(another.graphId).name, '另一份装备图');
assert.equal(alt.growthItems.get(item('get')).name, '获得破拆工具');
const created = alt.nodes(another.graphId);
assert.equal(created.find((r) => r.name === '获得切割器').capsuleId, resource('cutter'));
assert(
  alt
    .rawConditions(alt.rawPaths(created.find((r) => r.name === '获得切割器').id)[0].id)
    .every((c) => created.some((n) => n.id === c.targetId))
);
const group = capture('growthLimits', [d.growthLimits[0].id]);
d.growthTemplates.push(group);
const inserted = P.libraryPlan(s, group, { graphId: tech.id });
const copy = P.index(inserted.state);
assert.equal(inserted.selected.length, 2);
assert.equal(copy.members(copy.d.growthLimits.at(-1).id).length, 2);
assert(
  copy
    .nodes(tech.id)
    .filter((n) => inserted.selected.includes(n.id))
    .every((n) => n.x >= 0)
);
assert.equal(copy.d.growthGraphs.length, 3);
assert.deepEqual(inserted.state.items, s.items);
const other = blank();
const otherItem = clone(find('items', 'point'));
otherItem.id = 'unrelated';
otherItem.groupId = null;
other.items.push(otherItem);
assert.throws(() => P.libraryPlan(other, group, { foreign: true }), /明确选择/);
const capsules = Object.fromEntries(group.file.items.map((r) => [r.id, '@new']));
capsules[resource('point')] = otherItem.id;
const cross = P.libraryPlan(other, group, { foreign: true, capsules });
assert.equal(cross.state.items.filter((v) => v.title === otherItem.title).length, 1);
assert(cross.state.progression.growthCosts.some((c) => c.capsuleId === otherItem.id));
assert(cross.state.progression.growthConditions.some((r) => r.pending?.name === '学会水下切割'));
assert.equal(other.items.length, 1);
assert.equal(other.progression.growthItems.length, 0);
assert.deepEqual(s.progression.growthGraphs, before.progression.growthGraphs);
for (const scope of P.kitScopes) {
  const k = P.scopeKind(scope),
    first = d[k][0];
  if (!first) continue;
  const entry = capture(scope, [first.id]);
  const content = P.libraryPlan(s, entry, { replaceRule: true });
  assert(content.inserted[k].length, scope);
  Projects.normalize(content.state);
  const mapped = Object.fromEntries((entry.file.items || []).map((r) => [r.id, '@new']));
  const across = P.libraryPlan(blank(), entry, { foreign: true, capsules: mapped });
  Projects.normalize(across.state);
}
const current = Projects.normalize(s);
const file = X.exportData(current, 'progression');
const otherProject = X.preview(blank(), file).result;
const saved = otherProject.progression.growthVersions[0];
assert.notEqual(P.versionGraph(saved), tech.id);
assert.equal(P.versionGraph(saved), otherProject.progression.growthGraphs[0].id);
const foreign = P.libraryPlan(otherProject, saved, { restore: true });
assert.equal(foreign.state.items.length, otherProject.items.length);
assert(!X.preview(otherProject, file).changed);
const delta = clone(current);
delta.snapshots = [{ id: 'base', data: current }];
delta.progression.growthVersions[0].description = '修改说明';
delta.progression.growthTemplates[0].name = '潜水专精';
const patch = X.delta(delta, 'progression', { snapshot: 'base' });
const merged = X.preview(current, patch);
assert.equal(merged.result.progression.growthVersions[0].description, '修改说明');
assert(!X.preview(merged.result, patch).changed);
const conflict = clone(current);
conflict.progression.growthTemplates[0].name = '本地模板';
assert(X.preview(conflict, patch).problems.length);
const bad = clone(current);
bad.progression.growthTemplates[0].file.growthVersions = [];
assert.throws(() => Projects.normalize(bad), /嵌套/);
console.log(
  'PASS template categories, identity remapping, version backup, curves, layout, dependencies, personal choices, exchange and conflict'
);

for (const [key, value] of [
  ['bindings', []],
  ['file', { ...snapshot.file, growthGraphs: [] }],
  ['file', { ...snapshot.file, growthCosts: [{ ...snapshot.file.growthCosts[0], pathId: 'missing' }] }]
]) {
  const tampered = clone(current);
  tampered.progression.growthVersions[0][key] = value;
  assert.throws(() => Projects.normalize(tampered));
}
const examples = (name) => require('../docs/ai/examples/' + name + '.progression.json');
for (const type of ['minimal.library', 'full.library']) {
  const f = examples(type);
  const first = X.preview(blank(), f, { growthReview: true });
  assert.deepEqual(first.problems, []);
  assert(!X.preview(first.result, f, { growthReview: true }).changed);
  const components = first.result.progression;
  const rebuild = P.libraryPlan(first.result, components.growthTemplates[0]);
  assert.equal(rebuild.selected.length, 2);
  if (components.growthVersions.length) {
    const entry = components.growthVersions[0];
    assert.deepEqual(P.snapshotDiff(first.result, entry), []);
    assert.equal(
      P.libraryPlan(first.result, entry, { restore: true }).state.progression.growthVersions.length,
      2
    );
    const update = X.preview(first.result, examples('delta.library'), { growthReview: true });
    assert.deepEqual(update.problems, []);
    assert.equal(update.result.progression.growthVersions[0].name, '初版制造路线');
    assert.equal(update.result.progression.growthTemplates[0].description, '用于制作切割器的前置研究');
    assert(!X.preview(update.result, examples('delta.library'), { growthReview: true }).changed);
  }
}
console.log('PASS archive example files, identity requirements and structural parents');
