'use strict';
const { assert, X, blank } = require('./support/level-model.cjs');
const { fixture, take } = require('./ui-scope.cjs');
const U = window.UID;
const { state, bag, confirm, flow, style } = fixture();
const change = X.exportData(state, 'ui');
const item = change.uiPages[0].nodes[0];
item.x += 33;
item.interaction.focus = false;
change.uiFlows[0].nodes[1].x += 93;
const trial = (opt = {}, data = change) => X.preview(state, data, { uiReview: true, ...opt });
const r = trial();
const changes = r.uiReview.rows;
assert.deepEqual(changes.map((a) => a.category).sort(), ['editor', 'logic', 'visual']);
assert.equal(r.result.uiDesign.uiFlows[0].nodes[1].x, flow.nodes[1].x);
assert.equal(r.result.uiDesign.uiPages[0].nodes[0].x, item.x);
assert(!r.result.uiDesign.uiPages[0].nodes[0].interaction.focus);
assert.deepEqual(r.problems, []);
const flip = trial({ uiChoices: Object.fromEntries(changes.map((v) => [v.key, !v.take])) });
assert.equal(flip.result.uiDesign.uiFlows[0].nodes[1].x, flow.nodes[1].x + 93);
assert.deepEqual(flip.result.uiDesign.uiPages[0], state.uiDesign.uiPages[0]);
const skip = trial({ uiChoices: Object.fromEntries(changes.map((v) => [v.key, false])) });
assert(!skip.changed);
assert.equal(X.commitData(state, skip), state);
const selected = take(state, 'uiPages', bag);
selected.uiStyles[0].values.color = '#eeff00';
selected.uiPages[0].nodes[0].y += 5;
const reuse = trial({}, selected);
assert(reuse.conflicts.some((v) => v.label.includes('丢弃确认')));
assert.deepEqual(reuse.result.uiDesign.uiStyles, state.uiDesign.uiStyles);
const config = { uiChoices: { [reuse.uiReview.rows.find((v) => v.k === 'uiStyles').key]: false } };
const done = trial(config, selected);
assert.deepEqual(done.problems, []);
assert.equal(done.result.uiDesign.uiPages[0].nodes[0].y, bag.nodes[0].y + 5);
assert.equal(done.result.uiDesign.uiStyles[0].values.color, style.values.color);
assert.deepEqual(done.result.uiDesign.uiPages[1], confirm);
const shared = trial({ decisions: { [reuse.conflicts[0].t]: 'remote' } }, selected);
assert.equal(shared.result.uiDesign.uiStyles[0].values.color, '#eeff00');
const split = trial({ matches: { [X.token('uiStyles', style.id)]: '@new' } }, selected);
assert.deepEqual(split.problems, []);
assert.equal(split.result.uiDesign.uiStyles.length, 2);
assert.notEqual(split.result.uiDesign.uiPages[0].nodes[0].styleId, style.id);
assert.equal(split.result.uiDesign.uiPages[1].nodes[0].styleId, style.id);
console.log(
  'PASS choose visual, logic and graph edits independently, keep shared values, explicit global update, private fork, skip all without a snapshot'
);
const remote = X.exportData(state, 'ui');
remote.uiPages[0].nodes[0].x = 70;
const local = structuredClone(state);
local.uiDesign.uiPages[0].nodes[0].y = 180;
const parallel = X.preview(local, remote, { uiReview: true });
assert.deepEqual(parallel.problems, []);
assert.equal(parallel.result.uiDesign.uiPages[0].nodes[0].y, 180);
assert.equal(parallel.result.uiDesign.uiPages[0].nodes[0].x, 70);
local.uiDesign.uiPages[0].nodes[0].x = 110;
const both = X.preview(local, remote, { uiReview: true });
assert(both.conflicts.length === 1);
assert(both.problems.length === 1);
const prev = both.conflicts[0];
assert.equal(
  X.preview(local, remote, { uiReview: true, decisions: { [prev.t]: 'remote' } }).result.uiDesign.uiPages[0]
    .nodes[0].x,
  70
);
const standalone = take(state, 'uiPages', bag);
const imported = X.preview(blank(), standalone).result;
standalone.uiPages[0].nodes[0].x++;
const external = X.preview(imported, standalone, { uiReview: true });
assert.deepEqual(external.problems, []);
assert.equal(external.uiReview.rows.length, 1);
assert.equal(external.result.uiDesign.uiPages[0].nodes[0].x, bag.nodes[0].x + 1);
console.log(
  'PASS three-way local and remote fields within one page node, conflict decisions and cross-project ID mapping'
);
const plan = X.exportData(state, 'ui');
plan.uiLayouts[0].values.w = 88;
const here = structuredClone(state);
here.uiDesign.uiLayouts[0].values.h = 77;
const mixed = X.preview(here, plan, { uiReview: true });
assert.deepEqual(mixed.problems, []);
assert.equal(mixed.result.uiDesign.uiLayouts[0].values.h, 77);
assert.equal(mixed.result.uiDesign.uiLayouts[0].values.w, 88);
console.log('PASS different properties of one layout override commute');

const extData = take(state, 'uiPages', bag);
const importedPage = X.preview(blank(), extData, { uiReview: true });
const addedStyle = importedPage.uiReview.rows.find((v) => v.k === 'uiStyles');
function withoutStyle() {
  const r = X.preview(blank(), extData, { uiReview: true, uiChoices: { [addedStyle.key]: false } });
  if (r.problems.length) throw new Error(r.problems.join(' '));
}
assert.throws(withoutStyle, /界面样式|引用|依赖/);
console.log('PASS cannot commit selected additions without their dependencies');
