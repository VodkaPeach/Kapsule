'use strict';
const { X, P, assert, blank } = require('./support/level-model.cjs');
const U = window.UID;
function fixture() {
  const project = X.preview(blank(), U.fullExample()).result;
  const state = X.preview(project, require('../docs/ai/examples/flow.ui.json')).result;
  const c = U.context(state),
    d = c.design;
  const bag = d.uiPages[0],
    confirm = d.uiPages[1],
    flow = d.uiFlows[0];
  const style = U.create(d.uiStyles, '危险', { values: { color: '#eb5555' } });
  for (const page of [bag, confirm]) page.nodes[0].styleId = style.id;
  const ctx = U.context(state, { page: bag.id, game: d.gameScenes[0].id });
  U.edit(ctx, bag.nodes[0], { w: 132 }, 'scene');
  const other = U.createPage(ctx, '只在本地', 'panel');
  return { state: P.normalize(state), bag, confirm, flow, other, style };
}
const take = (s, scope, ...keys) => X.exportData(s, 'ui', { scope, ids: keys.map((v) => v.id) });
const rows = (s, k) => s.uiDesign[k];
const assertFresh = (data) => {
  const a = X.preview(blank(), data);
  assert.deepEqual(a.problems, []);
  const b = X.preview(a.result, data);
  assert.deepEqual(b.problems, []);
  assert(!b.changed);
  return a.result;
};
function run() {
  const { state, bag, confirm, flow, other, style } = fixture();
  const one = take(state, 'uiPages', bag);
  assert.equal(one.scope, 'uiPages');
  assert.deepEqual(one.uiScope.ids, [bag.id]);
  assert.deepEqual(
    one.uiPages.map((r) => r.id),
    [bag.id]
  );
  assert.equal(one.uiLayouts.length, 1);
  assert.equal(one.uiStyles[0].id, style.id);
  assert.equal(one.uiFlows.length, 0);
  assert.equal(one.uiCases.length, 0);
  assert(!JSON.stringify(one).includes(other.id));
  const direct = assertFresh(one);
  const p = direct.uiDesign.uiPages[0];
  assert.equal(p.nodes[0].styleId, direct.uiDesign.uiStyles[0].id);
  assert.equal(direct.uiDesign.uiLayouts[0].pageId, p.id);
  const packageFlow = take(state, 'uiFlows', flow);
  assert.equal(packageFlow.uiRoutes.length, rows(state, 'uiRoutes').length);
  assert.equal(packageFlow.uiPages.length, 3);
  assert.equal(packageFlow.uiCases.length, 0);
  assert.equal(assertFresh(packageFlow).uiDesign.uiPages.length, 3);
  const packageCase = take(state, 'uiCases', rows(state, 'uiCases')[0]);
  assert.equal(packageCase.uiFlows[0].id, flow.id);
  assert.equal(packageCase.uiRoutes.length, packageFlow.uiRoutes.length);
  assert.equal(assertFresh(packageCase).uiDesign.uiCases.length, 1);
  const sheet = take(state, 'uiPlans', state.uiDesign.uiPlans[0]);
  assert.equal(sheet.uiPlans.length, 1);
  assert.equal(sheet.plans.length, 1);
  assert.equal(sheet.uiPages.length, 0);
  assert.equal(sheet.uiLayouts.length, 4);
  assert.equal(assertFresh(sheet).uiDesign.uiPlans.length, 1);
  const single = { scope: 'uiPages', ids: [bag.id], uiInclude: 'only' };
  const partial = X.exportData(state, 'ui', single);
  assert(!partial.plans.length && !partial.uiStyles.length && !partial.media.length);
  assert(!X.preview(state, partial).changed);
  assert.throws(() => X.preview(blank(), partial), /依赖|找不到|原工程/);
  assert.throws(() => X.parse({ ...one, uiScope: { ids: ['ghost'] } }), /范围/);
  const lean = X.exportData(state, 'ui', { scope: 'uiPlans', ids: sheet.uiScope.ids, light: true });
  assert(lean.media.length);
  assert(!('data' in lean.media[0]));
  assertFresh(lean);
  console.log(
    'PASS isolated page, sheet, flow and test scope, linked dependencies, only references, repeated import and lean files'
  );
  const changed = structuredClone(state);
  changed.snapshots = [{ id: 'base', name: '基准', data: state, time: 1 }];
  const next = changed.uiDesign;
  const own = next.uiLayouts.find((r) => r.pageId === bag.id);
  next.uiLayouts = next.uiLayouts.filter((r) => r !== own && r.kind !== 'hud');
  next.uiPages[0].nodes[0].w = 192;
  next.uiPages.find((r) => r.id === confirm.id).name = '留在本地';
  next.uiPages.pop();
  const opt = { snapshot: 'base', scope: 'uiPages', ids: [bag.id] };
  const delta = X.delta(changed, 'ui', opt);
  assert.deepEqual(delta.delete, { uiLayouts: [own.id] });
  assert.deepEqual(delta.uiScope.ids, [bag.id]);
  assert.equal(delta.uiPages.length, 1);
  assert(!JSON.stringify(delta).includes('留在本地'));
  const invalid = structuredClone(delta);
  invalid.delete.uiPages = [other.id];
  assert.throws(() => X.preview(state, invalid), /范围/);
  const imported = X.preview(state, delta);
  assert.deepEqual(imported.problems, []);
  assert.equal(imported.result.uiDesign.uiPages[0].nodes[0].w, 192);
  assert(imported.result.uiDesign.uiPages.some((r) => r.id === other.id));
  assert.equal(imported.result.uiDesign.uiLayouts.length, state.uiDesign.uiLayouts.length - 1);
  assert(!X.preview(imported.result, delta).changed);
  const fresh = assertFresh(packageFlow);
  const child = fresh.uiDesign.uiRoutes.pop();
  const back = X.delta(fresh, 'ui', {
    scope: 'uiFlows',
    ids: [fresh.uiDesign.uiFlows[0].id],
    origin: state.exchange.source
  });
  const deleted = packageFlow.uiRoutes.find((r) => r.name === child.name);
  assert.deepEqual(back.delete.uiRoutes, [deleted.id]);
  assert.deepEqual(back.uiScope.ids, [flow.id]);
  const appended = structuredClone(state);
  const added = U.createPage(U.context(appended), '新增面板', 'panel');
  appended.snapshots = [{ id: 'base', data: state }];
  const addition = X.delta(appended, 'ui', { ...opt, ids: [added.id] });
  assert.equal(addition.uiPages.length, 1);
  assert.equal(addition.uiPages[0].id, added.id);
  console.log(
    'PASS scoped deltas from snapshot and linked origin skip unrelated deletions and include new pages without earlier owners'
  );
}
if (require.main === module) run();
module.exports = { fixture, take };

