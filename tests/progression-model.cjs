const { X, L, P: Projects, blank, ship, assert, old } = require('./support/level-model.cjs');
const G = window.PG;
require('../assets/progression-sample.js');
const json = (k) => require('../docs/ai/examples/' + k + '.progression.json');
const { normalize, needsUpgrade } = Projects;
const copy = structuredClone;
for (const v of [2, 3, 4, 5, 6, 7]) {
  const before = v === 7 ? ship() : old(v);
  before.version = v;
  delete before.progression;
  if (v < 7)
    before.items.push({
      id: 'old',
      title: '切割器',
      attrs: [{ key: '切割深度', value: '五厘米' }],
      ...(v < 4 ? { placed: true, x: 7, y: 3 } : {})
    });
  before.snapshots = [{ id: 'saved', name: '上次保存', data: copy(before) }];
  const original = copy(before);
  assert(needsUpgrade(before));
  const migrated = normalize(before);
  assert.deepEqual(before, original);
  assert(!needsUpgrade(migrated));
  for (const version of [migrated, migrated.snapshots[0].data]) {
    assert.equal(version.version, 12);
    assert.deepEqual(version.progression, G.empty());
    assert.deepEqual(version.items[0].attrs, before.items[0].attrs);
    if (v === 7) assert.deepEqual(version.levelDesign, before.levelDesign);
  }
  assert.notEqual(migrated.progression, migrated.snapshots[0].data.progression);
}
const unconfigured = blank();
delete unconfigured.progression;
delete unconfigured.economy;
delete unconfigured.behavior;
assert.deepEqual(normalize(unconfigured).behavior, window.SB.empty());
assert.deepEqual(normalize(unconfigured).economy, window.EC.empty());
assert.deepEqual(normalize(unconfigured).progression, G.empty());
assert.deepEqual(normalize({ ...blank(), behavior: {} }).behavior, window.SB.empty());
for (const k of ['behavior', 'progression', 'economy']) {
  const current = blank();
  current[k] = null;
  assert.throws(() => normalize(current), /行为|成长|数值|经济/);
  const nested = blank();
  nested.snapshots = [{ id: 'old', name: '另一版本', data: current }];
  assert.throws(() => normalize(nested), /行为|成长|数值|经济/);
}
assert.throws(() => normalize({ ...blank(), progression: null }), /成长/);
assert.throws(() => normalize({ ...blank(), progression: { ...G.empty(), unknown: [] } }), /未知/);
console.log('PASS v2–7 detached project and snapshot upgrade, level media, invalid workspace protection');
for (const [k, get] of Object.entries({ minimal: G.minimal, full: G.ship, delta: G.deltaSample }))
  assert.deepEqual(json(k), get());
const file = G.ship(),
  initial = blank(),
  before = copy(initial);
const draft = X.preview(initial, file);
assert.deepEqual(initial, before);
assert.deepEqual(draft.problems, []);
assert.match(draft.warnings.join(' '), /货舱/);
const s = X.commitData(initial, draft);
assert.equal(s.snapshots.length, 1);
const again = X.preview(s, file);
assert(!again.changed);
assert.strictEqual(X.commitData(s, again), s);
let a = G.index(s);
const cutter = s.items.find((r) => r.title === '切割器');
const linked = s.progression.growthItems.filter((n) => n.capsuleId === cutter.id);
assert.equal(linked.length, 2);
assert.notEqual(linked[0].id, linked[1].id);
assert.equal(s.instances.length, 0);
assert.equal(s.edges.length, 0);
assert.equal(s.systems.length, 0);
const missing = s.progression.growthEffects.find((r) => r.kind === 'area');
assert.deepEqual(missing.pending, { source: 'kapsule-wreck', key: 'cargo', name: '沉船残骸 / 货舱' });
const capGone = copy(s),
  impact = G.removal(capGone, { items: new Set([cutter.id]) });
