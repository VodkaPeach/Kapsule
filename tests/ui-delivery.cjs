'use strict';
const { assert, P, X, blank } = require('./support/level-model.cjs');
const { fixture } = require('./ui-scope.cjs');
const U = window.UID;
function sample() {
  const { state, bag, flow, other } = fixture(),
    d = state.uiDesign;
  const c = U.context(state, {
    game: d.gameScenes[1].id,
    device: '16:9',
    page: bag.id,
    flowId: flow.id,
    input: 'touch'
  });
  const png = Object.values(state.controls.media)[0],
    privatePng = 'data:image/png;base64,AAAA';
  const image = U.storeAsset(c, {
    kind: '图片',
    name: '发布版',
    distribute: true,
    data: png,
    license: '自有'
  });
  const hidden = U.storeAsset(c, {
    kind: '图标',
    name: '未授权',
    distribute: false,
    data: privatePng,
    notes: '作者私人信息'
  });
  const voice = U.storeAsset(c, {
    kind: '语音',
    name: '水下警报',
    data: 'data:audio/wav;base64,UklGRgAAAABXQVZF'
  });
  const page = U.find(d.uiPages, bag.id);
  page.nodes[0].assetId = image.id;
  c.owner.nodes[0].assetId = hidden.id;
  const link = U.create(d.uiCopyLinks, '紧急提示', { sample: '请返回母船', fit: { order: ['strict'] } });
  c.owner.nodes[1].copyId = link.id;
  U.create(d.uiFeedback, '上浮警告', {
    trigger: 'event',
    event: '上浮',
    tracks: [
      {
        id: 'sos',
        name: '呼救',
        channel: 'sound',
        assetId: voice.id,
        delay: 0,
        duration: 1,
        strength: 1,
        clock: 'ui'
      }
    ]
  });
  U.create(d.uiDisplays, '其他任务数据', { sources: { current: { kind: 'literal', value: '私人读数' } } });
  const source = U.create(d.uiDisplays, '随身瓶', {
    sources: { current: { kind: 'stock', stockId: 'spent-tank' }, max: { kind: 'literal', value: 120 } },
    format: { kind: 'fraction' }
  });
  c.owner.nodes[0].displayId = source.id;
  const preview = U.create(d.uiPreviews, '背包打开时缺氧', {
    stack: [{ pageId: bag.id }],
    overrides: [{ displayId: source.id, values: { current: 6 } }]
  });
  c.settings.previewId = preview.id;
  c.settings.page = '';
  state.meta.title = '下潜 / 排查';
  state.meta.notes = '其他工程信息';
  const opt = U.newDelivery(c, { name: '缺氧告警', width: 1600, format: 'engine', mode: 'formal' });
  return { c, state, d, bag, other, flow, preview, png, privatePng, hidden, image, voice, source, opt };
}
module.exports = { sample };
if (require.main === module) {
  const { c, state, d, bag, other, flow, preview, png, privatePng, hidden, image, voice, source, opt } =
    sample();
  const before = structuredClone(state);
  const bundle = U.delivery(c, opt);
  assert.equal(bundle.frames.length, 1);
  const scene = bundle.frames[0];
  assert.equal(scene.situation.previewId, preview.id);
  assert.equal(scene.situation.flowId, flow.id);
  assert.equal(scene.screen.w, 800);
  assert.equal(scene.layers.find((r) => r.displayId === source.id).display.raw.current, 6);
  assert(scene.stack.some((f) => f.pageId === bag.id));
  assert(scene.stack.some((f) => f.focus));
  assert(bundle.problems.some((q) => q.type === '文案' && q.result === '未验证'));
  assert(bundle.problems.some((q) => q.type === '分发' && q.assetId === hidden.id));
  assert(bundle.problems.some((q) => q.type === '试听' && q.result === '未验证'));
  assert(bundle.integrations.some((r) => r.kind === 'stock' && r.id === 'spent-tank'));
  assert(bundle.integrations.some((r) => r.kind === 'event' && r.id === '上浮'));
  const json = U.engineData(bundle);
  assert.equal(json.type, 'kapsule-ui-runtime');
  assert.equal(json.version, 1);
  assert.equal(json.mode, 'formal');
  assert.equal(json.layout, 'rules');
  assert(json.design.uiLayouts.length);
  assert(json.design.uiFlows.some((v) => v.id === flow.id));
  assert(json.design.uiPages.some((p) => p.id === bag.id));
  assert(!json.design.uiPages.some((p) => p.id === other.id));
  assert(json.design.uiFeedback[0].tracks[0].assetId === voice.id);
  assert(json.frames[0].screen.left >= 0);
  assert(json.frames[0].expected.stack.some((r) => r.focus));
  assert.equal(json.frames[0].values.find((r) => r.id === source.id).raw.current, 6);
  const text = JSON.stringify(json);
  for (const excluded of [
    privatePng,
    'data:audio',
    '作者私人信息',
    '其他工程信息',
    '私人读数',
    '只在本地',
    'templates',
    'workbench',
    'snapshots',
    'exchange'
  ])
    assert(!text.includes(excluded), excluded);
  assert(text.includes(png));
  assert(text.includes('未授权'));
  assert.deepEqual(before, state);
  assert.equal(bundle.workspace.scope, 'uiDeliveries');
  assert.equal(bundle.workspace.uiPages.length, 3);
  const project = X.preview(blank(), bundle.workspace).result;
  const settings = project.uiDesign.uiDeliveries[0],
    again = U.delivery(U.context(project), settings);
  assert.equal(again.frames[0].title, scene.title);
  assert(!X.preview(project, bundle.workspace).changed);
  assert(!JSON.stringify(bundle.workspace).includes(privatePng));
  const flat = U.engineData(U.delivery(c, { ...opt, layout: 'resolved', embed: false }));
  assert.equal(flat.layout, 'resolved');
  assert(!flat.design.uiLayouts);
  assert(!flat.design.uiPages.some((p) => p.nodes?.length));
  assert(!JSON.stringify(flat).includes('base64,'));
  assert.equal(flat.frames[0].layers.find((r) => r.id === 'map').w, 100);
  assert(flat.frames[0].layers.some((r) => r.hitW > 0 && r.hitH > 0));
  assert(flat.frames[0].layers.some((r) => r.interaction?.focus && r.ownerId === bag.id));
  assert(flat.frames[0].safeArea.w > 0);
  console.log(
    'PASS scoped UI delivery, explicit distribution rights, missing approvals, runtime integration notes, reference remapping, editable file and resolved placements'
  );
  const set = U.create(d.uiChecks, '两套方案', {
    situations: U.situations(c, { game: d.gameScenes.map((o) => o.id), device: ['4:3', '16:9'] })
  });
  const many = U.newDelivery(c, { name: '多端', situations: set.situations, format: 'pdf', all: true });
  assert.equal(U.delivery(c, many).frames.length, set.situations.length);
  assert(U.delivery(c, many).workspace.uiPages.some((v) => v.id === other.id));
  const stale = structuredClone(opt);
  stale.situations[0].previewId = 'ghost';
  const missing = U.delivery(c, stale);
  assert.equal(missing.frames.length, 0);
  assert(missing.problems.some((q) => q.result === '未验证' && q.message.includes('预览条件')));
  const valid = structuredClone(state);
  valid.uiDesign.uiDeliveries.push(opt);
  assert.equal(P.normalize(valid).uiDesign.uiDeliveries[0].name, opt.name);
  const upgrade = structuredClone(valid);
  delete upgrade.uiDesign.uiDeliveries;
  assert.deepEqual(P.normalize(upgrade).uiDesign.uiDeliveries, []);
  for (const change of [
    { format: 'exe' },
    { width: -1 },
    { mode: 'accepted' },
    { legacyImages: true },
    { situations: [] },
    { layout: 'raw' }
  ]) {
    const bad = structuredClone(valid);
    Object.assign(bad.uiDesign.uiDeliveries[0], change);
    assert.throws(() => P.normalize(bad), /交付/);
  }
  valid.snapshots = [{ id: 'before-delivery', data: state }];
  const delta = X.delta(valid, 'ui', { scope: 'uiDeliveries', ids: [opt.id], snapshot: 'before-delivery' });
  assert.equal(delta.uiDeliveries.length, 1);
  console.log(
    'PASS multi-frame checks, recoverable missing context, preset validation, optional migration, scoped preset delta'
  );
}
