'use strict';
const { assert, blank, P, X } = require('./support/level-model.cjs');
const { sample } = require('./ui-delivery.cjs');
const U = window.UID;
const { c, d, bag, other, opt, state, hidden } = sample();
const local = U.find(d.uiPages, other.id);
const remote = U.createPage(c, '触发后显示', 'panel');
const route = (parent, child) =>
  U.create(d.uiRoutes, parent.name + '提示', {
    fromPageId: parent.id,
    trigger: 'event',
    event: '调查',
    effect: 'open',
    targetPageId: child.id
  });
const alert = U.createPage(c, '二次确认', 'popup');
const third = route(remote, alert);
route(bag, remote);
const localRoute = route(local, bag);
const track = { id: 't', name: '风浪', channel: 'screen', duration: 1, delay: 0, clock: 'ui', strength: 0.1 };
const addFeedback = (prefix, source) =>
  U.create(d.uiFeedback, prefix, { ...source, tracks: [structuredClone(track)] });
addFeedback('内部弹出', { trigger: 'open', pageId: local.id });
addFeedback('内部跳转', { trigger: 'route', routeId: localRoute.id });
addFeedback('内部状态', {
  trigger: 'state',
  displayId: d.uiDisplays.find((v) => v.name === '其他任务数据').id,
  stateId: 'underwater'
});
addFeedback('确认页已开', { trigger: 'open', pageId: alert.id });
addFeedback('确认前提示', { trigger: 'route', routeId: third.id });
U.create(d.uiCases, '内部用例', { startPageId: local.id, steps: [] });
U.create(d.uiLessons, '内部教学', {
  steps: [{ id: 'x', name: '只给作者', target: { pageId: local.id, nodeId: 'n' }, complete: 'read' }]
});
const pkg = U.delivery(c, opt);
const text = JSON.stringify(pkg.workspace);
for (const word of [
  '内部弹出',
  '内部跳转',
  '内部用例',
  '内部教学',
  '内部状态',
  '只在本地',
  '其他任务数据',
  local.id,
  localRoute.id
])
  assert(!text.includes(word), word);
for (const word of ['确认页已开', '确认前提示', '上浮警告', '缺氧时仍可取消', alert.id, third.id])
  assert(text.includes(word), word);
assert.deepEqual(X.preview(blank(), pkg.workspace).problems, []);
const all = U.delivery(c, { ...opt, all: true });
assert(all.workspace.uiPages.some((r) => r.id === local.id));
assert(all.workspace.uiFeedback.some((r) => r.name === '内部弹出'));
P.normalize(state);
console.log(
  'PASS selected reachability includes indirect global transitions and alarms, excludes unrelated pages, lessons, cases and feedback'
);
const raw = c.owner.nodes[0];
delete raw.assetId;
raw.icon = hidden.mediaId;
const linked = U.delivery(c, { ...opt, legacyImages: true });
assert(!linked.state.controls.media[hidden.mediaId]);
assert(!linked.workspace.uiAssets.some((a) => a.id === hidden.id));
assert(!JSON.stringify(linked.workspace).includes(state.controls.media[hidden.mediaId]));
assert(linked.problems.some((q) => q.file === hidden.mediaId && q.type === '分发'));
console.log(
  'PASS unlicensed media used by raw HUD IDs stays reference-only, even with legacy images enabled'
);

assert(!linked.workspace.uiDeliveries[0].legacyImages);
const claimed = structuredClone(pkg.workspace);
claimed.uiDeliveries[0].legacyImages = true;
assert.throws(() => X.preview(blank(), claimed), /交付设置不能保存/);
assert.deepEqual(X.preview(blank(), pkg.workspace).problems, []);
U.saveDelivery(c, { ...opt, legacyImages: true });
assert(!d.uiDeliveries.at(-1).legacyImages);
console.log('PASS unregistered image acknowledgement stays local to a single handoff');
