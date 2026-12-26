const { X, L, P, blank, ship, assert } = require('./support/level-model.cjs');
const s = ship(),
  sc = L.scene(s),
  d = s.levelDesign;
const ids = sc.all.filter((o) => o.kind === 'area').map((o) => o.id);
const kit = L.makeKit(sc, ids, '主舱布局', '仓库');
assert(kit.members.length > 10);
assert.equal(kit.links.length, 3);
const portable = L.portableKit(s, kit);
const fresh = blank(),
  saved = L.installKit(fresh, portable, {});
const first = structuredClone(fresh.items);
assert.equal(first.length, portable.items.length);
P.normalize(fresh);
const matched = L.installKit(fresh, portable, {});
assert.deepEqual(first, fresh.items);
const shape = L.installKit(fresh, portable, Object.fromEntries(portable.items.map((i) => [i.id, '@layout'])));
assert.equal(shape.members.filter((o) => o.kind === 'instance').length, 0);
assert.deepEqual(first, fresh.items);
const other = L.installKit(fresh, portable, Object.fromEntries(portable.items.map((i) => [i.id, '@new'])));
assert.equal(fresh.items.length, first.length * 2);
const level = L.addLevel(fresh.levelDesign, { name: '仓库' });
const originalKit = structuredClone(matched);
for (const p of [
  [0, 0],
  [70, 0]
]) {
  const { rows, links } = L.placeKit(L.scene(fresh), matched, p);
  assert(!links.some((a) => !rows.some((r) => r.id === a.from) || !rows.some((r) => r.id === a.to)));
  fresh.levelDesign.objects.push(...rows);
  fresh.levelDesign.passages.push(...links);
}
fresh.levelDesign.objects.at(-1).x = 100;
assert.deepEqual(matched, originalKit);
P.normalize(fresh);
console.log(
  'PASS portable kit, cross-project reuse, fresh identity, layout-only and independent internal connections'
);
const copy = L.copyLevel(d, sc.level, '副本'),
  otherBefore = structuredClone(L.inside(d, copy.id));
const snapshot = L.capture(s, sc.level.id, '原件');
d.versions.push(snapshot);
P.normalize(s);
const fish = s.items.find((o) => o.title === '巡游鱼');
fish.attrs[0].value = '3';
const object = d.objects.find((o) => o.name === '巡游鱼 01');
object.x += 4;
object.color = '#003366';
d.objects.push({ ...object, id: L.id() });
const diff = L.differences(s, snapshot);
assert.equal(diff.changed.length, 1);
assert.equal(diff.rows.length, 2);
assert(diff.rows.some((r) => r.fields?.includes('x')));
const restore = L.trial(s, (x) => L.materialize(x, snapshot));
const restored = restore.state;
assert.equal(restored.levelDesign.versions.length, 2);
assert.equal(restored.levelDesign.objects.find((r) => r.id === object.id).x, 29);
assert.deepEqual(L.inside(restored.levelDesign, copy.id), otherBefore);
assert.equal(restored.items.find((r) => r.id === fish.id).attrs[0].value, '3');
const before = structuredClone(restored);
const fork = L.trial(restored, (x) => L.materialize(x, snapshot, { [fish.id]: '@new' }, true, '历史打捞'));
assert.deepEqual(restored, before);
assert.equal(fork.state.items.length, s.items.length + 1);
assert.equal(fork.state.levelDesign.levels.length, 3);
assert.equal(
  L.inside(fork.state.levelDesign, fork.value).objects.find((r) => r.name === '巡游鱼 01').capsuleId,
  fork.state.items.at(-1).id
);
const missing = structuredClone(restored);
L.removal(missing, new Set([fish.id])).apply();
missing.items = missing.items.filter((i) => i.id !== fish.id);
P.normalize(missing);
const recovery = L.trial(missing, (x) => L.materialize(x, snapshot));
assert(recovery.state.items.some((i) => i.title === '巡游鱼' && i.id !== fish.id));
const exp = X.exportData(s, 'level', { history: true });
assert.equal(exp.versions.length, 1);
const external = X.preview(blank(), exp);
assert.deepEqual(external.problems, []);
const x = external.result;
assert(!X.preview(x, exp).changed);
const replay = L.trial(x, (t) => L.materialize(t, x.levelDesign.versions[0]));
assert.equal(replay.state.items.length, s.items.length);
assert.equal(X.exportData(s, 'level').versions.length, 0);
console.log(
  'PASS version diff, backup before restore, changed or missing definitions, fresh level and history exchange'
);

const otherCopy = ship(),
  here = otherCopy.levelDesign;
const version = L.capture(otherCopy, here.levels[0].id, '连接对照');
assert.deepEqual(L.differences(otherCopy, version).rows, []);
here.passages[0].cost = 10;
here.layers[1].locked = true;
here.portals[0].mode = '返航';
const changed = L.differences(otherCopy, version).rows;
for (const key of ['cost', 'locked', 'mode']) assert(changed.some((a) => a.fields?.includes(key)));
console.log('PASS single-level review includes changes to passages, layers and world entrances');
