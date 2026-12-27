'use strict';
const { assert, X, blank, P } = require('./support/level-model.cjs');
const { fixture } = require('./ui-scope.cjs');
const U = window.UID;
const { state, bag, confirm, flow, style } = fixture();
const page = U.context(state, { page: bag.id, input: 'touch' });
const entry = U.libraryEntry(page, { name: '背包布局', scope: 'uiPages', ids: [bag.id] });
assert(!JSON.stringify(entry).includes('只在本地'));
state.uiDesign.templates = [entry];
const one = U.applyTemplate(state, entry, { local: true, name: '甲板背包' });
const second = U.applyTemplate(one.state, entry, { local: true, name: '艉舱背包' });
const d = second.state.uiDesign;
const a = U.find(d.uiPages, one.focus[0]),
  b = U.find(d.uiPages, second.focus[0]);
assert.equal(b.name, '艉舱背包');
assert.notEqual(a.id, b.id);
assert.notEqual(b.id, bag.id);
assert.equal(a.nodes[0].styleId, style.id);
assert.equal(b.nodes[0].styleId, style.id);
assert.equal(d.uiStyles.length, 1);
assert.equal(d.templates.length, 1);
assert.equal(d.uiLayouts.filter((q) => [a.id, b.id].includes(q.pageId)).length, 2);
a.nodes[0].x += 40;
assert.equal(b.nodes[0].x, bag.nodes[0].x);
assert.equal(entry.data.uiPages[0].nodes[0].x, b.nodes[0].x);
assert.deepEqual(second.state.controls, state.controls);
assert.equal(second.state.items.length, state.items.length);
const bundle = U.libraryEntry(page, {
  name: '背包流程',
  scope: 'uiFlows',
  ids: [flow.id],
  uiInclude: 'related'
});
const external = blank(),
  e = U.create(external.uiDesign.uiStyles, '危险', { values: { color: '#ed2000' } });
const options = U.templateOptions(external, bundle);
assert.equal(options.find((r) => r.k === 'uiStyles').choices[0].id, e.id);
const imported = U.applyTemplate(external, bundle, { matches: { [X.token('uiStyles', style.id)]: e.id } });
const ed = imported.state.uiDesign;
assert.equal(ed.uiStyles.length, 1);
assert.equal(ed.uiStyles[0].values.color, '#ed2000');
assert.equal(ed.uiPages.length, 3);
assert.equal(ed.uiPages[0].nodes[0].styleId, e.id);
assert.equal(ed.uiFlows.length, 1);
assert.equal(ed.uiFlows[0].nodes[0].pageId, ed.uiPages[0].id);
assert.equal(ed.uiCases[0].flowId, ed.uiFlows[0].id);
assert.equal(ed.uiRoutes.find((r) => r.name === '请求确认').targetPageId, ed.uiPages[1].id);
assert(!X.exportData(P.normalize(one.state), 'ui').templates);
console.log(
  'PASS independent project instances retain shared definitions, personal flow with custom dependency match remaps pages, cases, control logic and scoped overrides'
);
const s = structuredClone(state),
  c = U.context(s, { game: state.uiDesign.gameScenes[1].id, device: '16:9', input: 'touch' });
const id = c.sheet.id;
const version = U.saveVersion(c, '打捞标准');
const copy = U.applyTemplate(s, version, { local: true, name: '沉浸界面' });
const working = copy.state,
  base = U.context(working, c.settings);
const related = U.find(working.uiDesign.uiPlans, copy.focus[0]);
assert(!related.sourceId);
assert(related.nodes.every((n) => n.hud));
assert.equal(working.controls.plans.length, 1);
assert.equal(working.items.length, s.items.length);
const ctrl = base.scheme.nodes.find((n) => !n.hud);
ctrl.x += 54;
base.owner.nodes.find((n) => n.id === 'map').x += 22;
base.design.uiLayouts.find((r) => r.uiId === id && r.nodeId === 'map').values.w = 72;
const savedControl = structuredClone(ctrl),
  savedOther = structuredClone(related);
const old = U.versionContext(working, version);
assert.equal(U.compose(old).find((r) => r.n.id === 'map').a.w, 100);
assert.equal(old.settings.device, '16:9');
const changes = U.compareVersion(working, version);
assert(changes.some((q) => q.path.at(-1) === 'w'));
assert(changes.some((q) => q.path.at(-1) === 'x' && q.protected));
const restored = U.restoreVersion(working, version);
const target = U.context(restored, c.settings);
assert.deepEqual(
  target.scheme.nodes.find((n) => !n.hud),
  savedControl
);
assert.deepEqual(U.find(target.design.uiPlans, related.id), savedOther);
assert.equal(target.owner.nodes.find((n) => n.id === 'map').x, c.owner.nodes.find((n) => n.id === 'map').x);
assert.equal(U.compose(target).find((r) => r.n.id === 'map').a.w, 100);
assert.deepEqual(target.scheme.bindings, base.scheme.bindings);
assert.equal(restored.uiDesign.versions.length, 2);
assert.equal(
  U.compose(U.versionContext(restored, restored.uiDesign.versions[0])).find((r) => r.n.id === 'map').a.w,
  72
);
assert(!JSON.stringify(version.data).includes('versions'));
assert.equal(working.uiDesign.versions.length, 1);
assert.equal(P.normalize(restored).uiDesign.versions.length, 2);
assert(!JSON.stringify(X.exportData(restored, 'ui')).includes('打捞标准'));
const invalid = structuredClone(restored);
invalid.uiDesign.versions[0].data.workspace = 'mapping';
assert.throws(() => P.normalize(invalid), /快照|模板/);
console.log(
  'PASS single plan capture, detached copy, historical frame, property differences, restore with backup while preserving shared input, current media identities and other plans'
);

const saved = structuredClone(state);
const preview = U.create(saved.uiDesign.uiPreviews, '水下照明', {
  event: '黑暗',
  stack: [{ pageId: bag.id }]
});
const v = U.saveVersion(
  U.context(saved, { page: bag.id, previewId: preview.id, flowId: flow.id, device: '4:3' }),
  '预览方案'
);
const past = U.versionContext(saved, v);
assert.equal(U.preview(past).event, '黑暗');
assert.equal(past.settings.page, bag.id);
assert.equal(past.design.uiPages.length, 3);
assert.equal(past.design.uiFlows[0].id, flow.id);
assert.equal(past.settings.device, '4:3');
const tainted = structuredClone(v);
tainted.view.walk = { stack: [] };
tainted.view.extra = 'ignored';
assert(!U.versionContext(saved, tainted).settings.walk);
assert(!U.versionContext(saved, tainted).settings.extra);
const doc = U.minimal();
doc.media = U.fullExample().media;
doc.uiAssets = [{ id: 'bg', name: '图', kind: '图片', mediaId: 'bg' }];
doc.uiPlans[0].nodes[0].assetId = 'bg';
const imageState = X.preview(blank(), doc).result;
const frame = U.saveVersion(U.context(imageState, { sheet: imageState.uiDesign.uiPlans[0].id }), '独立图片');
assert.equal(U.fileFor(U.versionContext(imageState, frame).state, frame.data.uiAssets[0]), doc.media[0].data);
console.log('PASS historical page, standalone preview and image, ignore untrusted editor fields');
