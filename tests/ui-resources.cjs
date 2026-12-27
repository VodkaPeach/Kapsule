'use strict';
const { assert, blank, P, X } = require('./support/level-model.cjs');
const U = window.UID,
  full = structuredClone(require('../docs/ai/examples/full.ui.json')),
  img = full.media[0].data;
const project = X.preview(blank(), full).result;
const c = U.context(project),
  nodes = U.nodes(c);
const a = U.storeAsset(c, { kind: '图标', name: '氧气瓶', data: img, author: '甲', license: '项目内' });
const b = U.storeAsset(c, { kind: '图标', name: '指示牌', data: img });
assert.notEqual(a.id, b.id);
assert.notEqual(a.mediaId, b.mediaId);
const [meter, map, bar] = nodes;
U.edit(c, meter, { assetId: a.id });
U.edit(c, map, { assetId: a.id });
U.edit(c, bar, { assetId: b.id });
assert.equal(U.assetUses(project, a.id).length, 2);
const old = a.mediaId,
  next = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAABBAA==';
U.storeAsset(c, { ...a, data: next }, a);
assert.notEqual(a.mediaId, old);
assert.equal(U.project(c, map).icon, a.mediaId);
assert.equal(U.project(c, bar).icon, b.mediaId);
assert.equal(U.fileFor(project, b), img);
const voice = U.storeAsset(c, { kind: '语音', name: '缺氧', data: 'data:audio/wav;base64,UklGRgAAAABXQVZF' });
const other = U.storeAsset(c, { kind: '音效', name: '水泡', data: 'data:audio/wav;base64,UklGRgAAAABXQVZF' });
assert.equal(voice.fileId, other.fileId);
const saved = P.normalize(project);
const light = X.exportData(saved, 'ui', { light: true });
assert(!JSON.stringify(light).includes('base64,'));
const ref = X.preview(blank(), light).result;
assert.equal(U.unavailable(ref).length, 4);
assert.equal(
  X.preview(blank(), X.exportData(saved, 'ui')).result.uiDesign.uiFiles[0].data,
  'data:audio/wav;base64,UklGRgAAAABXQVZF'
);
const bad = structuredClone(saved);
bad.uiDesign.uiFiles[0].data = 'https://untrusted.invalid/x.wav';
assert.throws(() => P.normalize(bad), /文件/);
console.log('PASS independent image references, shared sound bytes, light and full exports, guarded inputs');
{
  const doc = structuredClone(require('../docs/ai/examples/library.ui.json'));
  const result = X.preview(blank(), doc);
  assert.deepEqual(result.problems, []);
  const ctx = U.context(result.result),
    node = U.nodes(ctx).find((n) => n.type === '氧气条');
  const d = U.project(ctx, node);
  assert.equal(d.radius, 12);
  assert.equal(d.color, '#f65a51');
  const shared = ctx.design.uiAssets[0];
  assert.equal(d.icon, shared.mediaId);
  const bg = {
    id: shared.mediaId,
    assetId: shared.id,
    alpha: 80,
    scale: 100,
    x: 0,
    y: 0,
    left: 0,
    right: 0,
    top: 0,
    bottom: 0
  };
  U.setBackground(ctx, bg);
  const packet = X.exportData(P.normalize(result.result), 'ui');
  const saved = X.preview(blank(), packet).result;
  const next = U.context(saved);
  const bg1 = U.background(next);
  assert.equal(bg1.assetId, next.design.uiAssets[0].id);
  const prev = bg1.id;
  U.storeAsset(
    next,
    { kind: '图片', name: '独立', data: 'data:image/png;base64,QUJD' },
    next.design.uiAssets[0]
  );
  assert.notEqual(bg1.id, prev);
  assert.equal(bg1.id, next.design.uiAssets[0].mediaId);
  const plan = X.exportData(P.normalize(saved), 'mapping', { scope: 'all' }).plans[0];
  assert(!plan.backgrounds[''].assetId && !plan.nodes[0].componentId);
  const bad = structuredClone(saved);
  U.nodes(U.context(bad))[0].imageMode = { fit: 'frames', cols: 9999, rows: 1 };
  assert.throws(() => P.normalize(bad), /帧/);
  console.log('PASS library fixture, theme, local radius and background asset remap across projects');
}
