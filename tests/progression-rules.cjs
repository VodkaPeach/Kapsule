const { X, P: Projects, blank, assert } = require('./support/level-model.cjs');
const P = window.PG;
require('../assets/progression-sample.js');
const sample = P.ship();
const state = X.preview(blank(), sample).result;
const a = P.index(state),
  d = a.d;
const named = (name, list = d.growthItems) => list.find((n) => n.name === name);
const cutter = named('获得切割器'),
  drawing = named('解锁切割器图纸'),
  skill = named('学会水下切割'),
  A = named('打捞专精'),
  B = named('勘探专精');
const scrap = state.items.find((c) => c.title === '废金属').id;
const fact = { levels: { [drawing.id]: 1 }, balances: { [scrap]: 8 } };
const c = P.eligibility(a, cutter, fact);
assert.deepEqual(
  c.paths.map((p) => p.state),
  [true, null, null]
);
assert(!c.payable);
assert.equal(c.paths[0].costs[0].missing, 2);
assert.deepEqual(c.pending, []);
assert.equal(c.paths[1].costs[0].missing, 500);
assert.equal(c.paths[2].path.mode, 'external');
assert(P.eligibility(a, cutter, { levels: fact.levels, balances: { [scrap]: 10 } }).payable);
assert(P.eligibility(a, cutter, { quests: { 救援任务: true } }).payable);
assert(P.eligibility(a, cutter, { variables: { 商店等级: 2 } }).paths[1].state);
assert(!P.eligibility(a, cutter, { variables: { 商店等级: 1 } }).paths[1].state);
assert.deepEqual(P.trace(a, [cutter.id], false, c.paths[1].path.id), new Set([cutter.id]));
assert(P.trace(a, [skill.id]).has(drawing.id));
const current = { levels: { [skill.id]: 1 }, quests: { 救援任务: true } };
assert.deepEqual(P.eligibility(a, A, current).pending, []);
assert(P.eligibility(a, A, current).state);
current.quests.救援任务 = false;
assert.equal(P.eligibility(a, A, current).state, null);
assert.deepEqual(
  P.eligibility(a, A, current).pending.map((c) => c.key),
  ['获得船长信任']
);
current.manual = { 获得船长信任: true };
assert(P.eligibility(a, A, current).state);
assert(!P.eligibility(a, B, current).blocked);
current.levels[A.id] = 1;
assert(P.eligibility(a, B, current).blocked);
for (const [value, active] of [
  [50, true],
  [30, false],
  [51, true]
]) {
  current.attributes = { 协会声望: value };
  const status = P.eligibility(a, A, current);
  assert(status.obtained);
  assert.equal(status.active, active);
}
console.log(
  'PASS three paths, shared result, independent cost and eligibility, meaningful unknowns, exclusivity and activation'
);
function group(op, n, ...values) {
  const checks = values.map((state, i) => ({ state, pending: state === null ? [i] : [] }));
  return P.combine(op, checks, n);
}
for (const [op, n, values, result] of [
  ['all', 1, [], true],
  ['all', 1, [null, false], false],
  ['any', 1, [null, true], true],
  ['any', 1, [null, false], null],
  ['not', 1, [true], false],
  ['not', 1, [null], null],
  ['atLeast', 2, [false, null, true, false, true], true],
  ['atLeast', 2, [true, true, true, true, false], true],
  ['atLeast', 2, [false, false, false, null, true], null],
  ['atLeast', 2, [null, false, false, false, false], false]
]) {
  const check = group(op, n, ...values);
  assert.equal(check.state, result);
  assert.equal(check.pending.length, result === null ? 1 : 0);
}
const journey = structuredClone(sample);
journey.growthConditions.push(
  { id: 'invert', kind: 'group', pathId: 'salvage', parentId: 'licence', operator: 'not' },
  {
    id: 'between',
    pathId: 'salvage',
    kind: 'counter',
    key: '下潜',
    compare: 'between',
    value: 3,
    high: 8,
    parentId: 'invert'
  }
);
const other = X.preview(blank(), journey);
assert.deepEqual(other.problems, []);
const aa = P.index(other.result),
  alt = named('打捞专精', aa.d.growthItems);
