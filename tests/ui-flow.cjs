'use strict';
const assert = require('node:assert/strict');
const { chromium, webkit } = require('playwright');
const { open, errors, reload } = require('./foundation.cjs');
const { enter, choose, state } = require('./ui-editor.cjs');
const { example, cmd, key, submit, D } = require('./ui-system.cjs');
const flow = '#ui-views [data-id=flow]';
const node = (title) => '#ui-board [aria-label="' + title + '"]';
const focus = (p) => p.locator('#ui-board [data-focused]').getAttribute('aria-label');
const left = (p, key) => cmd(p, key, '#ui-left');
const tools = (p, key) => cmd(p, key, '#ui-actions');
const bench = (p, key) => cmd(p, key, '#ui-workbench');
async function walk(p) {
  await example(p);
  const before = await state(p);
  await p.click(flow);
  await tools(p, 'walk');
  await p.click(node('背包按钮'));
  assert.equal(await focus(p), '补氧瓶');
  await p.keyboard.press('ArrowRight');
  await p.keyboard.press('ArrowRight');
  assert.equal(await focus(p), '遗物');
  await p.keyboard.press('Enter');
  await p.keyboard.press('Enter');
  assert.equal(await focus(p), '取消');
  await cmd(p, 'walkValue');
  await p.fill(key('value'), '5');
  await submit(p);
  await p.waitForSelector(node('氧气不足'));
  assert.equal(await focus(p), '取消');
  const bar = await p.locator(node('快捷道具栏')).boundingBox();
  await p.mouse.click(bar.x + bar.width / 10, bar.y + bar.height / 2);
  assert.match(await p.innerText('#ui-right'), /阻断/);
  await p.keyboard.press('Backspace');
  assert.equal(await focus(p), '丢弃');
  await bench(p, 'walkUndo');
  assert.equal(await focus(p), '取消');
  await p.keyboard.press('ArrowLeft');
  await p.keyboard.press('Enter');
  await p.click('#ui-right [data-id=waiting]');
  await p.click('#ui-right [data-id=failure]');
  assert.match(await p.innerText('#ui-right'), /未能丢弃/);
  await p.keyboard.press('Backspace');
  await p.keyboard.press('Backspace');
  assert.equal(await focus(p), '遗物');
  await p.keyboard.press('Backspace');
  await p.waitForSelector(node('随身背包'), { state: 'detached' });
  assert.equal(await p.locator(node('氧气不足')).count(), 1);
  assert.deepEqual((await state(p)).uiDesign, before.uiDesign);
  await bench(p, 'saveWalk');
  await p.fill(key('name'), '取消后返回');
  await submit(p);
  const data = await state(p);
  assert.deepEqual(data.items, before.items);
  assert.deepEqual(data.controls, before.controls);
  assert.equal(data.uiDesign.uiCases.length, 1);
  await reload(p);
  await enter(p);
  await p.click(flow);
  await left(p, 'walkCases');
  await cmd(p, 'replayWalk', D);
  assert.match(await p.innerText('#ui-right'), /取消后返回 · 已通过/);
  const [problems, replay] = await p.evaluate(() => {
    const current = K.projectView.get(),
      target = structuredClone(current);
    target.items = [];
    delete target.controls;
    target.uiDesign = UID.empty();
    const c = WorkspaceIO.preview(target, WorkspaceIO.exportData(current, 'ui'));
    if (c.problems.length) return [c.problems, false];
    return [[], UID.replayWalk(UID.context(c.result), c.result.uiDesign.uiCases[0]).pass];
  });
  assert.deepEqual(problems, []);
  assert(replay);
  await bench(p, 'walkRestart');
  await p.evaluate(() => {
    window.testPad = {
      connected: true,
      axes: [0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false }))
    };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [window.testPad] });
  });
  await p.click(node('背包按钮'));
  for (const [index, next] of [
    [15, '医疗包'],
    [15, '遗物'],
    [0, '丢弃'],
    [0, '取消'],
    [1, '丢弃']
  ]) {
    await p.evaluate((i) => (window.testPad.buttons[i].pressed = true), index);
    await p.locator('#ui-board [data-focused][aria-label="' + next + '"]').waitFor();
    await p.evaluate((i) => {
      window.testPad.buttons[i].pressed = false;
      return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    }, index);
  }
  await tools(p, 'player');
  await p.click(node('丢弃'));
  assert.equal(await focus(p), '取消');
  await p.keyboard.press('Escape');
  assert.equal(await p.locator('#ui-stage.ui-player').count(), 0);
  console.log(
    'PASS interactive flow with touch bindings, keyboard, simulated gamepad, blocking, oxygen state, undo, saved and replayed on reopen and in another project'
  );
}
async function author(p) {
  await enter(p);
  await p.click(flow);
  await tools(p, 'newFlow');
  await p.fill(key('name'), '装备更换');
  await submit(p);
  await tools(p, 'newPage');
  await p.fill(key('name'), '头盔');
  await submit(p);
  const selected = p.locator('#ui-flow-stage [aria-label=头盔]');
  const rect = await selected.boundingBox();
  await p.mouse.move(rect.x + 9, rect.y + 22);
  await p.mouse.down();
  await p.mouse.move(rect.x - 44, rect.y + 101, { steps: 4 });
  await p.mouse.up();
  assert((await state(p)).uiDesign.uiFlows[0].nodes[1].y > 100);
  await cmd(p, 'editPage');
  await p.selectOption(key('time'), 'slow');
  await p.fill(key('speed'), '.25');
  await p.selectOption(key('under'), 'blur');
  await submit(p);
  await p.click('#ui-left [data-id=""][data-ui=pickPage]');
  await tools(p, 'linkPage');
  await selected.click();
  await p.fill(key('name'), '更换装备');
  await p.selectOption(key('trigger'), 'event');
  await p.fill(key('event'), '更换');
  await submit(p);
  await p.click('#ui-left [title=头盔]');
  await cmd(p, 'pageCanvas');
  await p.click('#ui-tabs [data-id=pieces]');
  await p.click('#ui-left [data-ui=piece][data-id=按钮]');
  await p.locator('#ui-board').click({ position: { x: 196, y: 140 } });
  await cmd(p, 'interaction');
  await p.check(key('cancel'));
  await submit(p);
  await cmd(p, 'nodeRoute');
  await p.selectOption(key('effect'), 'back');
  await submit(p);
  await p.click(flow);
  await tools(p, 'walk');
  await p.click('#ui-left [data-ui=walkSend][data-id=更换]');
  await bench(p, 'walkTick');
  assert.match(await p.innerText('#ui-left'), /0.25×/);
  await p.keyboard.press('Enter');
  assert.equal(await p.locator('#ui-board [data-focused]').count(), 0);
  await p.click(flow);
  await p.click('#ui-left [title=头盔]');
  await cmd(p, 'pageCanvas');
  const saved = await state(p);
  assert.equal(saved.uiDesign.uiPages[0].nodes.length, 1);
  assert.equal(saved.controls.plans[0].nodes?.length || 0, 0);
  assert.equal(saved.uiDesign.uiRoutes.length, 2);
  await p.setViewportSize({ width: 375, height: 720 });
  await p.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
  for (const tab of ['canvas', 'flow']) {
    await p.click('#ui-views [data-id=' + tab + ']');
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  console.log(
    'PASS from blank, graph positions, link creation, page properties and interactive button, page layer ownership, dark narrow layout'
  );
}
(async () => {
  const b = await (process.env.LD_WEBKIT ? webkit.launch() : chromium.launch({ channel: 'chrome' }));
  try {
    for (const fn of [walk, author]) {
      const p = await open(b);
      p.setDefaultTimeout(6000);
      await fn(p);
    }
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
