const { X, L, P, assert, old, blank, ship } = require('./support/level-model.cjs');
for (const v of [2, 3, 4, 5, 6]) {
  const legacy = old(v);
  legacy.items = [
    {
      id: 'legacy',
      title: '旧敌人',
      attrs: [{ key: '速度', value: '很快' }],
      ...(v <= 3 ? { placed: true, x: 1, y: 1 } : {})
    }
  ];
  legacy.snapshots = [{ id: 'old', name: '旧快照', data: structuredClone(legacy) }];
  const original = structuredClone(legacy),
    migrated = P.normalize(legacy);
  assert.deepEqual(legacy, original);
  for (const s of [migrated, migrated.snapshots[0].data]) {
    assert.equal(s.version, 11);
    assert.deepEqual(s.levelDesign, L.empty());
    assert.deepEqual(s.items[0].attrs, legacy.items[0].attrs);
    const d = s.levelDesign;
    L.addLevel(d, { name: '试放' });
    d.objects.push({
      id: 'fish',
      kind: 'instance',
      capsuleId: 'legacy',
      floorId: d.floors[0].id,
      layerId: d.layers[0].id,
      x: 0,
      y: 0
    });
    assert.doesNotThrow(() => P.normalize(s));
  }
}
assert.throws(() => P.normalize({ ...old(7) }), /关卡设计/);
assert.throws(() => P.normalize(old(12)), /版本/);
console.log('PASS v2–v6 projects and snapshots migrate on detached copies, unconfigured capsules work');
for (const [name, file] of [
  ['full', L.ship()],
  ['minimal', L.minimal()],
  ['delta', L.deltaSample()]
])
  assert.deepEqual(require('../docs/ai/examples/' + name + '.level.json'), file);
const source = ship(),
  d = source.levelDesign,
  sc = L.scene(source);
const fish = source.items.find((a) => a.title === '巡游鱼'),
  first = d.objects.find((o) => o.name === '巡游鱼 01');
assert.equal(d.floors.length, 2);
assert.equal(L.usage(source, fish.id).rows.length, 3);
assert.equal(source.instances.length, 0);
assert.equal(d.objects.filter((o) => o.kind === 'instance').length, 26);
const delta = L.deltaSample(),
  modified = X.preview(source, delta);
assert.equal(modified.counts.更新, 1);
assert.deepEqual(modified.problems, []);
assert.equal(modified.result.levelDesign.objects.find((o) => o.id === first.id).x, 31);
assert.deepEqual(modified.result.items, source.items);
assert.equal(first.x, 29);
assert(!X.preview(modified.result, delta).changed);
assert(!X.preview(source, L.ship()).changed);
const noChange = X.delta(source, 'level', { origin: L.ship().source });
assert.equal(noChange.objects, undefined);
assert.equal(noChange.items, undefined);
const local = structuredClone(source);
local.levelDesign.objects.find((o) => o.id === first.id).x = 5;
const conflict = X.preview(local, delta);
assert.equal(conflict.conflicts.length, 1);
const accept = X.preview(local, delta, { decisions: { [conflict.conflicts[0].t]: 'remote' } });
assert.equal(accept.result.levelDesign.objects.find((o) => o.id === first.id).x, 31);
assert.equal(accept.result.levelDesign.objects.find((o) => o.id === first.id).y, 22);
const precise = X.exportData(source, 'level', { scope: 'selection', ids: [first.id] });
precise.objects.find((o) => o.id === first.id).x = 42.123456789;
const moved = X.preview(source, precise, { layout: 'reset' });
assert.equal(moved.result.levelDesign.objects.find((o) => o.id === first.id).x, 42.123456789);
assert.equal(X.canReplace(precise), false);
assert.equal(X.canReplace(delta), false);
assert.throws(() => X.preview(source, { ...delta, delete: { items: ['fish'] } }), /不能彻底删除/);
assert.throws(() => X.preview(source, { ...delta, objects: [{ id: 'fish-a', x: null }] }), /坐标/);
assert.throws(() => X.preview(source, { ...delta, objects: [{ id: 'fish-a', w: -1 }] }), /正数/);
const field = { ...delta, objects: [{ id: 'fish-a', areaId: 'fish-a' }] };
assert.throws(() => X.preview(source, field), /区域/);
console.log('PASS exact geometry, delta, replay, conflict choices, type checks and scoped delete protection');
const copy = L.copyLevel(d, d.levels[0], '副本');
const isolated = structuredClone(L.inside(d, copy.id));
assert.equal(isolated.objects.length, sc.d.objects.length / 2);
assert(!isolated.objects.some((o) => sc.raw.has(o.id)));
assert(isolated.objects.filter((o) => o.areaId).every((o) => isolated.objects.some((r) => r.id === o.areaId)));
const scoped = X.exportData(source, 'level', { scope: 'levels', ids: [d.levels[0].id] });
const proposal = scoped.items.find((a) => a.id === fish.id);
proposal.attrs[0].value = '3';
const guard = X.preview(source, scoped);
const shared = guard.conflicts.find((f) => f.override);
assert.match(shared.label, /6 个关卡实例，影响 4 个/);
assert(guard.problems.length);
assert.deepEqual(guard.result.items, source.items);
const override = X.preview(source, scoped, { decisions: { [shared.t]: 'override' } });
assert.deepEqual(override.problems, []);
assert.deepEqual(override.result.items, source.items);
assert.deepEqual(L.inside(override.result.levelDesign, copy.id), isolated);
assert.equal(override.result.levelDesign.objects.find((o) => o.id === first.id).attrs.移动速度, '3');
const fork = X.preview(source, scoped, { matches: { [shared.split]: '@new' } });
assert.deepEqual(fork.problems, []);
assert.equal(fork.result.items.length, source.items.length + 1);
assert.notEqual(fork.result.levelDesign.objects.find((o) => o.id === first.id).capsuleId, fish.id);
assert.deepEqual(L.inside(fork.result.levelDesign, copy.id), isolated);
const replace = X.exportData(source, 'level', { scope: 'levels', ids: [d.levels[0].id] });
replace.objects = replace.objects.filter((o) => o.id !== first.id);
assert.equal(X.preview(source, replace).counts.删除, 0);
const replaced = X.preview(source, replace, { mode: 'replace' });
assert.deepEqual(
  replaced.changes.filter((a) => a.action === '删除').map((a) => a.k),
  ['objects', 'patrols']
);
assert.deepEqual(L.inside(replaced.result.levelDesign, copy.id), isolated);
const deleted = X.preview(source, { ...delta, objects: [], delete: { objects: ['fish-a'] } });
assert.deepEqual(
  deleted.changes.filter((a) => a.action === '删除').map((a) => a.k),
  ['objects', 'patrols']
);
assert(!X.preview(deleted.result, { ...delta, objects: [], delete: { objects: ['fish-a'] } }).changed);
assert.deepEqual(deleted.result.items, source.items);
const normalized = P.normalize(source);
assert.deepEqual(normalized, source);
const removal = L.removal(normalized, new Set([fish.id]));
assert(removal.lines.length >= 2);
removal.apply();
normalized.items = normalized.items.filter((i) => i.id !== fish.id);
assert.equal(L.usage(normalized, fish.id).rows.length, 0);
P.normalize(normalized);
console.log(
  'PASS independent level copy, shared usage preview, fork, local override, replacement and unaffected scopes'
);

