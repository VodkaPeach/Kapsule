const { X, blank, assert, P: Projects } = require('./support/level-model.cjs');
require('../assets/progression-sample.js');
const P = window.PG,
  sample = P.ship(),
  state = X.preview(blank(), sample).result;
const a = P.index(state),
  d = a.d;
const by = (k, name) => d[k].find((x) => x.name === name);
const named = (name) => by('growthItems', name);
const tank = named('氧气瓶强化'),
  suit = named('深潜装备升级'),
  study = named('基础工程学'),
  skill = named('学会水下切割'),
  salvage = named('打捞专精'),
  survey = named('勘探专精');
const track = by('growthTracks', '潜水员等级'),
  cost = by('growthCurves', '装备强化成本');
const sum = (rows) => rows.reduce((n, r) => n + r.amount, 0);
const xp = P.advance(a, track, null, 320);
assert.deepEqual(xp.up, [2, 3]);
assert.equal(xp.state.total, 320);
assert.equal(xp.state.current, 70);
assert.equal(xp.needed, 200);
assert.equal(sum(xp.rewards), 2);
assert.equal(xp.rewards[0].id, state.items.find((x) => x.title === '技能点').id);
const split = P.advance(a, track, P.advance(a, track, null, 230).state, 90);
assert.deepEqual(split.state, xp.state);
assert.equal(sum(split.rewards), 1);
for (const overflow of ['stop', 'store', 'convert']) {
  const r = { ...track, overflow, max: 3, rate: 0.5, overflowId: xp.rewards[0].id };
  const first = P.advance(a, r, null, 320);
  assert.equal(first.state.total, overflow === 'store' ? 320 : 250);
  assert.equal(first.state.current, overflow === 'store' ? 70 : 0);
  assert.equal(sum(first.rewards), overflow === 'convert' ? 37 : 2);
  const second = P.advance(a, r, first.state, 20);
  assert.equal(sum(second.rewards), overflow === 'convert' ? 10 : 0);
  assert.deepEqual(second.up, []);
}
const single = P.advance(a, { ...track, continuous: false }, null, 320);
assert.equal(single.state.level, 2);
assert.equal(single.state.current, 220);
assert.deepEqual(P.advance(a, track, single.state, 0).state, xp.state);
const direct = by('growthTracks', '基地研发等级');
assert.equal(P.advance(a, direct, null, 9).state.level, 5);
assert.throws(() => P.advance(a, direct, null, 2.5), /整数/);
assert.equal(P.advance(a, track, null, 2, { direct: true }).state.level, 3);
assert.throws(() => P.advance(a, { ...track, xpName: '技巧' }, null, 10), /单位不一致/);
console.log(
  'PASS 320 XP, individual upgrades and rewards, three overflow policies, preventing duplicate claims'
);

for (const [source, result] of [
  ['min(pow(2,3), max(1,2)+3)', 5],
  ['max(1, (5+2)*2) - abs(-1)', 13],
  ['sqrt(9) + round(log(exp(2)))', 5],
  ['等级 * [工程 效率]', 12]
])
  assert.equal(P.formula(source, { 等级: 3, '工程 效率': 4 }), result);
for (const [formula, rx] of [
  ['2/0', /零/],
  ['等级+缺少', /变量/],
  ['sqrt(-1)', /有限/],
  ['max(4', /括号/],
  ['xxx(1)', /函数/],
  ['pow(2)', /参数/]
])
  assert.throws(() => P.formula(formula, { 等级: 1 }), rx);
for (const [value, round, precision, want] of [
  [12.3, 'ceil', 0, 13],
  [1.005, 'nearest', 2, 1.01],
  [-1.25, 'nearest', 1, -1.3],
  [-1.11, 'floor', 1, -1.2],
  [0.1 + 0.2, 'ceil', 1, 0.3]
])
  assert.equal(P.precise(value, { precision, round }), want);
assert.equal(P.precise(10, { min: 30 }), 30);
assert.throws(() => P.precise(10, { min: 4, max: 1 }), /最小值/);
const values = (item) =>
  P.series(P.create('growthCurves', { name: '测试', count: 3, base: 10, step: 2, rate: 2, ...item })).map(
    (r) => r.value
  );
