const { X, L, P, assert, old, blank, ship } = require('./support/level-model.cjs');
for (const [kind, build] of Object.entries(L.specialExamples)) {
  for (const [key, data] of Object.entries(build())) {
    assert.deepEqual(require('../docs/ai/examples/' + key + '.' + kind + '.level.json'), data);
    const state = key === 'delta' ? ship() : blank(),
      ctx = X.preview(state, data);
    assert.deepEqual(ctx.problems, []);
    assert(!X.preview(ctx.result, data).changed);
  }
}
const legacy = { ...old(7), levelDesign: { levels: [], floors: [], layers: [], objects: [], levelMedia: [] } };
assert.deepEqual(P.normalize(legacy).levelDesign, L.empty());
const s = ship(),
  d = s.levelDesign,
  main = d.levels[0],
  other = L.addLevel(d, { name: '码头' });
const port = { id: L.id(), levelId: other.id, name: '栈桥', floorId: d.floors.at(-1).id, x: 2, y: 4 };
d.portals.push(port);
d.portals[0].targetId = port.id;
d.portals[0].enabled = true;
const clone = L.copyLevel(d, main, '打捞副本');
const portals = d.portals.filter((p) => p.levelId === clone.id);
assert.equal(portals.length, 1);
assert.equal(portals[0].targetId, port.id);
assert.equal(portals[0].enabled, false);
assert.equal(d.portals[0].enabled, true);
const inner = L.byId(L.inside(d, clone.id).objects);
assert(
  d.passages
    .filter((p) => p.levelId === clone.id)
    .every((p) => inner.has(p.from) && inner.has(p.to) && (!p.doorId || inner.has(p.doorId)))
);
P.normalize(s);
const file = X.exportData(s, 'level', { scope: 'levels', ids: [main.id] });
assert.equal(file.passages.length, 5);
const separate = X.preview(blank(), file);
assert.deepEqual(separate.problems, []);
const missing = separate.result.levelDesign.portals[0];
assert.equal(missing.enabled, false);
assert.equal(missing.unresolved, port.id);
assert.match(missing.targetName, /码头/);
const whole = X.exportData(s, 'level');
const result = X.preview(blank(), whole);
assert.deepEqual(result.problems, []);
assert(!X.preview(result.result, whole).changed);
const rd = result.result.levelDesign;
assert.equal(rd.portals[0].targetId, rd.portals[1].id);
assert.equal(rd.portals[0].enabled, true);
assert.deepEqual(rd.palettes[0].slots.at(-1), { type: 'kit', ref: rd.kits[0].id });
L.removeLevel(d, other);
assert.equal(d.portals[0].enabled, false);
assert.equal(d.portals[0].targetId, '');
P.normalize(s);
console.log(
  'PASS LD-01 v7 compatibility, independent topology, passage copies, disabled world links and local scope'
);
const conflict = ship(),
  topic = L.specialExamples.structure().delta;
conflict.levelDesign.passages[0].cost = 7;
const preview = X.preview(conflict, topic);
assert(preview.conflicts.some((f) => f.label.includes('cost')));
assert.equal(preview.result.levelDesign.passages[0].cost, 7);
assert.throws(
  () => X.preview(ship(), { ...topic, passages: [{ id: 'access', from: 'fish-a' }] }),
  /两个不同区域/
);
const deleted = X.preview(ship(), { ...topic, passages: [], objects: [], delete: { objects: ['entrance'] } });
assert(deleted.changes.some((c) => c.action === '删除' && c.k === 'passages'));
assert(
  !X.preview(deleted.result, { ...topic, passages: [], objects: [], delete: { objects: ['entrance'] } }).changed
);
console.log('PASS topology-only draft, editable sample deltas, conflicts and cascade delete preview');

const filtered = ship(),
  grp = { ...filtered.groups[0], id: L.id(), name: '待开发' };
delete grp.fixedRole;
filtered.groups.push(grp);
const owner = filtered.levelDesign.levels[0].id;
filtered.levelDesign.filters.push({ id: L.id(), levelId: owner, name: '未放置分组', groupId: grp.id });
P.normalize(filtered);
const selected = X.exportData(filtered, 'level', { scope: 'levels', ids: [owner] });
assert(selected.groups.some((g) => g.id === grp.id));
const applied = X.preview(blank(), selected).result;
const fg = applied.levelDesign.filters[0].groupId;
assert.equal(applied.groups.find((g) => g.id === fg).name, grp.name);
const track = ship(),
  sd = track.levelDesign,
  previous = structuredClone(track);
track.snapshots = [{ id: 's0', data: previous }];
delete sd.objects.find((a) => a.name === '货舱').node;
delete sd.passages[0].doorId;
sd.bookmarks.push({
  id: L.id(),
  name: '沉船入口',
  levelId: sd.levels[0].id,
  floorId: sd.floors[0].id,
  x: 1,
  y: 4,
  z: 14
});
const change = X.delta(track, 'level', { scope: 'all', snapshot: 's0' });
assert.deepEqual(change.passages[0].unset, ['doorId']);
assert.deepEqual(change.objects.find((o) => o.unset?.includes('node')).unset, ['node']);
const combined = X.preview(previous, change);
assert.deepEqual(combined.problems, []);
assert(!combined.result.levelDesign.passages[0].doorId);
assert.equal(combined.result.levelDesign.bookmarks.length, 1);
assert(!X.preview(combined.result, change).changed);
console.log(
  'PASS saved filters carry unused groups, deltas unset passage and layout fields without changing definitions'
);
