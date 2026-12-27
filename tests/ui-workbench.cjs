'use strict';
const { assert, blank, P, X } = require('./support/level-model.cjs');
const { fixture } = require('./ui-scope.cjs');
const U = window.UID,
  W = window.KapsuleWorkbench;
const { state } = fixture(),
  bag = state.uiDesign.uiPages[0],
  c = U.context(state, { page: bag.id });
const data = Object.values(state.controls.media)[0];
const first = U.storeAsset(c, { name: '瓶阀', kind: '图片', data });
const second = U.storeAsset(c, { name: '瓶阀', kind: '图片', data });
assert.notEqual(first.mediaId, second.mediaId);
const key = (id) => 'controls:' + id;
const pic = (id) => W.pictures(state).get(key(id));
assert(pic(first.mediaId).protectedBy.includes('界面素材 · 瓶阀'));
assert.throws(() => W.pictures(state).clean([key(first.mediaId)]), /保留/);
const node = bag.nodes[0];
const imageId = 'bag-icon';
state.controls.media[imageId] = data;
node.icon = imageId;
const expected = { area: 'ui', kind: 'page', owner: bag.id, id: node.id };
assert.deepEqual(pic(imageId).uses[0].target, expected);
const previous = structuredClone(bag);
assert.throws(() => W.pictures(state).clean([key(imageId)]), /使用/);
const snap = U.saveVersion(c, '替换前');
const cloned = U.libraryEntry(c, { scope: 'uiPages', ids: [bag.id], name: '船舱' });
state.uiDesign.templates = [cloned];
const replacement = 'data:image/png;base64,DEAD';
const nextImage = W.pictures(state).replace(key(imageId), 'all', { name: '截止阀', data: replacement });
assert.equal(state.controls.media[node.icon], replacement);
assert.equal(pic(imageId).uses.length, 0);
assert(pic(imageId).protectedBy.some((t) => t.includes('替换前')));
assert.equal(U.find(snap.data.media, imageId).data, data);
assert.equal(U.find(cloned.data.media, imageId).data, data);
assert.deepEqual(U.versionContext(state, snap).design.uiPages[0], previous);
node.assetId = first.id;
assert(W.pictures(state).get(nextImage).uses[0].locked);
assert.throws(() => W.pictures(state).replace(nextImage, 'all', { name: '新图', data }), /锁/);
const t = { id: 'pin', group: '界面', name: '阀门', target: expected };
state.workbench.bookmarks = [t];
const file = X.exportData(P.normalize(state), 'ui', {
  scope: 'uiPages',
  ids: [bag.id],
  sharedBookmarks: true
});
assert.deepEqual(file.sharedBookmarks, [t]);
const restored = X.preview(blank(), file).result;
const page = restored.uiDesign.uiPages[0];
assert.notEqual(page.id, bag.id);
assert.deepEqual(restored.workbench.bookmarks[0].target, { ...expected, owner: page.id });
assert.notEqual(page.nodes[0].assetId, first.id);
const taskFile = { ...file, uiTaskId: 'not-for-bookmarks' };
assert.throws(() => X.parse(taskFile), /书签/);
console.log(
  'PASS workbench protects page icons, linked assets, snapshots, project templates, page bookmarks and AI task boundaries'
);
