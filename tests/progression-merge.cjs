const { setup, P, X, blank, assert } = require('./support/progression-walk.cjs');
const { s, find, file } = setup();
const key = find('growthCosts', 'bottle').id,
  clone = structuredClone;
const costs = (state) => state.progression.growthCosts.find((r) => r.id === key);
const clean = clone(s);
clean.snapshots = [{ id: 'base', data: s }];
const external = clone(clean),
  local = clone(s);
costs(external).overrides = { 5: 55, 9: 80 };
costs(local).overrides = { 3: 31 };
const delta = X.delta(external, 'progression', { snapshot: 'base' });
assert.deepEqual(
  delta.growthEdits.map((e) => [e.id, e.level, e.value]),
  [
    [key, 5, 55],
    [key, 9, 80]
  ]
);
const full = X.exportData(s, 'progression');
full.growthCosts.find((r) => r.id === key).overrides = { 5: 55, 9: 80 };
for (const input of [delta, full]) {
  const c = X.preview(local, input);
  assert.deepEqual(c.problems, []);
  assert.deepEqual(costs(c.result).overrides, { 3: 31, 5: 55, 9: 80 });
  assert(!X.preview(c.result, input).changed);
  assert.deepEqual(costs(local).overrides, { 3: 31 });
  const clash = clone(local);
  costs(clash).overrides[5] = 50;
  const result = X.preview(clash, input);
  assert.equal(result.conflicts.length, 1);
  assert.match(result.conflicts[0].label, /5 级/);
  assert.deepEqual(costs(result.result).overrides, { 3: 31, 5: 50, 9: 80 });
  const resolved = X.preview(clash, input, { decisions: { [result.conflicts[0].t]: 'remote' } });
  assert.deepEqual(costs(resolved.result).overrides, { 3: 31, 5: 55, 9: 80 });
}
const remote = (edits) => ({ ...P.deltaSample(), growthCosts: [], growthEdits: edits });
const patch = (level, value) => ({
  kind: 'growthCosts',
  id: 'bottle',
  field: 'overrides',
  level,
  ...(value == null ? { clear: true } : { value })
});
const c = X.preview(local, remote([patch(5, 51)]));
assert.deepEqual(c.problems, []);
assert.deepEqual(costs(c.result).overrides, { 3: 31, 5: 51 });
assert(!X.preview(c.result, remote([patch(5, 51)])).changed);
const back = X.delta(c.result, 'progression', { origin: file.source });
assert.deepEqual(back.growthEdits, [patch(3, 31)], 'sending edits back must exclude received levels');
assert(!back.growthCosts?.some((r) => r.overrides));
const changed = clone(c.result);
costs(changed).overrides[5] = 62;
assert(
  !X.preview(changed, remote([patch(5, 51)])).changed,
  'unchanged external value must not overwrite later local change'
);
assert(X.preview(changed, remote([patch(5, null)])).problems.length);
const cleared = X.preview(c.result, remote([patch(5, null)]));
assert.deepEqual(cleared.problems, []);
assert.deepEqual(costs(cleared.result).overrides, { 3: 31 });
assert(!X.preview(cleared.result, remote([patch(5, null)])).changed);
const diag = X.preview(local, { ...delta, baseline: undefined });
assert(diag.conflicts.some((v) => v.label.includes('基准')));
const original = clone(s);
costs(original).overrides = { 1: 3, 2: 6, 3: 9 };
const removed = clone(original);
removed.snapshots = [{ id: 'old', data: original }];
delete costs(removed).overrides[2];
const rm = X.delta(removed, 'progression', { snapshot: 'old' });
assert.deepEqual(rm.growthEdits, [{ ...patch(2, null), id: key }]);
const after = clone(original);
costs(after).overrides[3] = 11;
assert.deepEqual(costs(X.preview(after, rm).result).overrides, { 1: 3, 3: 11 });
const rules = setup((f) => {
  f.growthCurves.push(
    { id: 'tab', name: '逐级', kind: 'table', start: 5, count: 3, values: [3, 6, 9] },
    {
      id: 'keys',
      name: '关键点',
      kind: 'keys',
      points: [
        { level: 1, value: 2 },
        { level: 5, value: 5 }
      ]
    }
  );
});
const stepped = clone(rules.s);
const tab = stepped.progression.growthCurves.at(-2),
  keys = stepped.progression.growthCurves.at(-1);
tab.values[0] = 4;
keys.points[0].value = 1;
const leaf = (id, field, level, value) => ({ kind: 'growthCurves', id, field, level, value });
const cells = remote([
  leaf('tab', 'values', 6, 7),
  leaf('keys', 'points', 5, 7),
  leaf('keys', 'points', 3, 4),
  leaf('keys', 'markers', 5, '解锁切割器')
]);
const shifted = X.preview(stepped, cells);
assert.deepEqual(shifted.problems, []);
assert.deepEqual(shifted.result.progression.growthCurves.at(-2).values, [4, 7, 9]);
assert.deepEqual(shifted.result.progression.growthCurves.at(-1).points, [
  { level: 1, value: 1 },
  { level: 3, value: 4 },
  { level: 5, value: 7 }
]);
assert.equal(shifted.result.progression.growthCurves.at(-1).markers[5], '解锁切割器');
assert(!X.preview(shifted.result, cells).changed);
for (const bad of [
  [patch(5, 12), patch(5, 13)],
  [patch(1.1, 12)],
  [patch(1, null), patch(1, 1)],
  [patch(1, '3')],
  [{ ...patch(4, 1), clear: true }],
  [{ ...patch(4, 1), field: 'amount' }],
  [leaf('tab', 'values', 99, 8)],
  [leaf('missing', 'points', 2, 8)]
]) {
  assert.throws(() => X.preview(stepped, remote(bad)));
}
assert.throws(() =>
  X.preview(local, { ...remote([patch(5, 23)]), growthCosts: [{ id: 'bottle', overrides: { 2: 3 } }] })
);
assert.throws(() => X.preview(local, { ...remote([patch(5, 23)]), mode: 'full' }));
console.log(
  'PASS independent cell baselines, local and remote edits, clears, table offsets, keyframes, repeated return and malformed edits'
);

