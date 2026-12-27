'use strict';
const { assert, blank, P } = require('./support/level-model.cjs');
const { sample } = require('./ui-delivery.cjs');
const U = window.UID;
const history = (data) => ({ id: 'before', name: '开始潜水前', data });
assert.equal(P.version, 12);
for (const v of [9, 10, 11]) {
  const old = blank();
  old.version = v;
  for (const kind of Object.keys(U.records)) delete old.uiDesign[kind];
  if (v === 11) old.workbench = { version: 1, bookmarks: [] };
  const copy = structuredClone(old);
  const snapshot = { ...blank(), snapshots: [history(old)] };
  assert(P.needsUpgrade(old));
  assert(P.needsUpgrade(snapshot));
  for (const data of [P.normalize(old), P.normalize(snapshot).snapshots[0].data]) {
    assert.equal(data.version, 12);
    assert.deepEqual(data.uiDesign, U.empty());
    assert.deepEqual(data.workbench, old.workbench);
    assert(!P.needsUpgrade(data));
  }
  assert.deepEqual(old, copy);
}
const { state, opt } = sample();
state.uiDesign.uiDeliveries.push(opt);
const data = P.normalize({ ...state, snapshots: [history(structuredClone(state))] });
assert.deepEqual(P.normalize(JSON.parse(JSON.stringify(data))), data);
assert(!P.needsUpgrade(data));
const shell = blank();
delete shell.uiDesign;
delete shell.writing;
function refuse(raw, pattern) {
  const copy = structuredClone(raw);
  for (const r of [raw, { ...shell, snapshots: [history(raw)] }])
    assert.throws(() => P.normalize(r), pattern);
  assert.deepEqual(raw, copy);
}
refuse({ ...state, version: 13 }, /版本/);
refuse({ ...state, uiDesign: { ...state.uiDesign, uiUnknown: [{ id: 'next' }] } }, /界面设计/);
const writing = window.GW;
try {
  delete window.GW;
  for (const version of [10, 11, 12]) refuse({ ...state, version, writing: { entries: [] } }, /文案策划/);
  if (writing) window.GW = writing;
  for (const module of [undefined, { validate() {}, empty: U.empty }]) {
    window.UID = module;
    refuse(state, /界面设计/);
  }
} finally {
  window.UID = U;
  if (writing) window.GW = writing;
}
console.log(
  'PASS v12 UI and snapshot round trips, detached upgrades from v9–11, unavailable writing, UI and unrecognized collections refuse to open'
);