{
  const baseline = ship(),
    fish = baseline.levelDesign.objects.find((o) => o.name === '巡游鱼 01');
  fish.w = 9.25;
  const original = structuredClone(baseline);
  baseline.snapshots = [{ id: 'before', name: '恢复前', data: original }];
  delete fish.w;
  const patch = X.delta(baseline, 'level', { snapshot: 'before' });
  assert.deepEqual(patch.objects, [{ id: fish.id, unset: ['w'] }]);
  const result = X.preview(original, patch);
  assert.deepEqual(result.problems, []);
  assert(
    !Object.hasOwn(
      result.result.levelDesign.objects.find((o) => o.id === fish.id),
      'w'
    )
  );
  assert(!X.preview(result.result, patch).changed);
  original.levelDesign.objects.find((o) => o.id === fish.id).w = 3;
  const conflict = X.preview(original, patch);
  assert.equal(conflict.conflicts.length, 1);
  assert.equal(conflict.result.levelDesign.objects.find((o) => o.id === fish.id).w, 3);
  assert.throws(() => X.preview(original, { ...patch, objects: [{ id: fish.id, unset: ['kind'] }] }), /unset/);
  console.log('PASS restoring inheritance survives a delta round trip and protects local edits');
}

{
  const file = L.minimal();
  file.objects[0].attrs = { 掉落: 'relic' };
  file.items[0].attrs = [{ type: 'capsule', key: '掉落', value: 'air' }];
  file.items.push({ id: 'air', title: '气瓶' }, { id: 'relic', title: '遗物' });
  const s = X.preview(blank(), file).result;
  const relic = s.items.find((r) => r.title === '遗物');
  const o = s.levelDesign.objects[0];
  assert.equal(o.attrs.掉落, relic.id);
  const exp = X.exportData(s, 'level', { scope: 'selection', ids: [o.id] });
  assert.equal(exp.items.length, 3);
  const again = X.preview(blank(), exp).result;
  assert.equal(again.levelDesign.objects[0].attrs.掉落, again.items.find((i) => i.title === '遗物').id);
  const removal = L.removal(again, new Set([again.items.find((i) => i.title === '遗物').id]));
  assert(removal.lines.some((t) => t.includes('属性')));
  removal.apply();
  assert.equal(again.levelDesign.objects[0].attrs.掉落, '');
  o.attrs.掉落 = s.items.find((i) => i.title === '气瓶').id;
  const delta = X.delta(s, 'level', { origin: file.source });
  assert.equal(delta.objects[0].attrs.掉落, 'air');
  console.log('PASS typed capsule properties remap IDs, include dependencies and count removal impact');
}
