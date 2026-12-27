'use strict';
const { assert, blank, P, X } = require('./support/level-model.cjs');
const U = window.UID;
const project = X.preview(blank(), require('../docs/ai/examples/full.ui.json')).result;
const c = U.context(project),
  png = Object.values(project.controls.media)[0];
const wav = 'data:audio/wav;base64,UklGRgAAAABXQVZF';
const icon = { kind: '图标', name: '氧气瓶', filename: 'tank.png', data: png };
const a = U.storeAsset(c, icon),
  b = U.storeAsset(c, { ...icon, filename: 'store.png', name: '仓库里的瓶子' });
assert.notEqual(a.mediaId, b.mediaId);
const sound = { kind: '音效', name: '气泡', filename: 'bubbles.wav', data: wav, duration: 0.125 };
U.storeAsset(c, sound);
U.storeAsset(c, { ...sound, kind: '语音', name: '第二处' });
U.edit(c, U.nodes(c)[0], { assetId: a.id });
U.edit(c, U.nodes(c)[1], { assetId: b.id });
const light = X.exportData(P.normalize(project), 'ui', { light: true }),
  imported = X.preview(blank(), light).result;
const ids = imported.uiDesign.uiAssets.map((a) => [a.id, a.mediaId, a.fileId]);
const dest = U.context(imported),
  files = [sound, icon, { ...icon, filename: 'store.png' }];
const missing = U.missingFiles(imported);
assert.equal(missing.length, 4);
const bg = missing.find((r) => !r.assets.length);
files.push({ ...icon, filename: bg.names[0] });
assert.deepEqual(
  missing.map((m) => m.assets.length),
  [1, 1, 2, 0]
);
const byName = U.matchFiles(missing, files);
assert.deepEqual(byName, [1, 2, 0, 3]);
assert.equal(U.matchFiles(missing, [...files, icon])[0], -1);
const pairs = missing.map((r, i) => ({ key: r.key, file: files[byName[i]] }));
const before = structuredClone(imported);
assert.throws(() => U.repairFiles(dest, [pairs[0], { key: missing[2].key, file: icon }]), /类型/);
assert.deepEqual(imported, before);
U.repairFiles(dest, pairs);
assert.equal(U.missingFiles(imported).length, 0);
assert.deepEqual(
  imported.uiDesign.uiAssets.map((a) => [a.id, a.mediaId, a.fileId]),
  ids
);
assert.equal(U.fileFor(imported, imported.uiDesign.uiAssets[1]), png);
assert.equal(U.unavailable(P.normalize(imported)).length, 0);
assert.throws(() => U.repairFiles(dest, pairs), /已变化/);
console.log(
  'PASS batch repair after light exchange, retain shared binary keys and independent asset IDs, reject duplicate names, wrong kind and stale remaps atomically'
);
