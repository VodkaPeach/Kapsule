'use strict';
const { X, P, blank, assert } = require('./support/level-model.cjs'),
  E = window.EC;
const ok = (state, file, opts = {}) => {
  const p = X.preview(state, file, opts);
  assert.deepEqual(p.problems, []);
  return p;
};
const b = blank(),
  demo = E.deliverySample(),
  tiny = E.deliveryMinimal(),
  update = E.deliveryDelta();
for (const file of [demo, tiny]) {
  const p = ok(b, file);
  assert.deepEqual(p.warnings, []);
  const first = X.commitData(b, p),
    cfg = first.economy.ecDeliveries[0];
  assert(!ok(first, file).changed);
  assert.deepEqual(P.normalize(first).economy, first.economy);
  const clone = ok(b, X.exportData(first, 'economy')).result;
  const edit = clone.economy.ecDeliveries[0];
  const scoped = E.deliveryDesign(clone, edit);
  assert.equal(scoped.ecModels.length, 2);
  assert.equal(scoped.ecRules.length, 2);
  assert.equal(scoped.ecStocks.length, 4);
  assert.deepEqual(scoped.ecScope.external, []);
  assert.deepEqual(scoped.ecDeliveries, []);
  assert.equal(scoped.ecDefinitions.length, 3);
  assert.equal(scoped.items.length, 2);
  const result = ok(b, scoped).result;
  const receipts = result.economy.ecModels.map((r) => E.simulate(E.scene(result, r.id)).last.net);
  assert.deepEqual(receipts, [27, 28]);
  assert(!JSON.stringify(scoped).includes(cfg.id));
}
const s = X.commitData(b, ok(b, demo)),
  d = s.economy;
const revised = ok(s, update).result;
assert.equal(revised.economy.ecDeliveries[0].format, 'md');
assert.equal(ok(revised, update).changed, false);
assert.deepEqual(revised.economy.ecDeliveries[0].picks, d.ecDeliveries[0].picks);
const stale = structuredClone(s);
stale.economy.ecModels.pop();
assert.throws(() => E.deliveryDesign(stale, d.ecDeliveries[0]), /已移除|不存在/);
for (const invalid of [
  { picks: [] },
  { picks: [{ kind: 'items', id: 'money', secret: 'xxx' }] },
  { metrics: ['currency'] },
  { format: 'zip' },
  { segments: 0 },
  { scope: 'all', picks: d.ecDeliveries[0].picks }
]) {
  assert.throws(() =>
    X.preview(s, { ...update, ecDeliveries: [{ id: demo.ecDeliveries[0].id, ...invalid }] })
  );
}
console.log(
  'PASS real per-item and per-deal settlements, preset roundtrip, region remapping, delta and invalid preset guards'
);

const fs = require('node:fs');
const sampleFile = (prefix) =>
  JSON.parse(fs.readFileSync('docs/ai/examples/delivery-' + prefix + '.economy.json', 'utf8'));
for (const [name, expected] of [
  ['minimal', tiny],
  ['full', demo],
  ['delta', update]
])
  assert.deepEqual(sampleFile(name), expected);
const created = Object.fromEntries(
  X.allowed.economy.flatMap((k) => (tiny[k] || []).map((r) => [X.token(k, r.id), r.id]))
);
const project = ok(b, tiny, { created, source: tiny.source }).result,
  engine = E.engineDelivery(project, project.economy.ecDeliveries[0]);
const fixture = (k) => JSON.parse(fs.readFileSync('docs/ai/economy-' + k + '.example.json', 'utf8'));
assert.deepEqual(JSON.parse(JSON.stringify(engine)), fixture('engine'));
assert.deepEqual(E.engineTemplate(engine), fixture('template'));
const report = E.compareDelivery(engine, fixture('results'));
assert.deepEqual([report.passed, report.failed, report.unverified], [12, 0, 0]);
console.log(
  'PASS documented workspace and developer files from the same fixture with external per-case results'
);

const foreign = {
  type: 'kapsule-workspace',
  workspace: 'economy',
  version: 1,
  mode: 'delta',
  source: 'foreign-copy',
  ecDeliveries: [
    {
      id: 'buyer',
      name: '外地交付',
      scope: 'selection',
      format: 'engine',
      picks: [{ kind: 'ecModels', id: d.ecModels[0].id }]
    }
  ]
};
assert.throws(() => X.preview(s, foreign), /外部引用|来源未匹配/);
const staleConfig = structuredClone(foreign);
staleConfig.ecDeliveries[0].picks[0].id = 'unavailable';
const stalePlan = ok(s, staleConfig).result;
assert.throws(() => E.deliveryDesign(stalePlan, stalePlan.economy.ecDeliveries.at(-1)), /已移除/);
console.log(
  'PASS foreign preset cannot capture a local object with the same ID or widen its own missing scope'
);