const points = [
  { level: 1, value: 1 },
  { level: 3, value: 5 }
];
for (const [kind, want] of [
  ['linear', [10, 12, 14]],
  ['geometric', [10, 20, 40]],
  ['power', [10, 12, 18]],
  ['exponential', [10, 22.778112, 117.1963]],
  ['logarithm', [10, 12.197225, 13.218876]],
  ['sigmoid', [10.238406, 11, 11.761594]]
])
  assert.deepEqual(values({ kind }), want);
assert.deepEqual(
  values({ kind: 'formula', formula: 'base + pow(i, 2) * 速度', params: { 速度: 3 } }),
  [10, 13, 22]
);
assert.deepEqual(values({ kind: 'table', values: [5, 7, 8] }), [5, 7, 8]);
assert.deepEqual(
  values({
    kind: 'segments',
    segments: [
      { from: 1, to: 1, kind: 'linear' },
      { from: 2, to: 3, kind: 'formula', formula: '20+i' }
    ]
  }),
  [10, 20, 21]
);
assert.deepEqual(values({ kind: 'keys', points }), [1, 3, 5]);
assert.deepEqual(values({ kind: 'keys', points, interpolation: 'step' }), [1, 1, 5]);
assert.deepEqual(values({ kind: 'keys', points, interpolation: 'smooth' }), [1, 3, 5]);
const series = P.series(a.growthCurves.get(track.curveId), {
  income: 100,
  benefit: by('growthCurves', '氧气储量增益')
});
assert.equal(series.length, 100);
assert.equal(series.at(-1).sum, 257500);
assert.equal(series.at(-1).runs, 2575);
assert.equal(series[1].rate, 0.5);
assert.equal(series[1].delta, 50);
assert(series[1].marginal > 0 && series[1].efficiency > 0);
assert.match(P.series({ ...cost, kind: 'formula', formula: '1/0' })[0].error, /1 级.*零/);
const attrs = {
  attrs: [
    { key: '深度', type: 'quantity', value: '12', unit: '米' },
    { key: '极限', type: 'formula', value: '深度 * 2' },
    { key: '备注', type: 'text', value: '123' },
    { key: 'A', type: 'formula', value: 'B' },
    { key: 'B', type: 'formula', value: 'A' }
  ]
};
const numbers = P.baseAttributes(attrs, { attrs: { 深度: '15' } });
assert.deepEqual(numbers.attrs, { 深度: 15, 极限: 30 });
assert.equal(numbers.units.深度, '米');
assert(numbers.errors.every((t) => t.includes('相互引用')));
assert.equal(numbers.errors.length, 2);
assert.equal(attrs.attrs[0].value, '12');
assert.equal(attrs.attrs[2].value, '123');
console.log(
  'PASS 10 curve types, formulas, protected variables, units, original capsule attributes, 100 rows and marginal returns'
);

const fifth = P.atLevel(a, tank.id, 5),
  bottlePath = a.paths(tank.id)[0];
assert.equal(fifth.costs(bottlePath.id)[0].amount, 1);
assert.equal(a.caption('items', fifth.costs(bottlePath.id)[0].capsuleId), '稀有核心');
assert.equal(P.atLevel(a, tank.id, 2).costs(bottlePath.id)[0].amount, 5);
assert.equal(P.atLevel(a, tank.id, 3).costs(bottlePath.id)[0].amount, 8);
assert.equal(
  P.eligibility(a, tank, {
    levels: { [tank.id]: 4 },
    tracks: { [track.id]: xp.state },
    quests: { 深海探索认证: true }
  }).state,
  true
);
assert.equal(
  P.eligibility(a, tank, {
    levels: { [tank.id]: 4 },
    ranks: { [track.id]: 2 },
    quests: { 深海探索认证: true }
  }).state,
  false
);
assert.equal(P.eligibility(a, tank, { levels: { [tank.id]: 10 } }).reached, true);
assert(!P.eligibility(a, study, { levels: { [study.id]: 1 } }).payable);
const impact = P.curveImpact(a, cost.id, { ...cost, overrides: { ...cost.overrides, 5: 70 } });
assert.equal(impact.length, 2);
assert.deepEqual(impact.find((r) => r.item === tank).protected, [5]);
assert.deepEqual(impact.find((r) => r.item === suit).changes, [{ level: 5, from: 18, to: 70 }]);
assert.equal(P.config(a, tank).owner, 'object');
for (const upgrade of ['once', 'finite', 'repeat', 'unlimited'])
  assert.equal(P.ceiling(P.config(a, { ...tank, upgrade })), { once: 1, finite: 10 }[upgrade] || Infinity);
