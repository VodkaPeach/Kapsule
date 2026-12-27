'use strict';
const { assert, blank, P, X } = require('./support/level-model.cjs');
const { UID: U, EC: E } = window;
function fixture() {
  const d = E.ship(),
    s = blank();
  s.items = d.items;
  for (const k of E.collections) s.economy[k] = d[k];
  const state = P.normalize(s);
  const view = structuredClone(require('../docs/ai/examples/minimal.ui.json'));
  return X.preview(state, view).result;
}
const ref = { kind: 'stock', capsuleId: 'oxygen', modelId: 'wreck' },
  s = fixture(),
  c = U.context(s);
const meter = U.create(c.design.uiDisplays, '潜水仪表', {
  sources: {
    current: { ...ref, stockId: 'tank' },
    max: { ...ref, kind: 'capacity', stockId: 'tank' },
    threshold: { kind: 'definition', definitionId: 'need', modelId: 'wreck' },
    time: { kind: 'attribute', key: '最大容量', capsuleId: 'bottle' }
  },
  format: { kind: 'percent', precision: 2 }
});
const node = U.nodes(c)[0];
node.displayId = meter.id;
const before = structuredClone(s);
assert.match(U.readSource(c, ref).error, /多个库存/);
assert.equal(U.readSource(c, meter.sources.current).value, 80);
assert.equal(U.readSource(c, { ...ref, stockId: 'base' }).value, 500);
const preview = { modelId: 'wreck', step: 3, eventId: 'dive', equipment: { capsuleId: 'bottle' } };
const run = U.context(s, { preview });
const d = U.displayResult(run, meter, node);
assert.equal(d.text, '70.83%');
assert.deepEqual([d.current, d.max, d.ratio], [85, 120, 85 / 120]);
assert.equal(U.readSource(run, { ...ref, stockId: 'base' }).value, 460);
assert.equal(U.readSource(run, { ...ref, subject: 'equipment' }).value, 85);
assert.equal(U.readSource(run, { kind: 'attribute', subject: 'equipment', key: '最大容量' }).value, 120);
assert.equal(U.readSource(run, { kind: 'definition', modelId: 'wreck', definitionId: 'estimate' }).value, 0);
assert.equal(
  U.readSource(U.context(s, { preview: { ...preview, step: 4, eventId: 'find' } }), {
    kind: 'definition',
    modelId: 'wreck',
    definitionId: 'estimate'
  }).value,
  300
);
assert.match(U.readSource(run, { ...ref, stockId: 'missing' }).error, /库存/);
assert.match(
  U.readSource(U.context(s, { preview: { ...preview, eventId: 'gone' } }), meter.sources.current).error,
  /步骤/
);
const sample = U.context(s, {
  preview: { ...preview, overrides: [{ displayId: meter.id, values: { percent: 5 } }] }
});
assert.equal(U.displayResult(sample, meter, node).current, 6);
assert.equal(U.displayResult(run, meter, node).current, 85);
assert.deepEqual(s, before);
const condition = U.create(c.design.uiPreviews, '缺氧', sample.settings.preview);
assert.equal(U.compose(U.context(s, { previewId: condition.id }))[0].a.sample, '5.00%');
assert.equal(U.compose(c)[0].a.sample, '66.67%');
assert.equal(P.normalize(s).uiDesign.uiPreviews[0].id, condition.id);
console.log(
  'PASS selected and ambiguous stocks, capacity, definition, dynamic equipment, unchanged EC run, 5% isolated override and replay'
);
module.exports = { fixture };