assert.equal(impact.lines.length, 3);
impact.apply();
capGone.items = capGone.items.filter((it) => it.id !== cutter.id);
assert.equal(normalize(capGone).progression.growthItems.filter((r) => r.pending).length, 2);
const broken = copy(s);
broken.progression.growthCosts[0].amount = -1;
assert.throws(() => normalize(broken), /数量/);
const own = X.exportData(s, 'progression');
assert.equal(own.growthCosts[0].amount, 10);
assert(!X.preview(s, own).changed);
const back = X.preview(blank(), own);
assert.deepEqual(back.problems, []);
assert.deepEqual(back.result.progression.growthEffects.at(-1).pending, missing.pending);
const patch = G.deltaSample();
const update = X.preview(s, patch);
assert.deepEqual(update.problems, []);
assert.equal(update.result.progression.growthCosts[0].amount, 12);
assert(!X.preview(update.result, patch).changed);
const changed = copy(s);
changed.progression.growthCosts[0].amount = 13;
const conflict = X.preview(changed, patch);
assert.equal(conflict.conflicts.length, 1);
assert.throws(() => X.commitData(changed, conflict), /确认/);
for (const choice of ['local', 'remote']) {
  const resolved = X.preview(changed, patch, { decisions: { [conflict.conflicts[0].t]: choice } });
  assert.equal(resolved.result.progression.growthCosts[0].amount, choice === 'remote' ? 12 : 13);
}
const omit = {
  ...G.deltaSample(),
  source: s.exchange.source,
  growthCosts: [{ id: s.progression.growthCosts[0].id, amount: 99 }]
};
assert.equal(X.preview(s, omit).conflicts.length, 1, 'missing baseline requires a decision');
const one = X.exportData(s, 'progression', {
  scope: 'selection',
  ids: [linked[1].id],
  dependencies: 'references'
});
assert(!X.canReplace(one));
const local = X.preview(blank(), one);
assert(local.result.progression.growthConditions.some((r) => r.pending));
assert.equal(local.result.progression.growthCosts.length, 2);
assert.throws(() => X.preview(s, { ...patch, delete: { items: [cutter.id] } }), /不能删除/);
const other = copy(s);
other.progression.growthItems[1].x = 1487;
assert.equal(X.preview(other, own).result.progression.growthItems[1].x, 1487);
assert.equal(X.preview(other, own, { layout: 'file' }).result.progression.growthItems[1].x, linked[0].x);
const removed = X.preview(s, { ...patch, growthCosts: [], delete: { growthItems: ['blueprint'] } });
assert(removed.warnings.some((t) => t.includes('待解析')));
assert(removed.result.progression.growthConditions.some((r) => r.pending?.key === linked[0].id));
assert.equal(removed.result.items.length, s.items.length);
console.log(
  'PASS identity, isolated progress, detachment, partial import, repeat, position, delta, conflicts and deletion'
);
const ld = ship();
const match = { matches: { [X.token('items', 'oxygen')]: '@new' } };
const combined = X.preview(ld, file, match);
assert.deepEqual(combined.problems, []);
const state = combined.result;
assert.deepEqual(state.levelDesign, ld.levelDesign);
const cargo = state.levelDesign.objects.find((o) => o.kind === 'area' && o.name === '货舱');
const effect = state.progression.growthEffects.find((r) => r.kind === 'area');
assert.equal(effect.targetId, cargo.id);
cargo.name = '深层货舱';
assert.match(G.index(state).caption('objects', effect.targetId), /深层货舱/);
const clone = L.copyLevel(state.levelDesign, state.levelDesign.levels[0], '沉船副本', 'all');
assert.equal(effect.targetId, cargo.id);
const otherArea = L.inside(state.levelDesign, clone.id).objects.find((o) => o.kind === 'area');
const move = G.removal(state, { objects: new Set([cargo.id]) });
assert.equal(move.lines.length, 1);
move.apply([otherArea.id]);
assert.equal(effect.targetId, otherArea.id);
assert.doesNotThrow(() => normalize(state));
const foreign = copy(ld);
foreign.exchange.links = [];
foreign.exchange.source = 'unrelated';
const ambiguous = X.preview(foreign, file, match);
assert(ambiguous.result.progression.growthEffects.find((r) => r.kind === 'area').pending);
const loss = X.preview(combined.result, {
  ...X.defaults,
  workspace: 'level',
  mode: 'delta',
  source: state.exchange.source,
  delete: { objects: [otherArea.id] }
});
assert(loss.result.progression.growthEffects.find((r) => r.kind === 'area').pending);
assert(loss.warnings.some((w) => w.includes('成长与解锁')));
console.log('PASS local and foreign level identity, rename, copy, retarget, deletion preview');