const draft = structuredClone(state),
  tiered = draft.progression;
P.setTier(tiered, tank.id, 3, ['conditions', 'costs'], { breakpoint: true });
P.setTier(tiered, tank.id, 4, ['paths', 'effects']);
P.setTier(tiered, salvage.id, 2, ['paths']);
P.validate(draft);
let ai = P.index(draft);
const fork = P.atLevel(ai, salvage.id, 2),
  path = fork.paths(salvage.id)[0],
  group = fork.conditions(path.id).find((r) => r.kind === 'group');
assert.equal(fork.children(group.id).length, 2);
assert.notEqual(path.id, a.paths(salvage.id)[0].id);
assert.equal(fork.conditions(path.id).length, 4);
P.setTier(tiered, tank.id, 4, ['costs']);
P.validate(draft);
ai = P.index(draft);
assert.equal(P.atLevel(ai, tank.id, 4).paths(tank.id)[0].id, bottlePath.id);
assert.equal(P.atLevel(ai, tank.id, 4).costs(bottlePath.id)[0].at, 4);
for (const [id, l] of [
  [tank.id, 3],
  [tank.id, 4],
  [salvage.id, 2]
])
  P.setTier(tiered, id, l, [], { breakpoint: false, notes: '' });
assert.deepEqual(draft, state);
console.log(
  'PASS explicit tier copies, reparenting and rollback, breakpoints, shared rule and fifth-level impact'
);

function depth(...nodes) {
  return P.computeStats(a, { levels: Object.fromEntries(nodes.map((r) => [r.id, 1])) }).results.get(
    '承压深度'
  );
}
assert.deepEqual(
  depth(study, skill, suit).lines.map((t) => t.value),
  [100, 120, 138]
);
assert.deepEqual(
  depth(skill, suit, survey).lines.map((t) => t.value),
  [100, 150, 170, 187]
);
const setting = (value, priority = 1) => ({ statOp: 'set', value, priority });
assert(P.stackValue(50, [setting(10), setting(12)]).error);
assert.equal(P.stackValue(50, [setting(10), setting(12, 2)]).value, 12);
assert.equal(
  P.stackValue(10, [
    { value: 15 },
    { value: 20, statOp: 'percent' },
    { value: 2, statOp: 'multiply' },
    { value: 52, statOp: 'upper' }
  ]).value,
  52
);
assert.equal(
  P.stackValue(10, [{ value: 15 }, { value: 20, statOp: 'percent' }], { order: 'bonusFirst' }).value,
  27
);
assert.throws(() => P.stackValue(1, [{ value: 8, unit: '秒' }], { unit: '米' }), /单位不一致/);
assert.throws(
  () =>
    P.stackValue(1, [
      { value: 8, statOp: 'upper' },
      { value: 10, statOp: 'lower' }
    ]),
  /下限超过上限/
);
const prize = P.rewardsAt(a, salvage, 1);
assert.equal(sum(prize.awards), 2);
for (const [value, active] of [
  [50, true],
  [20, false],
  [70, true]
]) {
  assert.equal(P.liveEffects(a, salvage, 1, { attributes: { 协会声望: value } }).length, active ? 1 : 0);
  assert.equal(P.rewardsAt(a, salvage, 1, prize.keys).awards.length, 0);
}
assert.equal(P.liveEffects(a, tank, 3).length, 1);
assert.equal(P.liveEffects(a, { ...tank, stack: 'accumulate' }, 3).length, 3);
console.log(
  'PASS grant ledger, ongoing effects, suspension, replacement, stacking, clamp and 138m / 187m traces'
);