const example = require('../docs/ai/examples/delta.edits.progression.json');
const review = X.preview(s, example, { growthReview: true });
assert.equal(review.growthReview.rows.length, 3);
const approved = X.preview(s, example, {
  growthReview: true,
  decisions: Object.fromEntries(review.conflicts.map((f) => [f.t, 'remote']))
});
assert.deepEqual(approved.problems, []);
assert.equal(costs(approved.result).overrides[4], 9);
assert.equal(approved.result.progression.growthTracks[0].overrides[25], 910);
assert(!X.preview(approved.result, example, { growthReview: true }).changed);
assert.throws(
  () => X.preview(s, remote([leaf('missing', 'overrides', 4, 8)]), { growthReview: true }),
  /找不到/
);
const cleanPrice = X.preview(s, remote([patch(5, 51)])).result;
const sync = cleanPrice.exchange.links.find((l) => l.kind === 'growthCosts' && l.key === 'bottle');
assert.deepEqual(sync.synced, X.baseOf(costs(cleanPrice), 'growthCosts'));
const fieldOnly = X.delta(cleanPrice, 'progression', { origin: file.source });
assert.equal(fieldOnly.growthEdits, undefined);
console.log('PASS granular example, aggregate synchronization and unknown object guard');
const linear = setup(),
  shaped = structuredClone(linear.s);
shaped.snapshots = [{ id: 'old', data: linear.s }];
const curve = shaped.progression.growthCurves.find(
  (r) => r.id === linear.find('growthCurves', 'metal-cost').id
);
curve.kind = 'keys';
curve.points = [
  { level: 1, value: 3 },
  { level: 5, value: 8 }
];
const converted = X.delta(shaped, 'progression', { snapshot: 'old' });
assert.equal(converted.growthEdits, undefined);
assert.deepEqual(converted.growthCurves[0].points, curve.points);
const first = X.preview(linear.s, converted, { growthReview: true });
const done = X.preview(linear.s, converted, {
  growthReview: true,
  decisions: Object.fromEntries(first.conflicts.map((f) => [f.t, 'remote']))
});
assert.deepEqual(done.problems, []);
assert.deepEqual(done.result.progression.growthCurves, shaped.progression.growthCurves);
assert(!X.preview(done.result, converted, { growthReview: true }).changed);
console.log('PASS curve shape changes preserve the complete new keyframe table');

// Cross product of independent local, baseline and incoming values at levels 3 and 5.
{
  const f = {
    ...P.minimal(),
    items: [{ id: 'scrap', title: '废金属' }],
    growthCosts: [{ id: 'price', pathId: 'plan', amount: 4, capsuleId: 'scrap' }]
  };
  const s = X.preview(blank(), f).result;
  const row = (q) => q.progression.growthCosts[0];
  let checks = 0,
    conflicts = 0;
  const edits = [undefined, 20, 25];
  const options = edits.flatMap((a) =>
    edits.map((b) =>
      Object.fromEntries(
        [
          [3, a],
          [5, b]
        ].filter(([, v]) => v !== undefined)
      )
    )
  );
  function withValues(values) {
    const t = structuredClone(s);
    if (Object.keys(values).length) row(t).overrides = values;
    return t;
  }
  for (const original of options) {
    const start = withValues(original);
    for (const incoming of options) {
      const next = withValues(incoming);
      next.snapshots = [{ id: 'old', data: start }];
      const patch = X.delta(next, 'progression', { snapshot: 'old' });
      const snapshot = X.exportData(start, 'progression');
      snapshot.growthCosts[0].overrides = incoming;
      for (const local of options) {
        const copy = withValues({ ...local, 8: 17 });
        const clash = [],
          result = { ...local, 8: 17 },
          accept = { ...result };
        for (const n of [3, 5]) {
          const remote = incoming[n];
          if (remote === original[n] || remote === local[n]) continue;
          if (remote === undefined) delete accept[n];
          else accept[n] = remote;
          if (local[n] !== original[n]) {
            clash.push(n);
            continue;
          }
          if (remote === undefined) delete result[n];
          else result[n] = remote;
        }
        for (const file of [patch, snapshot]) {
          const view = X.preview(copy, file, { growthReview: true });
          assert.equal(view.conflicts.length, clash.length);
          assert.deepEqual(row(view.result).overrides, result);
          if (clash.length) {
            const yes = X.preview(copy, file, {
              growthReview: true,
              decisions: Object.fromEntries(view.conflicts.map((f) => [f.t, 'remote']))
            });
            assert.deepEqual(row(yes.result).overrides, accept);
            assert.deepEqual(yes.problems, []);
            conflicts++;
          }
          assert.deepEqual(row(copy).overrides, { ...local, 8: 17 });
          checks++;
        }
      }
    }
  }
  console.log(
    'PASS',
    checks,
    'independent three-way merges (full and delta),',
    conflicts,
    'field conflicts resolved explicitly, local level 8 preserved'
  );
}
