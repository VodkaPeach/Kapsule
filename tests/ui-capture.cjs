'use strict';
const { assert, X, blank, P } = require('./support/level-model.cjs');
const { sample } = require('./ui-delivery.cjs');
const { c, bag, source } = sample(),
  U = window.UID;
const before = structuredClone(c.state);
const clean = U.deliveryDraft(c);
assert(!clean.temporary);
const walk = U.startWalk(c, { startPageId: '' });
U.walkStep(c, walk, { type: 'nav', nav: 'confirm' });
assert.equal(U.walkFrame(c, walk).focus, 'cancel');
U.walkStep(c, walk, { type: 'nav', nav: 'left' });
const active = U.walkFrame(c, walk).focus;
assert.notEqual(active, 'cancel');
U.walkStep(c, walk, {
  type: 'preview',
  changes: { overrides: [{ displayId: source.id, values: { current: 2 } }] }
});
const live = U.walkContext(c, walk);
const draft = U.deliveryDraft(live);
assert(draft.temporary);
const bundle = U.delivery(draft.c, draft.opt);
assert.equal(bundle.frames[0].expected.stack.at(-1).focus, active);
assert.equal(bundle.frames[0].values.find((v) => v.id === source.id).raw.current, 2);
assert.deepEqual(c.state, before);
const next = X.preview(blank(), bundle.workspace).result;
const again = U.delivery(U.context(next), next.uiDesign.uiDeliveries[0]);
assert.equal(again.frames[0].expected.stack.at(-1).focus, active);
assert.equal(again.frames[0].values.find((v) => v.name === source.name).raw.current, 2);
U.saveDelivery(c, draft.opt, draft.temporary);
assert.equal(c.design.uiPreviews.length, before.uiDesign.uiPreviews.length + 1);
assert.equal(c.design.uiDeliveries.length, 1);
U.saveDelivery(c, draft.opt, draft.temporary);
assert.equal(c.design.uiPreviews.length, before.uiDesign.uiPreviews.length + 1);
assert.equal(c.design.uiDeliveries.length, 1);
assert(P.normalize(c.state));
console.log(
  'PASS export temporary values and popup focus without mutating the project, roundtrip to fresh IDs, persist derived preview only on explicit save'
);
