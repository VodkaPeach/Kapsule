const { chromium, webkit } = require('playwright');
const { ready, errors } = require('./foundation.cjs');
const { layer, choose, field, tool, edit, state } = require('./ui-editor.cjs');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');
const center = async (locator) => {
  const b = await locator.boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
const ring = '#ui-outlines [data-ring]';
async function tablet(p) {
  const c = await p.context().newCDPSession(p);
  const touch = (type, ...points) =>
    c.send('Input.dispatchTouchEvent', {
      type: 'touch' + type,
      touchPoints: points.map(({ x, y }, i) => ({ id: i + 1, x, y }))
    });
  const map = p.locator(layer('地图'));
  const pt = await center(map);
  const before = await map.getAttribute('transform');
  await touch('Start', pt);
  await touch('Move', { x: pt.x - 15, y: pt.y + 10 });
  await touch('Move', { x: pt.x - 60, y: pt.y + 36 });
  await touch('End');
  await p.waitForFunction(
    ([sel, t]) => document.querySelector(sel)?.getAttribute('transform') !== t,
    [layer('地图'), before]
  );
  const changed = await map.getAttribute('transform');
  const zoom = () => p.innerText('#ui-zoom [data-ui=fit]');
  const board = p.locator('#ui-board'),
    at = await center(board);
  await touch('Start', { ...at, x: at.x - 55 }, { ...at, x: at.x + 55 });
  await touch('Move', { ...at, x: at.x - 90 }, { ...at, x: at.x + 90 });
  await touch('End');
  await p.waitForFunction(() => parseInt(document.querySelector('#ui-zoom [data-ui=fit]').textContent) > 130);
  await p.tap('#ui-zoom [data-ui=fit]');
  assert.equal(await zoom(), '100%');
  assert.equal(await map.getAttribute('transform'), changed);
  await touch('Start', await center(map));
  await p.waitForSelector('dialog[open] [data-ui=history]');
  await touch('End');
  await p.keyboard.press('Escape');
  await p.tap('#ui-actions [data-id=multi]');
  await p.tap(layer('血条'));
  assert.equal(await p.locator(ring).count(), 2);
  await p.tap('#ui-actions [data-id=multi]');
  await p.tap('#ui-status [data-id=left]');
  await p.tap('#ui-tabs [data-id=pieces]');
  await p.tap('#ui-left [data-ui=piece][data-id="横条"]');
  await p.touchscreen.tap(at.x, at.y);
  await p.waitForSelector(layer('横条'));
  await choose(p, 'game', '打捞');
  assert.equal(await p.locator(layer('横条')).count(), 0);
  console.log('PASS tablet drag, pinch, long press, multi-selection, drawer and tap to place a scene HUD');
}
async function phone(p) {
  await p.setViewportSize({ width: 375, height: 667 });
  await p.evaluate(() => {
    document.documentElement.dataset.theme = 'dark';
  });
  await choose(p, 'game', '打捞');
  await p.tap(layer('地图'));
  await p.tap('#ui-status [data-id=right]');
  await p.waitForSelector(field('w'));
  await edit(p, 'w', 95);
  assert.equal(await p.getAttribute(layer('地图'), 'data-w'), '95');
  await p.tap('#btn-toggle-inspector');
  await p.tap('#ui-tools ' + tool('context'));
  await p.selectOption('dialog[open] [name=plan]', { label: '左手操作' });
  await p.tap('dialog[open] [value=ok]');
  await p.tap('#ui-status [data-ui=checks]');
  await p.waitForSelector('dialog[open]');
  await p.keyboard.press('Escape');
  await p.tap('#ui-actions [data-ui=player]');
  await p.waitForSelector('#ui-stage.ui-player');
  await p.tap('#ui-zoom [data-ui=player]');
  await choose(p, 'game', '探索');
  assert.notEqual(await p.getAttribute(layer('地图'), 'data-w'), '95');
  assert.equal((await state(p)).controls.plans.length, 2);
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  console.log('PASS 375px dark phone inspector, edited width, controller change, checks and player view');
}
async function run() {
  const wk = !!process.env.LD_WEBKIT;
  const b = await (wk ? webkit.launch() : chromium.launch({ channel: 'chrome' }));
  try {
    const p = await b.newPage({ isMobile: true, hasTouch: true, viewport: { width: 820, height: 990 } });
    p.setDefaultTimeout(5000);
    p.on('pageerror', (e) => {
      errors.push(e);
      console.error(e);
    });
    await p.goto(pathToFileURL(resolve(__dirname, '..', 'index.html')).href);
    await ready(p);
    await p.tap('[data-area=ui]');
    await p.tap('#ui-stage ' + tool('example'));
    await p.waitForSelector(layer('地图'));
    if (!wk) await tablet(p);
    await phone(p);
    await p.tap('#ui-views [data-id=flow]');
    await p.tap('#ui-actions [data-ui=walk]');
    await choose(p, 'input', '触屏');
    const hit = (title) => p.tap('#ui-board [aria-label="' + title + '"]');
    await hit('背包按钮');
    await hit('遗物');
    await hit('丢弃');
    await p.waitForSelector('#ui-board [data-focused][aria-label=取消]');
    await hit('取消');
    await p.waitForSelector('#ui-board [data-focused][aria-label=丢弃]');
    await p.tap('#ui-workbench [data-ui=walkUndo]');
    await p.waitForSelector('#ui-board [data-focused][aria-label=取消]');
    console.log('PASS phone touch walkthrough to cancel, rewind and recover focus');
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
}
if (require.main === module)
  run().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
