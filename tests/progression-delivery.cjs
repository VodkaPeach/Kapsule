const { setup, P, X, Projects, blank, assert } = require('./support/progression-walk.cjs');
require('../assets/progression-plates.js');
const { s, d, a, find, item, track } = setup();
const graph = d.growthGraphs[0];
const preset = P.create('growthPresets', {
  name: '装备评审',
  scope: 'growthGraphs',
  ids: [graph.id],
  format: 'html',
  density: 'detail'
});
d.growthPresets.push(preset);
P.validate(s);
const old = structuredClone(s);
delete old.progression.growthPresets;
P.validate(old);
assert.deepEqual(old.progression.growthPresets, []);
const file = X.exportData(s, 'progression', { scope: 'growthPresets', ids: [preset.id] });
assert.equal(file.growthGraphs[0].id, graph.id);
assert(file.growthItems.length >= a.nodes(graph.id).length);
const received = X.preview(blank(), file).result;
const first = received.progression.growthPresets[0];
assert.deepEqual(first.ids, [received.progression.growthGraphs[0].id]);
assert.notEqual(first.id, preset.id);
assert.deepEqual(X.preview(received, file).result.progression, received.progression);
const update = structuredClone(s);
update.snapshots = [{ id: 'start', data: s }];
update.progression.growthPresets[0].density = 'compact';
const delta = X.delta(update, 'progression', { snapshot: 'start' });
assert.equal(delta.growthPresets[0].density, 'compact');
assert.equal(X.preview(received, delta).result.progression.growthPresets[0].density, 'compact');
first.density = 'standard';
const conflict = X.preview(received, delta);
assert.equal(conflict.conflicts[0].owner, X.token('growthPresets', preset.id));
assert.equal(conflict.result.progression.growthPresets[0].density, 'standard');
assert.equal(
  X.preview(received, delta, { decisions: { [conflict.conflicts[0].t]: 'remote' } }).result.progression
    .growthPresets[0].density,
  'compact'
);
assert(!JSON.stringify(P.context(s, s.exchange.source)).includes('装备评审'));
assert(!P.authorTask(s, { kind: 'inspect', scope: 'all', request: '检查' }).text.includes('装备评审'));
for (const patch of [
  { format: 'zip' },
  { scope: 'growthRuns' },
  { ids: [] },
  { levels: 'later' },
  { from: 7, to: 6 },
  { includeNotes: 'yes' },
  { ids: ['a', 'a'] },
  { density: 'x' },
  { values: 'code' }
]) {
  const v = structuredClone(s);
  Object.assign(v.progression.growthPresets[0], patch);
  assert.throws(() => P.validate(v));
}
const deleted = structuredClone(s);
deleted.progression.growthPresets[0].ids = ['gone'];
assert.throws(() => P.editableGrowth(deleted, deleted.progression.growthPresets[0]), /重新选择/);
console.log('PASS named growth delivery presets, migration, scope, reference mapping, merge and privacy');
const { s: ship, d: design, a: index, item: node, find: row, track: trackId, play } = setup();
const secret = '请勿外传 · 岛礁';
design.growthGraphs[0].description = secret;
design.growthItems[0].notes = secret;
design.growthPlans[0].name = secret;
design.growthEffects[0].notes = secret;
design.growthTemplates.push(P.capture(ship, { name: secret, ids: [design.growthGraphs[0].id] }));
design.growthRuns.push(P.archiveWalk(index, play('sortie'), secret));
const oxygen = row('items', 'oxygen');
oxygen.notes = secret;
oxygen.engineRefs = [{ engine: 'Godot', key: 'res://air.tscn' }];
oxygen.attrs.push({ key: '策划说明', type: 'text', value: secret });
const curve = row('growthCurves', 'metal-cost');
curve.kind = 'formula';
curve.formula = 'base + step * i';
curve.params = {};
curve.extra = { notes: secret };
const bottle = row('growthCosts', 'bottle');
bottle.overrides = { 4: 37, 7: 58 };
const orig = structuredClone(ship);
const expression = P.growthEngine(ship, { includeNotes: true, report: true, costs: false, effects: false });
assert.equal(expression.type, 'kapsule-progression-engine');
assert.equal(expression.growthCurves.find((x) => x.id === curve.id).formula, curve.formula);
assert.equal(expression.growthCosts.find((x) => x.id === bottle.id).overrides[4], 37);
assert.equal(expression.growthItems.find((r) => r.id === node('tank')).ruleId, design.growthShared[0].id);
assert.equal(expression.items.find((x) => x.id === oxygen.id).engineRefs[0].key, 'res://air.tscn');
assert.deepEqual(expression.growthSettlements, design.growthSettlements);
assert.deepEqual(expression.growthResets, design.growthResets);
assert.equal(expression.growthLimits.length, 1);
assert(expression.warnings.some((x) => x.includes('货舱')));
assert.throws(() => X.preview(blank(), expression));
const expanded = P.growthEngine(ship, { values: 'levels' });
for (const payload of [expression, expanded]) {
  const text = JSON.stringify(payload);
  for (const term of [
    secret,
    '"x":',
    '"y":',
    '"zoneId":',
    'growthRuns',
    'growthProfiles',
    'growthTemplates',
    'growthVersions',
    'growthPresets',
    '"notes":',
    'growthBookmarks',
    '"art":',
    '"locked":',
    '"bindings":'
  ])
    assert(!text.includes(term), term);
}
assert(!JSON.stringify(expanded).includes(curve.formula));
assert.equal(expanded.growthCurves.find((r) => r.id === curve.id).kind, 'table');
const mapped = expanded.growthCosts.find((r) => r.id === bottle.id).levelValues;
for (let i = 1; i <= 10; i++) {
  const cost = P.atLevel(index, node('tank'), i)
    .costs(bottle.pathId)
    .find((c) => c.id === bottle.id);
  if (cost) assert.equal(mapped[i], cost.amount);
  else assert(!Object.hasOwn(mapped, i));
}
assert.equal(expanded.growthTracks[0].levelValues[101], 5050);
assert.equal(expanded.growthTracks[0].levelValues[2], 100);
assert.deepEqual(ship, orig);
const slice = P.growthEngine(ship, {
  scope: 'growthRange',
  rangeKind: 'growthItems',
  ids: [node('tank')],
  from: 4,
  to: 6,
  values: 'levels'
});
assert.equal(slice.scope.from, 4);
assert.equal(slice.scope.to, 6);
assert.equal(
  slice.growthItems.some((r) => r.id === node('hold')),
  false
);
assert.equal(slice.growthCosts.find((r) => r.id === bottle.id).levelValues[4], 37);
assert(!JSON.stringify(slice.growthCosts).includes('"7":58'));
const xp = P.growthEngine(ship, {
  scope: 'growthRange',
  rangeKind: 'growthTracks',
  ids: [trackId('diver')],
  from: 20,
  to: 50,
  values: 'levels'
});
assert.equal(Object.keys(xp.growthTracks[0].levelValues).length, 31);
assert.equal(xp.growthItems.length, 0);
assert.deepEqual(
  xp.growthCurves.map((c) => [c.start, c.count]),
  [[20, 31]]
);
// A curve's preview length is independent from the levels calculated by a track.
{
  const short = structuredClone(ship);
  short.progression.growthCurves[0].count = 10;
  P.validate(short);
  const cut = P.growthEngine(short, {
    scope: 'growthRange',
    rangeKind: 'growthTracks',
    ids: [trackId('diver')],
    from: 20,
    to: 50,
    values: 'levels'
  });
  assert.equal(cut.growthCurves[0].start, 20);
  assert.equal(cut.growthCurves[0].count, 31);
  assert.deepEqual(cut.growthCurves[0].values, Object.values(cut.growthTracks[0].levelValues));
  assert.equal(short.progression.growthCurves[0].count, 10);
}
const only = P.growthEngine(ship, {
  scope: 'growthRange',
  rangeKind: 'growthCurves',
  ids: [curve.id],
  from: 3,
  to: 5,
  values: 'levels'
});
assert.equal(only.growthCurves[0].values.length, 3);
assert.equal(only.items.length, 0);
assert.throws(
  () =>
    P.growthEngine(ship, {
      scope: 'growthRange',
      rangeKind: 'growthCurves',
      ids: [curve.id],
      from: 40,
      to: 50
    }),
  /交集/
);
curve.formula = 'missing * level';
assert.throws(() => P.growthEngine(ship, { values: 'levels' }), /missing/);
assert.equal(P.growthEngine(ship, {}).growthCurves.find((r) => r.id === curve.id).formula, curve.formula);
console.log(
  'PASS stable engine identities, private fields, deferred LD targets, materialized levels and scoped ranges'
);
function read(s, raw = {}) {
  return window.LD.consume(P.deliveryBook(P.deliverySlice(s, { format: 'html', ...raw })));
}
{
  const { s, d, a, find, item, resource } = setup();
  const secret = '用户私有字段';
  const original = find('items', 'suit');
  const second = {
    ...structuredClone(original),
    id: 'same-title',
    attrs: [{ key: '承压深度', value: '999', unit: '米', type: 'quantity' }]
  };
  s.items.push(second);
  original.attrs = [
    { key: '基础承压', value: '887766', type: 'quantity', unit: '米' },
    { key: '基础承压', value: '50', type: 'quantity', unit: '米' },
    { key: '倍数', value: '2', type: 'integer' },
    { key: '承压深度', value: 'max([基础承压] * [倍数], 0)', type: 'formula', unit: '米' },
    { key: 'max', value: '882233', type: 'integer' },
    { key: '内部来源', value: secret, type: 'text' },
    { key: '内部数字', value: '887766', type: 'integer' }
  ];
  find('growthStats', 'depth').attrKey = '';
  d.growthGraphs[0].description = secret;
  d.growthItems[0].notes = secret;
  for (const k of [
    'growthEffects',
    'growthConditions',
    'growthCosts',
    'growthTiers',
    'growthZones',
    'growthLimits',
    'growthPaths'
  ])
    d[k][0].notes = secret;
  d.growthCurves[0].markers = { 23: secret };
  d.growthPresets.push(P.create('growthPresets', { name: secret }));
  d.growthVersions.push(P.capture(s, { name: secret, version: true, ids: [d.growthGraphs[0].id] }));
  d.growthRuns.push(P.archiveWalk(a, P.newWalk(a), secret));
  const before = structuredClone(s);
  const book = read(s);
  const data = P.index({ ...P.empty(), ...book.walk });
  assert.equal(P.statBase(data, data.stats.get('承压深度')).base, 100);
  assert.deepEqual(
    data.items.get(resource('suit')).attrs.map((v) => v.key),
    ['承压深度', '基础承压', '倍数']
  );
  assert(!data.items.has(second.id));
  assert(!JSON.stringify(book).includes(secret));
  assert(!JSON.stringify(book).includes('887766'));
  assert(!JSON.stringify(book).includes('882233'));
  assert(!JSON.stringify(P.growthEngine(s)).includes('882233'));
  assert(!JSON.stringify(P.growthEngine(s)).includes(secret));
  assert(JSON.stringify(read(s, { includeNotes: true })).includes(secret));
  assert.equal(P.visibleGrowthRows(book.curves[0].rows, 'marks').find((v) => v.level === 23).mark, true);
  assert(!P.growthMarkdown(book).includes(secret));
  assert(!window.LD.consume(P.growthPlates(book)).join('').includes(secret));
  const annotated = read(s, { includeNotes: true, scope: 'growthCurves', ids: [d.growthCurves[0].id] });
  assert(window.LD.consume(P.growthPlates(annotated)).join('').includes(secret));
  assert(P.growthTable(annotated).some((r) => r.includes(secret)));
  for (const raw of [{ effects: false }, { costs: false }]) {
    const partial = read(s, { ...raw, report: true, checks: true });
    assert(!partial.walk && !partial.extras.length);
    assert(!P.growthTable(partial)[0].includes(raw.costs === false ? '成本' : '效果与奖励'));
  }
  for (const rangeKind of P.rangeKinds) {
    const key = {
      growthItems: item('tank'),
      growthTracks: d.growthTracks[0].id,
      growthCurves: d.growthCurves[0].id
    }[rangeKind];
    const partial = read(s, {
      scope: 'growthRange',
      rangeKind,
      ids: [key],
      from: 4,
      to: 6,
      extra: { growthItems: [item('hold')] },
      report: true,
      checks: true
    });
    assert(!partial.walk && !partial.extras.length);
    const lines = P.growthTable(partial)
      .slice(1)
      .filter((row) => row[3]);
    assert.deepEqual(
      lines.map((row) => row[3]),
      ['4', '5', '6']
    );
    assert(!JSON.stringify(partial).includes('货舱'));
  }
  const isolated = read(s, {
    scope: 'growthCurves',
    ids: [d.growthCurves[0].id],
    checks: true,
    report: true
  });
  assert(!isolated.walk && !isolated.extras.length);
  const cut = read(s, { scope: 'growthGraphs', ids: [d.growthGraphs[0].id] });
  assert(!cut.walk.growthPlans.some((v) => v.name === '救援与专精改选'));
  assert(!JSON.stringify(cut).includes('货舱'));
  assert.equal(
    read(s, { scope: 'growthItems', ids: [item('get')] }).groups[0].nodes.find((n) => n.id === item('get'))
      .rows.length,
    3
  );
  assert.deepEqual(before, s);
  for (const plan of d.growthPlans) {
    const w = P.newWalk(a, { planId: plan.id }),
      copy = P.newWalk(data, { planId: plan.id });
    for (const action of a.steps(plan.id)) {
      const x = P.applyWalk(a, w, action, { plan: true }),
        y = P.applyWalk(data, copy, data.growthSteps.get(action.id), { plan: true });
      assert(x.ok && y.ok, x.reason || y.reason);
      const publicFacts = (a, q) =>
        JSON.parse(JSON.stringify(P.facts(a, q), (k, v) => (k === 'notes' ? undefined : v)));
      assert.deepEqual(publicFacts(data, copy.state), publicFacts(a, w.state));
    }
  }
}
{
  const { s, d, a, item } = setup();
  const material = s.items.find((v) => P.resourceUnit(v) === '块');
  material.attrs = [
    { key: '计量单位', value: '块', type: 'text' },
    { key: '单位', value: '组', type: 'text' }
  ];
  const projected = P.growthEngine(s).items.find((r) => r.id === material.id);
  assert.equal(P.resourceUnit(projected), P.resourceUnit(material));
  // Older capsules can contain repeated attribute names. Units use the first row,
  // while numeric formula variables use the last value for each key.
  material.attrs.push({ key: '计量单位', value: secret, type: 'text' });
  const duplicate = Projects.normalize(s);
  const before = structuredClone(duplicate);
  for (const result of [P.growthEngine(duplicate), read(duplicate).walk]) {
    const output = result.items.find((v) => v.id === material.id);
    assert.equal(P.resourceUnit(output), '块');
    assert.deepEqual(output.attrs, [material.attrs[0]]);
    assert(!JSON.stringify(result).includes(secret));
  }
  assert.deepEqual(duplicate, before);
  const gear = a.items.get(a.stats.get('承压深度').capsuleId);
  gear.attrs = [
    { key: '单位', type: 'text', value: '米' },
    { key: '单位', type: 'integer', value: '50' },
    { key: '承压深度', type: 'formula', value: '[单位] * 2', unit: '米' }
  ];
  for (const result of [P.growthEngine(s), read(s).walk]) {
    const output = result.items.find((v) => v.id === gear.id);
    assert.equal(P.resourceUnit(output), '米');
    assert.equal(P.baseAttributes(output).attrs['承压深度'], 100);
  }
  assert.deepEqual([...P.attributeKeys('max([max], 1) + sqrt([最小值])')], ['max', '最小值']);
  const file = require('../docs/ai/examples/full.delivery.progression.json');
  const delta = require('../docs/ai/examples/delta.delivery.progression.json');
  const small = X.preview(blank(), require('../docs/ai/examples/minimal.delivery.progression.json')).result;
  assert.equal(small.progression.growthPresets[0].scope, 'all');
  const base = X.preview(blank(), file).result;
  const next = X.preview(base, delta, { growthReview: true });
  assert.equal(next.growthReview.rows.length, 3);
  assert.equal(next.result.progression.growthPresets[1].to, 60);
  assert.equal(next.result.progression.growthPresets[0].density, 'compact');
  assert.equal(P.fieldLabel('growthPresets', 'density'), '信息密度');
  assert.deepEqual(base.progression.growthPresets[0].foldedIds, [base.progression.growthZones[0].id]);
  const created = P.create('growthPresets', { name: '分支', scope: 'growthBranches', ids: [item('get')] });
  d.growthPresets.push(created);
  const branch = X.exportData(s, 'progression', { scope: 'growthPresets', ids: [created.id] });
  assert(branch.growthItems.some((r) => r.id === item('hold')));
  const back = X.preview(blank(), branch).result;
  assert(
    read(back, back.progression.growthPresets[0]).groups.some((g) =>
      g.nodes.some((n) => n.name === '开放货舱探索')
    )
  );
  const range = { format: 'html', scope: 'growthRange', from: 8, to: 9, ids: [item('tank')] };
  const raw = P.editableGrowth(s, range);
  assert(!raw.growthTiers.length);
  assert.equal(raw.growthScope.from, 8);
  assert.equal(raw.growthScope.to, 9);
  const shared = a.growthShared.values().next().value;
  shared.upgrade = 'unlimited';
  const payload = P.growthEngine(s, { scope: 'growthItems', ids: [item('tank')], values: 'levels', to: 17 });
  assert(payload.warnings.some((v) => v.includes('17 级')));
  assert.throws(() => P.growthEngine(s, { values: 'levels', to: 10001 }), /10000/);
}
{
  const { s, d, find } = setup();
  const opts = { scope: 'growthGraphs', ids: [d.growthGraphs[0].id], checks: true, report: true };
  assert(read(s, opts).walk);
  Object.assign(d.growthSettlements[0], {
    mode: 'effect',
    effectId: find('growthEffects', 'guild-award').id
  });
  P.validate(s);
  const partial = read(s, opts);
  assert(!partial.walk);
  assert(!partial.extras.some((row) => row.section === '走查报告'));
  assert(partial.notices.some((v) => v.includes('结算') && v.includes('范围外')));
  const engine = P.growthEngine(s, opts);
  assert(engine.warnings.some((v) => v.includes('结算') && v.includes('范围外')));
  assert(!engine.growthEffects.some((r) => r.id === d.growthSettlements[0].effectId));
  assert(read(s, { ...opts, ids: [...opts.ids, d.growthGraphs[1].id] }).walk);
  assert(read(s).walk);
}
{
  const { s, find } = setup();
  Object.assign(find('growthSteps', 'leave'), { kind: 'end', outcome: 'death' });
  P.validate(s);
  const checked = read(s, { checks: true });
  const expected = checked.extras.filter((v) => v.section === '检查');
  assert(expected.some((v) => v.rule.includes('无法结算')));
  for (const format of ['md', 'xlsx', 'svg']) {
    const report = read(s, { checks: true, format });
    assert.deepEqual(
      report.extras.filter((v) => v.section === '检查'),
      expected
    );
    assert(!report.walk && !report.extras.some((r) => r.section === '走查报告'));
  }
}
console.log(
  'PASS matched live walks, duplicate names, numeric attribute closure, anonymous projections, bounds, mapped branches and imported preset edits'
);