const subset = X.exportData(state, 'progression', { scope: 'growthItems', ids: [tank.id] });
assert.equal(subset.growthCurves.length, 3);
assert.equal(subset.growthTracks.length, 1);
assert.equal(subset.growthRewards.length, 1);
assert.deepEqual(
  new Set(subset.growthStats.map((r) => r.name)),
  new Set(['氧气储量', '承压深度']),
  'prerequisite research contributes a second stat'
);
assert.equal(subset.growthShared.length, 1);
const whole = X.preview(blank(), subset);
assert.deepEqual(whole.problems, []);
assert(!X.preview(whole.result, subset).changed);
const patch = {
  ...P.deltaSample(),
  growthCosts: [],
  growthCurves: [{ id: 'metal-cost', overrides: { 2: 5, 5: 70 } }]
};
const change = X.preview(state, patch);
assert.equal(change.conflicts.length, 1);
assert.match(change.conflicts[0].label, /氧气瓶强化.*深潜装备升级/);
assert.equal(change.result.progression.growthCurves.find((r) => r.id === cost.id).overrides[5], undefined);
const revised = X.preview(state, patch, { decisions: { [change.conflicts[0].t]: 'remote' } });
assert.equal(revised.result.progression.growthCurves.find((r) => r.id === cost.id).overrides[5], 70);
assert(!X.preview(revised.result, patch).changed);
for (const bad of [
  {
    growthCurves: [
      {
        id: 'xp',
        kind: 'keys',
        points: [
          { level: 2, value: 1 },
          { level: 1, value: 2 }
        ]
      }
    ]
  },
  { growthRewards: [{ id: 'points', amount: -1 }] },
  { growthConditions: [{ id: 'rank', at: 0 }] },
  { growthCosts: [{ id: 'rare', at: 7 }] },
  { growthTracks: [{ id: 'diver', start: 200 }] }
]) {
  const data = { ...sample, ...bad };
  assert.throws(() => X.preview(blank(), data));
}
assert.equal(Projects.normalize(structuredClone(state)).progression.growthTiers[0].level, 5);
console.log('PASS scoped dependencies and reimport, shared edit confirmation, malformed data and snapshots');

const small = require('../docs/ai/examples/minimal.levels.progression.json');
const delta = require('../docs/ai/examples/delta.levels.progression.json');
const baseline = X.preview(blank(), small).result;
const edited = X.preview(baseline, delta);
assert(edited.problems.some((t) => t.includes('潜水员等级') && t.includes('确认')));
const applied = X.preview(baseline, delta, {
  decisions: Object.fromEntries(edited.conflicts.map((c) => [c.t, 'remote']))
});
assert.deepEqual(applied.problems, []);
const active = applied.result;
assert.equal(active.progression.growthCurves[0].step, 60);
assert.equal(active.progression.growthTiers[0].notes, '完成等级认证');
assert.equal(P.advance(P.index(active), active.progression.growthTracks[0], null, 300).state.current, 40);
assert.equal(sum(P.advance(P.index(active), active.progression.growthTracks[0], null, 300).rewards), 3);
assert(!X.preview(active, delta).changed);
const source = structuredClone(active);
source.snapshots = [{ id: 'base', data: baseline }];
const roundtrip = X.delta(source, 'progression', { snapshot: 'base' });
assert.equal(roundtrip.growthCurves[0].step, 60);
assert.equal(roundtrip.growthItems[0].maxLevel, 4);
const badState = structuredClone(baseline);
badState.progression.growthCurves[0].step = 88;
const conflict = X.preview(badState, delta);
assert(conflict.conflicts.some((c) => c.before === 88 && c.after === 60));
assert.equal(conflict.result.progression.growthCurves[0].step, 88);
console.log('PASS rank JSON examples, snapshot delta and local curve conflict');
