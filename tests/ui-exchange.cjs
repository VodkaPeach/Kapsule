'use strict';
const { X, P, blank, assert } = require('./support/level-model.cjs');
const U = window.UID;
const read = (name) => structuredClone(require('../docs/ai/examples/' + name + '.ui.json'));
const minimal = {
  type: 'kapsule-workspace',
  version: 1,
  workspace: 'ui',
  source: 'small',
  uiPlans: [
    { id: 'surface', name: '水面', nodes: [{ id: 'depth', type: '数字', x: 66, y: 33, w: 110, h: 30 }] }
  ]
};
const base = X.preview(blank(), minimal);
assert.deepEqual(base.problems, []);
assert.equal(base.result.uiDesign.uiPlans[0].nodes[0].hud, true);
assert.equal(base.result.controls, undefined);
const full = read('full');
for (const k of ['minimal', 'full', 'delta']) assert.equal(X.parse(read(k)).workspace, 'ui');
const input = blank();
const ctx = X.preview(input, full);
assert.deepEqual(ctx.problems, []);
const project = X.commitData(input, ctx);
assert.deepEqual(P.normalize(project), project);
const [game, salvage] = project.uiDesign.gameScenes;
const c = U.context(project, { game: salvage.id, device: project.uiDesign.uiDevices[0].id });
const map = U.nodes(c).find((n) => n.type === '地图');
const oxygen = U.nodes(c).find((n) => n.type === '氧气条');
assert.equal(U.project(c, map).w, 100);
assert.equal(project.items.find((i) => i.id === oxygen.capsuleId).title, '随身氧气');
assert.equal(c.scheme.bindings[0].base.keys[0], 'quick/1');
assert.equal(c.scheme.bindings[0].changes[c.scene], null);
assert.equal(U.project(c, U.find(U.nodes(c), 'quick')).hidden, true);
assert.equal(X.preview(project, full).changed, false);
const delta = X.preview(project, read('delta'));
assert.deepEqual(delta.problems, []);
const changed = U.context(delta.result, { game: salvage.id });
assert.equal(U.project(changed, U.find(U.nodes(changed), map.id)).w, 80);
const round = X.preview(blank(), X.exportData(project, 'ui'));
assert.deepEqual(round.problems, []);
assert.equal(round.result.uiDesign.uiLayouts.length, project.uiDesign.uiLayouts.length);
assert.equal(round.result.instances.length, 0);
const serialized = X.exportData(project, 'ui', { light: true });
assert(!serialized.media[0].data);
const light = X.preview(blank(), serialized).result;
assert(Object.keys(light.controls.missing).length);
assert(!Object.keys(X.preview(light, X.exportData(project, 'ui')).result.controls.missing || {}).length);
const revise = structuredClone(project);
revise.snapshots = [{ id: 'last', name: '上轮', data: { ...project, snapshots: undefined } }];
const r = U.context(revise, { game: salvage.id });
U.edit(r, U.find(U.nodes(r), map.id), { w: 74 }, 'scene');
U.edit(r, U.find(U.nodes(r), 'quick'), { x: 370 }, 'base');
for (const opt of [{ snapshot: 'last' }, { origin: full.source }]) {
  const patch = X.delta(revise, 'ui', opt);
  assert.equal(patch.uiLayouts.length, 1);
  assert(!patch.items);
  const received = X.preview(project, patch);
  assert.deepEqual(received.problems, []);
  const got = U.context(received.result, { game: salvage.id });
  assert.equal(U.project(got, U.find(U.nodes(got), map.id)).w, 74);
  assert.equal(U.find(U.nodes(got), 'quick').x, 370);
  assert(!X.preview(received.result, patch).changed);
  const parallel = X.preview(delta.result, patch);
  assert(parallel.conflicts.length > 0 && parallel.problems.length > 0);
  assert.throws(() => X.commitData(delta.result, parallel), /确认/);
  assert.equal(U.project(changed, U.find(U.nodes(changed), map.id)).w, 80);
}
const invalid = structuredClone(full);
invalid.uiLayouts[0].values = { keys: ['quick/2'] };
assert.throws(() => X.preview(blank(), invalid), /覆盖/);
const bad = structuredClone(full);
bad.gameScenes[1].links[0].sceneId = 'not-here';
assert.throws(() => X.preview(blank(), bad), /关联/);
const unknown = structuredClone(full);
unknown.uiPlans[0].approvals = [];
assert.throws(() => X.parse(unknown), /字段/);
const legacy = X.preview(blank(), require('../docs/ai/examples/full.mapping.json')).result;
assert.equal(legacy.uiDesign.uiPlans.length, legacy.controls.plans.length);
assert(legacy.uiDesign.uiPlans.every((r) => r.legacy));
assert.equal(legacy.uiDesign.gameScenes.length, legacy.controls.plans.flatMap((p) => p.scenes).length);
console.log(
  'PASS UI JSON with old mappings, reference translation, sample deltas, import snapshots and conflicts'
);

// A stale deletion must use the baseline that travelled with the change,
// including when the receiver already accepted a newer edit from the same source.
{
  const erased = structuredClone(project);
  const context = U.context(erased, { game: salvage.id });
  U.clear(
    context,
    U.nodes(context).find((n) => n.type === '地图'),
    'scene'
  );
  const deletion = X.delta(erased, 'ui', { origin: full.source });
  assert.deepEqual(deletion.delete, { uiLayouts: ['map-width'] });
  const fresh = X.preview(project, deletion);
  assert(fresh.changes.some((r) => r.k === 'uiLayouts' && r.action === '删除'));
  const stale = X.preview(delta.result, deletion);
  assert(stale.conflicts.some((r) => r.label.includes('本地已修改')));
  assert.throws(() => X.commitData(delta.result, stale), /确认/);
  const wrong = { ...deletion, delete: { items: ['oxygen'] } };
  assert.throws(() => X.parse(wrong), /无法删除/);
}
{
  const wrong = { ...read('delta'), uiLayouts: [], delete: { uiPlans: ['standard'] } };
  assert.throws(() => X.preview(project, wrong), /配套/);
  const orphan = { ...read('delta'), uiLayouts: [], delete: { gameScenes: ['explore'] } };
  assert.throws(() => X.preview(project, orphan), /关联|操作场景/);
}
console.log('PASS UI baseline-protected deletion, shared dependency protection and linked game integrity');
