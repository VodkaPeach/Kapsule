'use strict';
const { chromium, webkit } = require('playwright');
const { open, download, upload, reload, errors } = require('./foundation.cjs');
const { choose, layer, enter, edit, field, state, setting, drag } = require('./ui-editor.cjs');
const assert = require('node:assert/strict');
const dialog = 'dialog[open] ';
const ok = (p) => p.click(dialog + '[value=ok]');
const click = (p, name, container = '#ui-tools') => p.click(container + ' [data-ui="' + name + '"]');
const map = layer('地图');
const width = async (p) => +(await p.getAttribute(map, 'data-w'));
async function game(p, name, linked = true) {
  await click(p, 'gameAdd');
  await p.fill(dialog + '[name=name]', name);
  if (!linked) await p.uncheck(dialog + '[name=linked]');
  await ok(p);
  assert.equal(await p.inputValue(setting('scope')), 'scene');
}
async function add(p, type, x, y) {
  await p.click('#ui-tabs [data-id=pieces]');
  await p.click('#ui-left [data-ui=piece][data-id="' + type + '"]');
  const box = await p.locator('#ui-board').boundingBox();
  await p.mouse.click(box.x + box.width * x, box.y + box.height * y);
  await p.waitForSelector(layer(type));
}
async function author(p) {
  const base = await download(p);
  // This is an ordinary, unplaced capsule. Deliberately give it a long name.
  const title = '车站的备用电源 · 夜班 <&> 异常信号';
  base.items.push({ id: 'power', title, groupId: null, tags: ['设备'], summary: '', notes: '', attrs: [] });
  await upload(p, base);
  await enter(p);
  await p.click('#ui-empty [data-id="血条"]');
  await add(p, '地图', 0.78, 0.28);
  await edit(p, 'w', 120);
  await add(p, '道具栏', 0.5, 0.82);
  await p.click('#ui-tabs [data-id=library]');
  await p.fill('#ui-query', '设备');
  const chip = p.locator('#ui-left [data-ui=capsule][data-id=power]');
  assert((await chip.innerText()).includes(title));
  const b = await p.locator('#ui-board').boundingBox();
  await chip.dragTo(p.locator('#ui-board'), { targetPosition: { x: b.width * 0.5, y: b.height * 0.44 } });
  await p.selectOption(dialog + '[name=format]', '数字');
  await ok(p);
  await p.waitForSelector(layer('数字'));
  const s = await state(p);
  assert.equal(s.controls.plans[0].nodes.find((n) => n.type === '数字').capsuleId, 'power');
  assert.equal(s.controls.plans[0].bindings.length, 0);
  assert.deepEqual(s.instances, base.instances);
  assert.deepEqual(s.items, base.items);
  await add(p, '容器', 0.35, 0.65);
  await p.locator('#ui-left [data-ui=pick]').filter({ hasText: '车站的备用电源' }).click();
  await choose(p, 'parent', '容器');
  const child = async () => (await state(p)).controls.plans[0].nodes.find((n) => n.type === '数字');
  assert((await child()).parentId);
  await choose(p, 'parent', '无');
  assert.equal((await child()).parentId, undefined);
  await game(p, '站台巡查');
  assert.equal(await width(p), 120);
  await game(p, '抢修 <A> & 倒计时', false);
  await p.click(map);
  await edit(p, 'w', 80);
  await p.click(layer('道具栏'));
  await edit(p, 'alpha', 72);
  await click(p, 'hide', '#ui-right');
  await click(p, 'history', '#ui-right');
  await p.click(dialog + '[data-reset-field=hidden]');
  await p.waitForSelector(layer('道具栏'));
  assert.equal(await p.inputValue(field('alpha')), '72');
  await click(p, 'hide', '#ui-right');
  await add(p, '进度条', 0.5, 0.62);
  await choose(p, 'game', '通用');
  assert.equal(await p.locator(layer('进度条')).count(), 0);
  await p.click(map);
  await edit(p, 'w', 140);
  await p.locator(field('line')).evaluate((el) => {
    el.value = '#abcd23';
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await choose(p, 'game', '站台巡查');
  assert.equal(await width(p), 140);
  await p.waitForSelector(layer('道具栏'));
  await choose(p, 'game', '抢修 <A> & 倒计时');
  assert.equal(await width(p), 80);
  assert.equal(await p.inputValue(field('line')), '#abcd23');
  assert(await p.locator(map + ' [stroke="#abcd23"]').count());
  await p.click('#ui-right [data-ui=revert][data-id=w]');
  assert.equal(await width(p), 140);
  assert.equal(await p.locator(layer('道具栏')).count(), 0);
  await edit(p, 'w', 92);
  await choose(p, 'device', '4:3');
  assert.equal(await p.inputValue(setting('scope')), 'scene');
  await p.selectOption(setting('scope'), 'device');
  await edit(p, 'w', 68);
  await p.selectOption(setting('scope'), 'scene');
  await edit(p, 'w', 101);
  assert.equal(await width(p), 68);
  await p.click('.ui-warning [data-ui=scope]');
  assert.equal(await p.inputValue(setting('scope')), 'device');
  await click(p, 'history', '#ui-right');
  await p.click(dialog + '[value=preview]');
  await p.waitForSelector(dialog + '[value=ok]');
  assert.match(await p.innerText(dialog.trim()), /通用布局[\s\S]*68/);
  await ok(p);
  await choose(p, 'game', '站台巡查');
  assert.equal(await width(p), 68);
  await choose(p, 'game', '抢修 <A> & 倒计时');
  assert.equal(await width(p), 92 * (800 / 975));
  await choose(p, 'device', '方案屏幕');
  assert.equal(await width(p), 92);
  await click(p, 'games');
  await click(p, 'link', dialog);
  const linked = await state(p);
  assert.equal(linked.controls.plans[0].scenes.length, 2);
  assert.equal(linked.uiDesign.gameScenes[1].links.length, 1);
  await reload(p);
  await enter(p);
  await choose(p, 'game', '抢修 <A> & 倒计时');
  assert.deepEqual((await state(p)).uiDesign, linked.uiDesign);
  await p.click('[data-area=graph]');
  await p.click('[data-item-id=power].pool-capsule');
  const discard = async (ok) => {
    let message;
    p.once('dialog', (d) => {
      message = d.message();
      return ok ? d.accept() : d.dismiss();
    });
    await p.click('#btn-cap-delete');
    assert.match(message, /界面引用.*1 处/);
  };
  await discard(false);
  const source = async () => (await state(p)).controls.plans[0].nodes.find((n) => n.type === '数字');
  assert.equal((await source()).capsuleId, 'power');
  await discard(true);
  assert.equal((await source()).capsuleId, undefined);
  await p.click('#btn-undo');
  assert.equal((await source()).capsuleId, 'power');
  console.log('PASS capsule removal preview and cancellation, surviving visual layer, atomic undo');
  console.log(
    'PASS author from blank, drag a capsule, rename, restore and promote one field, protect a masked edit and link later'
  );
}
async function cleanup(p) {
  await enter(p);
  await p.click('#ui-empty [data-ui=example]');
  await choose(p, 'game', '打捞');
  const a = await state(p);
  const game = a.uiDesign.gameScenes[1];
  const discard = async (accept) => {
    let question = '';
    p.once('dialog', (d) => {
      question = d.message();
      return accept ? d.accept() : d.dismiss();
    });
    await click(p, 'games');
    await click(p, 'deleteGame', dialog);
    return question;
  };
  assert.match(await discard(false), /打捞.*2 套控制方案/s);
  assert.deepEqual((await state(p)).uiDesign, a.uiDesign);
  await discard(true);
  const b = await state(p);
  assert.equal(b.uiDesign.gameScenes.length, 3);
  assert(!b.uiDesign.uiLayouts.some((r) => r.gameId === game.id));
  for (const plan of b.controls.plans) {
    assert.equal(plan.scenes.length, 3);
    assert.equal(plan.bindings.length, 8);
    assert(plan.bindings.every((r) => Object.keys(r.changes).length === 0));
    assert(!plan.nodes.some((n) => n.type === '进度条'));
  }
  await choose(p, 'game', '探索');
  await p.waitForSelector(layer('道具栏'));
  await p.click('#btn-undo');
  assert.deepEqual((await state(p)).uiDesign, a.uiDesign);
  assert.deepEqual((await state(p)).controls, a.controls);
  await choose(p, 'game', '探索');
  await p.click('#ui-actions [data-id=snap]');
  await drag(p, map, -25, 0);
  const m = (await state(p)).uiDesign.uiLayouts.find(
    (r) =>
      r.gameId === a.uiDesign.gameScenes[0].id &&
      r.nodeId === a.controls.plans[0].nodes.find((n) => n.type === '地图').id
  );
  assert.deepEqual(Object.keys(m.values), ['x']);
  console.log('PASS linked game deletion, cancellation, undo, surviving bindings and single-axis drag');
}
(async () => {
  const b = process.env.LD_WEBKIT ? await webkit.launch() : await chromium.launch({ channel: 'chrome' });
  try {
    await author(await open(b));
    await cleanup(await open(b));
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
