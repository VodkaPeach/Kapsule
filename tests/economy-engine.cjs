'use strict';
const { X, blank, assert } = require('./support/level-model.cjs'),
  E = window.EC;
const b = blank(),
  s = X.commitData(b, X.preview(b, E.deliverySample())),
  d = s.economy,
  m = E.byId(s),
  settings = d.ecDeliveries[0],
  cash = s.items.find((r) => r.title === '金币');
cash.notes = '只给策划的金币备注';
cash.attrs.push({ key: '临时注释', value: '不可带出这条属性', type: 'text' });
cash.engineRefs = [
  { engine: 'Godot', key: 'res://econ/coin.tres' },
  { engine: 'Unity', key: 'internal/coin' }
];
d.ecStudies.at(-1).notes = '私人金额';
const before = structuredClone(s);
const file = E.engineDelivery(s, settings);
assert.equal(file.type, 'kapsule-economy-engine');
assert.equal(file.version, 1);
assert.equal(file.capsules.length, 2);
assert.equal(file.capsules.find((r) => r.id === cash.id).resource, 'res://econ/coin.tres');
assert.deepEqual(
  file.unmapped.map((i) => i.name),
  ['打捞遗物']
);
assert.equal(file.config.ecModels.length, 2);
assert.equal(file.config.ecStocks.length, 4);
assert.equal(file.config.ecRules.length, 2);
assert.deepEqual(
  file.config.ecRules.map((r) => r.roundAt),
  ['unit', 'deal']
);
assert.equal(file.config.ecResources[0].capsuleId, cash.id);
assert(
  !/内部|internal|只给策划|不可带出|私人金额|ecDeliveries|ecNodes|exchange|snapshots/.test(
    JSON.stringify(file)
  )
);
assert.equal(file.static.definitions.find((r) => r.name === '回收率').value, 85);
assert.equal(file.static.definitions.find((r) => r.name === '回收率').unit, '%');
assert.equal(file.static.stocks.find((r) => r.name === '普通遗物').initial, 3);
assert(file.dynamic.some((r) => r.kind === 'ecRules' && r.id === d.ecRules.at(-1).id));
assert.deepEqual(E.engineDelivery(s, { ...settings, engine: ' godot ' }).capsules, file.capsules);
assert.deepEqual(s, before);
const all = E.engineDelivery(s, { ...d.ecDeliveries[1], segments: 4, examples: false });
assert.equal(all.verification, undefined);
assert(all.static.curves.some((r) => r.samples.some((p) => p.x === 20 && p.y === 1.3)));
assert.equal(all.static.tables[0].rows[2].values[3], 45.5);
assert(all.dynamic.some((r) => r.kind === 'ecDrops'));
assert(all.config.ecRecipes.length && all.config.ecRewards.length && all.config.ecDisposals.length);
assert.equal(
  all.static.bindings.find((r) => r.name.includes('标准氧气瓶') && r.name.includes('最大容量')).value,
  120
);
assert(
  all.dynamic.some(
    (r) => r.kind === 'ecDefinitions' && r.id === d.ecDefinitions.find((r) => r.role === 'variable').id
  )
);
const rules = E.engineDelivery(s, { ...settings, values: 'rules', examples: false });
assert.equal(rules.static, undefined);
assert.equal(rules.config.ecDefinitions.length, 3);
const changed = structuredClone(s);
changed.economy.ecDefinitions.push(
  { id: 'volatile', role: 'variable', name: '变化量', value: 11 },
  { id: 'derived', name: '非静态', formula: '[def:volatile] + 1' },
  { id: 'invalid', name: '除零', formula: '1 / 0' }
);
const out = E.engineDelivery(changed, { examples: false });
assert(!out.static.definitions.some((x) => ['volatile', 'derived', 'invalid'].includes(x.id)));
assert(out.dynamic.some((x) => x.id === 'derived'));
assert(out.unverified.some((x) => x.id === 'invalid'));
assert.throws(() => E.engineDelivery(s, { ...settings, dependencies: 'picked' }), /缺少|外部|依赖/);
console.log(
  'PASS scoped engine config, shared mappings, static readings and dynamic or invalid dependencies'
);