const sn = named('学会水下切割', aa.d.growthItems);
for (const [times, ok] of [
  [2, true],
  [3, false],
  [8, false],
  [9, true]
]) {
  const step = P.eligibility(aa, alt, {
    levels: { [sn.id]: 1 },
    quests: { 救援任务: false },
    manual: { 获得船长信任: false },
    counters: { 下潜: times }
  });
  assert.equal(step.state, ok);
}
assert(!X.preview(other.result, journey).changed);
const partial = X.exportData(state, 'progression', { scope: 'selection', ids: [A.id, B.id] });
assert.equal(partial.growthLimits.length, 1);
assert.equal(partial.growthZones.length, 1);
const local = X.preview(blank(), partial);
assert.deepEqual(local.problems, []);
assert.equal(P.index(local.result).members(local.result.progression.growthLimits[0].id).length, 2);
const delta = {
  ...P.deltaSample(),
  growthLimits: [{ id: 'speciality', max: 2 }],
  growthConditions: [{ id: 'licence', operator: 'atLeast', amount: 2 }]
};
const update = X.preview(state, delta);
assert.equal(update.result.progression.growthLimits[0].max, 2);
assert.equal(update.result.progression.growthConditions.find((r) => r.kind === 'group').operator, 'atLeast');
assert(!X.preview(update.result, delta).changed);
const malformed = structuredClone(state);
let bad = malformed.progression.growthConditions.find((r) => r.kind === 'group');
bad.parentId = bad.id;
assert.throws(() => Projects.normalize(malformed), /条件组/);
bad.parentId = '';
malformed.progression.growthLimits[0].max = 0;
assert.throws(() => Projects.normalize(malformed), /互斥/);
const legacy = structuredClone(blank());
for (const k of P.optional) delete legacy.progression[k];
assert.deepEqual(Projects.normalize(legacy).progression, P.empty());
console.log(
  'PASS nested rules, NOT, AND, OR, at least N, range boundaries, graph references, delta and legacy data'
);

const edited = structuredClone(state);
const leaf = edited.progression.growthConditions.find((c) => c.kind === 'manual');
delete leaf.parentId;
const changedType = edited.progression.growthConditions.find((c) => c.kind === 'item');
delete changedType.targetId;
Object.assign(changedType, { kind: 'manual', key: '是否有工程资质' });
const patch = X.delta(edited, 'progression', { origin: sample.source, scope: 'all' });
assert(patch.growthConditions.some((r) => r.unset.includes('parentId')));
assert(patch.growthConditions.some((r) => r.unset.includes('targetId')));
const merged = X.preview(state, patch);
assert.deepEqual(merged.problems, []);
assert.deepEqual(merged.result.progression, edited.progression);
assert(!X.preview(merged.result, patch).changed);
assert.throws(
  () => X.preview(state, { ...patch, growthConditions: [{ id: 'trust', unset: ['pathId'] }] }),
  /可选字段/
);
const otherEdit = structuredClone(state);
otherEdit.progression.growthConditions.find((c) => c.id === leaf.id).parentId = '';
assert(X.preview(otherEdit, patch).conflicts.length);
const minimalRoutes = require('../docs/ai/examples/minimal.paths.progression.json');
const deltaRoutes = require('../docs/ai/examples/delta.paths.progression.json');
const minimalState = X.preview(blank(), minimalRoutes);
assert.deepEqual(minimalState.problems, []);
const switchFlag = X.preview(minimalState.result, deltaRoutes);
assert.deepEqual(switchFlag.problems, []);
assert.equal(switchFlag.result.progression.growthConditions[0].operator, 'atLeast');
assert(!X.preview(switchFlag.result, deltaRoutes).changed);
console.log(
  'PASS detached group delta, condition kind change, repeated import, unset protection and alternate sample'
);
