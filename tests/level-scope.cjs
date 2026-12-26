const { X, L, P, assert, blank, ship } = require('./support/level-model.cjs');
const s = ship(),
  d = s.levelDesign,
  remote = s.exchange.links;
const local = (k, key) => remote.find((a) => a.kind === k && a.key === key).id;
const hold = local('floors', 'hold'),
  cargo = local('objects', 'cargo'),
  fish = local('objects', 'fish-a'),
  species = local('items', 'fish');
const initial = { scope: 'areas', ids: [cargo] },
  send = (opt = {}) => X.exportData(s, 'level', { ...initial, ...opt });
const region = send();
assert.equal(region.objects.length, 7);
assert.equal(region.items.length, 4);
assert(!region.objects.some((o) => o.id === local('objects', 'secret')));
assert.equal(region.routes.length, 1);
assert.equal(region.generators.length, 1);
assert.deepEqual(
  region.scopeInfo.connections.map((r) => r.name),
  ['进舱门', '驾驶室门', '引擎室门']
);
assert(region.scopeInfo.external.some((a) => a.name === '驾驶室'));
assert.equal(X.canReplace(region), false);
const extended = send({
  extend: [
    ['objects', local('objects', 'secret')],
    ['items', local('items', 'ray')]
  ]
});
assert(extended.objects.some((o) => o.id === local('objects', 'secret')));
assert(extended.items.some((o) => o.title === '伏击鳐'));
assert(!extended.objects.some((o) => o.id === local('objects', 'fish-c')));
const first = X.preview(blank(), region);
assert(!first.problems.length);
assert(!first.external.held.length);
const noRoute = send({ fullRoutes: false });
assert(!noRoute.routes.length);
assert(!X.preview(s, noRoute).changed);
const staged = X.preview(blank(), noRoute);
assert.equal(staged.result.exchange.levelPending[0].missing[0].kind, 'routes');
assert(!staged.result.levelDesign.patrols.length);
assert(!X.preview(staged.result, noRoute).changed);
const restore = X.preview(staged.result, region);
assert(!restore.result.exchange.levelPending);
assert.equal(restore.result.levelDesign.patrols.length, 1);
const only = send({ only: true });
assert(!only.items.length && !only.groups.length);
const empty = blank(),
  pending = X.preview(empty, only);