const suite = file.verification;
assert.equal(suite.cases.length, 2);
assert.deepEqual(
  suite.cases.map((x) => x.readings.find((r) => r.key === 'net').expected),
  [27, 28]
);
assert(suite.cases.every((c) => c.steps[0].receipts[0].raw === 28.05));
assert.deepEqual(
  suite.cases.map((c) => c.steps[0].receipts[0].roundAt),
  ['unit', 'deal']
);
assert.equal(suite.cases[0].steps[0].receipts[0].unitRaw, 9.35);
assert.equal(suite.cases[0].steps[0].receipts[0].unitRounded, 9);
assert.equal(suite.cases[0].steps[0].rounding, 'floor');
const template = E.engineTemplate(file);
assert.equal(template.type, 'kapsule-economy-results');
assert.equal(template.cases[1].values.net, null);
assert.equal(E.compareDelivery(file, template).passed, 0);
assert.equal(E.compareDelivery(file, template).failed, 0);
const returned = structuredClone(template);
for (const [i, c] of suite.cases.entries())
  for (const r of c.readings) returned.cases[i].values[r.key] = r.expected;
const report = E.compareDelivery(file, JSON.stringify(returned));
assert(report.passed >= 8 && report.failed === 0 && report.unverified === 0);
returned.cases[0].values.net = 28;
const wrong = E.compareDelivery(file, returned);
assert.equal(wrong.failed, 1);
const diff = wrong.rows.find((r) => r.status === 'failed');
assert.equal(diff.delta, 1);
assert.equal(diff.modelId, d.ecModels.at(-2).id);
assert.match(diff.name, /逐件取整/);
const changedStep = suite.cases[0].readings.find((r) => r.key === 'step.1.amount.1');
returned.cases[0].values[changedStep.key] = 28;
assert.equal(
  E.compareDelivery(file, returned).rows.find((r) => r.status === 'failed').ruleId,
  d.ecRules.at(-2).id
);
assert.equal(E.compareDelivery(file, { ...returned, cases: [] }).unverified, report.rows.length);
assert.throws(
  () => E.compareDelivery(file, { ...returned, cases: [returned.cases[0], returned.cases[0]] }),
  /重复/
);
assert.throws(
  () => E.compareDelivery(file, { ...returned, cases: [{ id: 'not-here', values: {} }] }),
  /未包含|未知/
);
assert.throws(
  () =>
    E.compareDelivery(file, { ...returned, cases: [{ id: returned.cases[0].id, values: { net: '27' } }] }),
  /数值|数字/
);
assert.throws(() => E.compareDelivery(file, { ...returned, revision: 'other' }), /批次|版本/);
assert.throws(() => E.compareDelivery(file, { ...returned, passed: true }), /字段/);
assert.throws(
  () =>
    E.compareDelivery(file, {
      ...returned,
      cases: [{ id: returned.cases[0].id, values: { net: 27 }, expected: 27 }]
    }),
  /字段/
);
const loose = E.engineDelivery(s, { ...settings, tolerance: 0.01 });
const slight = E.engineTemplate(loose);
slight.cases[0].values.net = 27.01;
assert.equal(E.compareDelivery(loose, slight).passed, 1);
assert.throws(() => E.compareDelivery(loose, returned), /批次|版本/);
const stats = E.engineDelivery(s, { segments: 4 });
const reply = E.engineTemplate(stats),
  tests = stats.verification.cases;
const index = tests.findIndex((c) => c.id === 'case.' + d.ecCases[0].id),
  random = tests[index];
