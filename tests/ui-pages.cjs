'use strict';
const { assert, X, P, blank } = require('./support/level-model.cjs');
const U = window.UID;
function fixture() {
  const data = structuredClone(require('../docs/ai/examples/full.ui.json'));
  data.uiPages = [
    {
      id: 'pack',
      name: '行囊',
      kind: 'panel',
      under: 'dim',
      time: 'slow',
      speed: 0.25,
      input: 'allow',
      allow: [{ capsuleId: 'oxygen' }],
      nodes: [
        {
          id: 'slot',
          type: '数字',
          label: '行囊计数',
          w: 64,
          h: 42,
          x: 100,
          y: 120,
          sample: '4',
          capsuleId: 'oxygen',
          interaction: { focus: true }
        }
      ]
    }
  ];
  data.uiFlows = [{ id: 'use-pack', name: '打开行囊', nodes: [{ pageId: 'pack', x: 170, y: 30 }] }];
  data.uiRoutes = [
    {
      id: 'open-pack',
      flowId: 'use-pack',
      name: '打开',
      trigger: 'event',
      event: '打开行囊',
      effect: 'open',
      targetPageId: 'pack'
    }
  ];
  const ctx = X.preview(blank(), data);
  assert.deepEqual(ctx.problems, []);
  return ctx.result;
}
function run() {
  const state = fixture(),
    d = state.uiDesign,
    p = d.uiPages[0];
  const original = structuredClone(state.controls);
  assert.equal(U.compose(U.context(state)).filter((r) => r.n.pageId).length, 0);
  const c = U.context(state, { page: p.id, game: d.gameScenes[0].id });
  const r = U.compose(c).find((r) => r.n.pageId === p.id);
  assert.equal(r.n.label, '行囊计数');
  assert.equal(r.n.capsuleId, state.items.find((v) => v.title === '随身氧气').id);
  U.edit(c, r.n, { w: 54 }, 'scene');
  assert.equal(U.project(c, r.n).w, 54);
  assert.equal(U.project(U.context(state, { page: p.id }), r.n).w, 64);
  assert.equal(d.uiLayouts.at(-1).kind, 'page');
  const same = { ...r.n, id: 'card', label: '物品卡' };
  delete same.pageId;
  U.add(c, same);
  assert.equal(p.nodes.length, 2);
  assert.equal(same.pageId, p.id);
  assert.deepEqual(state.controls, original);
  const doc = X.exportData(P.normalize(state), 'ui');
  const another = X.preview(blank(), doc);
  assert.deepEqual(another.problems, []);
  const pages = another.result.uiDesign.uiPages;
  assert.equal(pages[0].nodes[1].pageId, pages[0].id);
  assert.equal(another.result.uiDesign.uiRoutes[0].targetPageId, pages[0].id);
  const copy = U.context(another.result, {
    page: pages[0].id,
    game: another.result.uiDesign.gameScenes[0].id
  });
  assert.equal(U.project(copy, pages[0].nodes[0]).w, 54);
  const bad = structuredClone(another.result);
  bad.uiDesign.uiRoutes[0].targetPageId = 'bad';
  assert.throws(() => P.normalize(bad), /页面/);
  console.log(
    'PASS reusable UI pages stay outside control nodes, scoped scene width, independent mapping and stable flow references on exchange'
  );
}
if (require.main === module) run();
module.exports = { fixture };