assert(pending.changed && pending.external.held.length);
const received = P.normalize(X.commitData(empty, pending));
assert.equal(received.levelDesign.objects.length, 1);
assert.equal(received.exchange.levelPending.length, 1);
assert(!X.preview(received, only).changed);
assert(!X.preview(s, only).changed);
const { missing, file, id } = received.exchange.levelPending[0];
const other = X.preview(received, {
  ...L.minimal(),
  name: '第二个关卡',
  items: region.items.map((r) => ({ id: r.id, title: r.title })),
  objects: []
}).result;
const dest = other.levelDesign.floors.find((f) => f.name === '主舱层');
const route = { ...region.routes[0], id: L.id(), name: '本地巡逻', levelId: dest.levelId, floorId: dest.id };
delete route.layerId;
other.levelDesign.routes.push(route);
const matches = Object.fromEntries(
  missing.map((a) => [
    X.token(a.kind, a.id),
    a.kind === 'routes' ? route.id : other.items.find((i) => i.title === a.name)?.id
  ])
);
const recovered = X.preview(other, file, { matches, revisit: id });
assert(!recovered.problems.length && !recovered.result.exchange.levelPending);
assert.equal(recovered.result.levelDesign.patrols[0].routeId, route.id);
assert.equal(recovered.result.levelDesign.objects.length, 7);
assert(!X.preview(recovered.result, only).changed);
assert.throws(() => X.parse({ ...only, scopeInfo: { focus: {}, external: [{ kind: 'wrong' }] } }), /外部引用/);
console.log(
  'PASS cargo alone, connected names, extra selection, route references, held rows, reopening, manual binding and replay'
);
{
  const fork = L.copyLevel(d, d.levels[0], '第二艘沉船'),
    before = structuredClone(s);
  const file = send(),
    item = file.items.find((i) => i.id === species);
  item.attrs[0].value = '2.5';
  item.title = '替换巡游鱼';
  item.engineRefs[0].key = 'res://new.tscn';
  const plan = X.preview(s, file),
    conflict = plan.conflicts.find((f) => f.override);
  assert(conflict && plan.problems.length);
  const impact = plan.impacts[0];
  assert.equal(impact.total, 6);
  assert.equal(impact.affected, 6);
  assert.equal(impact.local, 1);
  assert(impact.global.includes('engineRefs'));
  for (const choice of ['override', 'local', 'remote', 'split']) {
    const opts =
      choice === 'split' ? { matches: { [conflict.split]: '@new' } } : { decisions: { [conflict.t]: choice } };
    const ctx = X.preview(s, file, opts),
      result = ctx.result;
    assert(!ctx.problems.length);
    const target = L.scene(result, d.levels[0].id, hold).raw.get(fish);
    assert.equal(result.items.length, s.items.length + (choice === 'split' ? 1 : 0));
    assert.equal(target.capsuleId !== species, choice === 'split');
    assert.equal(target.attrs?.移动速度, choice === 'override' ? '2.5' : undefined);
    assert.equal(result.items.find((i) => i.id === species).title, choice === 'remote' ? item.title : '巡游鱼');
    assert.deepEqual(L.inside(result.levelDesign, fork.id), L.inside(d, fork.id));
    assert.deepEqual(s, before);
  }
  const delta = {
    type: file.type,
    workspace: 'level',
    scope: 'areas',
    version: 1,
    mode: 'delta',
    source: file.source,
    objects: [{ id: fish, x: 31 }],
    items: [{ id: species, attrs: item.attrs }]
  };
  const edited = X.preview(s, delta);
  const splitKey = edited.conflicts.find((a) => a.override).split;
  assert(splitKey);
  const split = X.preview(s, delta, { matches: { [splitKey]: '@new' } });
  const next = split.result,
    instance = next.levelDesign.objects.find((o) => o.id === fish);
  assert.notEqual(instance.capsuleId, species);
  assert.equal(next.items.find((i) => i.id === instance.capsuleId).title, '巡游鱼');
  assert.equal(next.items.find((i) => i.id === instance.capsuleId).attrs[0].value, '2.5');
  assert.deepEqual(L.inside(next.levelDesign, fork.id), L.inside(d, fork.id));
  assert(!X.preview(next, delta).changed);
  console.log(
    'PASS two-level shared protection, override, global metadata, keep, explicit update and scoped full and delta forks'
  );
}
{
  const before = structuredClone(s);
  const box = local('objects', 'box-1'),
    key = X.token('objects', box);
  const deleted = {
    type: region.type,
    workspace: 'level',
    scope: 'areas',
    mode: 'delta',
    version: 1,
    source: region.source,
    delete: { objects: [box] },
    baseline: { [key]: region.baseline[key] }
  };
  before.levelDesign.objects.find((r) => r.id === box).x += 1;
  const ctx = X.preview(before, deleted);
  assert(ctx.problems.length);
  assert(ctx.result.levelDesign.objects.some((r) => r.id === box));
  const confirmed = X.preview(before, deleted, { decisions: { [ctx.conflicts[0].t]: 'remote' } });
  assert(!confirmed.result.levelDesign.objects.some((r) => r.id === box));
  assert(!X.preview(confirmed.result, deleted).changed);
  console.log('PASS delete conflicts on local edits, explicit refusal or acceptance, repeat import');
}
{
  const original = ship();
  const all = X.exportData(original, 'level');
  const localCopy = X.preview(blank(), all).result;
  const hold = localCopy.levelDesign.objects.find((r) => r.name === '货舱');
  const remove = localCopy.levelDesign.objects.find(
    (r) => r.areaId === hold.id && localCopy.items.find((i) => i.id === r.capsuleId)?.title === '货箱'
  );
  const ref = localCopy.exchange.links.find((l) => l.id === remove.id);
  localCopy.levelDesign.objects = localCopy.levelDesign.objects.filter((r) => r !== remove);
  const file = X.delta(localCopy, 'level', { scope: 'areas', ids: [hold.id], origin: all.source });
  assert.deepEqual(file.delete, { objects: [ref.key] });
  const apply = X.preview(original, file);
  assert(!apply.problems.length);
  assert.equal(apply.counts.删除, 1);
  assert(!X.preview(apply.result, file).changed);
  original.levelDesign.objects.find((r) => r.id === ref.key).notes = '外发后补写的本地说明';
  assert(X.preview(original, file).conflicts.some((c) => c.label.includes('在本地已修改')));
  const separate = localCopy.levelDesign.objects.find((r) => r.name === '驾驶室');
  assert.deepEqual(
    X.delta(localCopy, 'level', { scope: 'areas', ids: [separate.id], origin: all.source }).delete,
    {}
  );
  const scoped = X.exportData(original, 'level', {
    scope: 'areas',
    ids: [original.levelDesign.objects.find((r) => r.name === '货舱').id],
    only: true
  });
  const pending = X.preview(blank(), scoped).result;
  assert(pending.exchange.levelPending.length);
  assert(!X.preview(pending, X.exportData(original, 'level')).result.exchange.levelPending?.length);
  console.log(
    'PASS scoped delta returns an explicit deletion only to its owner, new local note conflicts, full reimport clears held rows'
  );
}