assert.equal(random.kind, 'seeded');
assert.equal(random.seed, 'wreck-17');
assert.equal(random.readings[0].expected, 5340);
reply.cases[index].values.wallet = 5340;
assert.equal(E.compareDelivery(stats, reply).passed, 1);
reply.cases[index].seed = 'other';
assert.equal(E.compareDelivery(stats, reply).passed, 0);
const chance = tests.findIndex((c) => c.id === 'case.' + d.ecCases[1].id);
assert.equal(tests[chance].kind, 'statistical');
reply.cases[chance].observations = Array(999).fill(0);
assert.equal(E.compareDelivery(stats, reply).passed, 0);
reply.cases[chance].observations.push(0);
assert.equal(E.compareDelivery(stats, reply).passed, 1);
reply.cases[chance].observations = Array(1000).fill(1);
assert.equal(E.compareDelivery(stats, reply).failed, 1);
reply.cases[chance].observations[0] = 2;
assert.throws(() => E.compareDelivery(stats, reply), /0.*1/);
assert.deepEqual(s, before);
console.log(
  'PASS verifiable receipts, blank returns, stable revision, tolerance, differences, fixed seed and statistical acceptance'
);

const { execFileSync } = require('node:child_process');
const decimal = (f) =>
  JSON.parse(
    execFileSync('python3', [require.resolve('./support/economy-receipts.py')], {
      input: JSON.stringify(f),
      encoding: 'utf8'
    })
  );
for (const price of [11, 12, 12.05, 23.7, 1.2]) {
  const copy = structuredClone(s);
  copy.economy.ecDefinitions.find((r) => r.name === '普通遗物标价').value = price;
  const pkg = E.engineDelivery(copy, settings),
    external = decimal(pkg);
  const compared = E.compareDelivery(pkg, external);
  assert.equal(compared.passed, 12);
  assert.equal(compared.unverified + compared.failed, 0);
  if (price === 11)
    assert.deepEqual(
      external.cases.map((c) => c.values.net),
      [27, 28]
    );
}
const computed = E.engineDelivery(s, {
  scope: 'selection',
  picks: [{ kind: 'ecCurves', id: d.ecCurves[0].id }],
  segments: 4
});
assert(computed.verification.cases[0].readings.some((r) => r.expected === 1.3 && r.input === 20));
console.log(
  'PASS separate Python Decimal accounting for five prices, 60 matched readings and curve-only delivery'
);

const baseline = E.engineDelivery(s, { segments: 8 });
assert.notEqual(baseline.verification.revision, stats.verification.revision);
assert.notEqual(
  file.verification.revision,
  E.engineDelivery(s, { ...settings, values: 'rules' }).verification.revision
);
assert.equal(
  E.engineDelivery(s, { ...settings, name: '另存批次说明' }).verification.revision,
  file.verification.revision
);
assert.throws(() => E.engineTemplate(rules), /验证样例/);
for (const noRows of [undefined, null, 3, [], { bad: 'bad' }]) {
  assert.throws(() =>
    E.compareDelivery(file, { ...template, cases: [{ id: template.cases[0].id, values: noRows }] })
  );
}
console.log(
  'PASS verification identity includes delivered data, excludes the file caption, and guards missing cases'
);

const linked = structuredClone(s),
  local = linked.economy.ecModels.at(-1);