if (require.main === module) {
  const doc = U.minimal();
  doc.media = U.fullExample().media;
  doc.uiAssets = [{ id: 'bg', name: '图', kind: '图片', mediaId: 'bg' }];
  doc.uiPlans[0].nodes[0].assetId = 'bg';
  const state = X.preview(blank(), doc).result;
  assert.equal(U.fileFor(state, state.uiDesign.uiAssets[0]), doc.media[0].data);
  assert.equal(state.controls.plans.length, 1);
  const pack = take(state, 'uiPlans', state.uiDesign.uiPlans[0]);
  assertFresh(pack);
  pack.uiPages.push({ id: 'other', name: '多余页面', kind: 'panel', nodes: [] });
  assert.throws(() => X.preview(blank(), pack), /范围/);
  console.log('PASS standalone interface image in an empty project, no unrelated scope additions');
}

if (require.main === module) {
  const { state, bag, other } = fixture();
  const header = {
    ...X.defaults,
    workspace: 'ui',
    mode: 'delta',
    scope: 'uiPages',
    source: state.exchange.source,
    uiScope: { ids: [bag.id], include: 'linked' }
  };
  const extra = { ...header, uiPages: [{ id: 'new', name: '范围外', kind: 'panel', nodes: [] }] };
  assert.throws(() => X.preview(state, extra), /范围/);
  assert.throws(() => X.preview(state, { ...header, uiPages: [{ id: other.id, name: '不应更新' }] }), /范围/);
  const modify = { ...header, uiPages: [{ id: bag.id, name: '水下存储' }] };
  assert.equal(X.preview(state, modify).result.uiDesign.uiPages[0].name, '水下存储');
  console.log('PASS no unreferenced additions or unrelated changes in a scoped delta');
}

if (require.main === module) {
  const page = X.preview(blank(), require('../docs/ai/examples/page.ui.json'), { uiReview: true });
  const delta = X.preview(page.result, require('../docs/ai/examples/page-delta.ui.json'), { uiReview: true });
  assert.deepEqual(delta.problems, []);
  assert.equal(delta.result.uiDesign.uiPages[0].priority, 20);
  assert.equal(delta.result.uiDesign.uiPages[0].under, 'hide');
  assert.equal(delta.result.uiDesign.uiPages.length, 1);
  console.log('PASS minimal scoped full file and delta with stable external page ID');
}