local.scaleLevelId = 'wreckFloor';
linked.levelDesign.levels.push({
  id: 'wreckFloor',
  name: '沉船二层',
  grid: 4,
  meters: 0.5,
  notes: '内部图纸'
});
const scaled = E.engineDelivery(linked, settings);
assert.equal(scaled.contexts.length, 1);
assert.deepEqual(
  E.deliveryReferences(E.deliveryDesign(linked, settings)).map((r) => [r.kind, r.id]),
  [['levels', 'wreckFloor']]
);
assert.deepEqual(scaled.contexts[0], {
  k: 'ecModels',
  id: local.id,
  name: local.name + ' · 关卡比例',
  levelId: 'wreckFloor',
  grid: 4,
  meters: 0.5
});
assert(!JSON.stringify(scaled).includes('内部图纸'));
linked.levelDesign.levels.at(-1).meters = 0.3;
assert.notEqual(E.engineDelivery(linked, settings).verification.revision, scaled.verification.revision);
linked.levelDesign.levels = [];
const stale = E.engineDelivery(linked, settings);
assert(stale.unverified.some((r) => r.id === local.id && /比例/.test(r.reason)));
const seeded = E.engineTemplate(stats).cases[index];
for (const fields of [{ seed: 23 }, { sample: 1.2 }, { sample: 0 }, { seed: [] }])
  assert.throws(() => E.compareDelivery(stats, { ...reply, cases: [{ ...seeded, ...fields }] }), /种子|样本/);
console.log(
  'PASS external calculation contexts, missing scales, invalid seed representations and stale result isolation'
);

const store = stats.verification.cases.flatMap((c) => c.steps || []).find((r) => r.name === '出售遗物');
assert.equal(store.receipts[0].rounding, 'floor');
assert.equal(store.receipts[0].unit, '金币');
const deferred = structuredClone(s);
deferred.economy.ecRules.at(-1).roundAt = 'round';
const delayed = E.engineDelivery(deferred, settings).verification.cases.at(-1);
assert.equal(delayed.steps[0].receipts[0].later, true);
assert.equal(delayed.readings.find((r) => r.key === 'step.1.amount.1').expected, 28.05);
assert.equal(delayed.readings.find((r) => r.key === 'net').expected, 28);
console.log('PASS per-price rounding and pending receipts use the unrounded input until settlement');

const exactComparison = (target, actual, tolerance) => {
  const pkg = structuredClone(file);
  const expected = pkg.verification.cases[0].readings.find((r) => r.key === 'net');
  Object.assign(expected, { expected: target, tolerance });
  const filled = E.engineTemplate(pkg);
  filled.cases[0].values.net = actual;
  return E.compareDelivery(pkg, filled).rows.find((r) => r.key === 'net');
};
for (const [target, actual, tolerance, status, delta] of [
  [27, 27.01, 0.01, 'passed', 0.01],
  [27, 26.99, 0.01, 'passed', -0.01],
  [27, 27.000000001, 1e-9, 'passed', 1e-9],
  [27, 27.000000002, 1e-9, 'failed', 2e-9],
  [1e15, 1e15 + 0.125, 1e-9, 'failed', 0.1],
  [-1e-12, -2e-12, 1e-12, 'passed', -1e-12],
  [0, 1e-17, 1e-20, 'failed', 1e-17],
  [0, Number.MIN_VALUE, 0, 'failed', Number.MIN_VALUE]
]) {
  const item = exactComparison(target, actual, tolerance);
  assert.equal(item.status, status);
  assert.equal(item.delta, delta);
}
console.log(
  'PASS absolute decimal tolerance holds at boundaries, on large amounts and below display precision'
);

const scopedRule = (name) => ({
  scope: 'selection',
  picks: [{ kind: 'ecRules', id: d.ecRules.find((a) => a.name === name).id }]
});
const standAloneExit = scopedRule('撤离判定');
assert.match(E.engineDelivery(s, standAloneExit).unverified[0].reason, /出售遗物/);
assert.match(E.deliveryReport(s, standAloneExit).models[0].issues[0], /出售遗物/);
const pairedAttr = E.engineDelivery(s, {
  scope: 'selection',
  picks: [{ kind: 'ecBindings', id: d.ecBindings[0].id }]
});
const staticValues = pairedAttr.verification.cases[0].readings;
assert(staticValues.some((r) => r.bindingId === d.ecBindings[0].id));
assert(staticValues.some((r) => r.definitionId === d.ecBindings[0].definitionId));
console.log(
  'PASS partial operations identify missing prerequisites and static checks carry stable source IDs'
);
