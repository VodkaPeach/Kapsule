'use strict';
const { chromium, webkit } = require('playwright');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const { ready } = require('./foundation.cjs');
const engine = process.env.LD_WEBKIT ? webkit : chromium;
async function touch(browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const p = await context.newPage();
  const errors = [];
  p.on('pageerror', (err) => {
    errors.push(err);
    console.error(err);
  });
  p.setDefaultTimeout(5500);
  const tap = (q) => p.locator(q).first().tap();
  const stock = (name) => p.locator('.ec-node[data-node]').filter({ hasText: name }).first();
  const design = () => p.evaluate(() => K.projectView.get().economy);
  const fit = () => tap('#ec-zoom [data-ec=fit-all]');
  const point = async (el, a = 0.5, b = 0.5) => {
    const { x, y, width, height } = await el.boundingBox();
    return [x + a * width, y + b * height];
  };
  await p.goto(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
  await ready(p);
  await tap('[data-area=economy]');
  await tap('#ec-content [data-ec=example]');
  await tap('[data-io=apply]');
  await p.waitForSelector('.ec-node');
  const start = await design();
  assert.equal(start.ecStocks.length, 4);
  await fit();
  await stock('基地储气罐').tap();
  assert(await p.isVisible('#ec-right'));
  await tap('#ec-right [data-ec=connect]');
  assert(await p.isHidden('#ec-right'));
  await stock('随身氧气瓶').tap();
  assert.equal(await p.inputValue('#ec-form [name=kind]'), 'transfer');
  await p.fill('#ec-form [name=inputsAmount]', '10');
  await tap('#ec-form button[type=submit]');
  assert.equal((await design()).ecRules.length, 7);
  assert(await p.isHidden('#ec-right'));
  await tap('#btn-undo');
  assert.deepEqual(await design(), start);
  await tap('#btn-toggle-pool');
  await tap('#ec-left [data-ec=category][data-id=values]');
  await p.locator('#ec-left button').filter({ hasText: '回收率' }).first().tap();
  await tap('#ec-right [data-ec=override]');
  await p.fill('#ec-form [name=value]', '90');
  await tap('#ec-form button[type=submit]');
  await tap('#ec-bar [data-ec=run]');
  assert.match(await p.textContent('.ec-summary'), /670 金币/);
  await tap('#ec-content tr[data-id="6"] button');
  assert.match(await p.textContent('#ec-right .ec-trace'), /400 → 670 金币/);
  await tap('#ec-right [data-ec=dismiss]');
  await tap('#ec-bar [data-id=flow]');
  if (!process.env.LD_WEBKIT) {
    await fit();
    const cdp = await context.newCDPSession(p);
    const send = (type, ...points) =>
      cdp.send('Input.dispatchTouchEvent', {
        type: 'touch' + type,
        touchPoints: points.map(([x, y], i) => ({ x, y, id: i + 1, radiusX: 4, radiusY: 4 }))
      });
    const tank = stock('随身氧气瓶');
    const id = await tank.getAttribute('data-node');
    const pos = (d) => d.ecNodes.find((a) => a.id === id);
    const [x, y] = await point(tank);
    await send('Start', [x, y]);
    await send('Move', [x + 20, y + 25]);
    await send('End');
    await p.waitForFunction(
      ({ id, base }) => K.projectView.get().economy.ecNodes.find((a) => a.id === id).x !== base,
      { id, base: pos(start).x }
    );
    assert.notEqual(pos(await design()).y, pos(start).y);
    assert.equal((await design()).ecNodes.length, start.ecNodes.length);
    const stage = p.locator('#ec-stage'),
      before = await design();
    const a = await point(stage, 0.42, 0.32),
      b = await point(stage, 0.58, 0.35);
    const zoom = async () => parseInt(await p.textContent('#ec-zoom [data-ec=fit]'), 10);
    const pct = await zoom();
    await send('Start', a, b);
    await send('Move', [a[0] - 44, a[1] - 14], [b[0] + 44, b[1] + 14]);
    await send('End');
    assert((await zoom()) > pct);
    assert.deepEqual(await design(), before);
    console.log('PASS simulated single-finger movement, two-finger zoom and no phantom inventory edit');
  }
  await p.setViewportSize({ width: 640, height: 360 });
  await fit();
  assert(await p.isVisible('#ec-zoom'));
  await p.setViewportSize({ width: 1024, height: 768 });
  await p.waitForSelector('#ec-left');
  await p.waitForSelector('#ec-right');
  await p.setViewportSize({ width: 820, height: 1180 });
  await p.waitForSelector('#ec-left', { state: 'hidden' });
  await tap('#btn-toggle-pool');
  assert(await p.isVisible('#ec-left'));
  await tap('#btn-toggle-pool');
  assert.deepEqual(errors, []);
  console.log('PASS tap to connect, tablet, orientation, override, transaction detail and drawer navigation');
  await context.close();
}
(async () => {
  const browser = await engine.launch(process.env.LD_WEBKIT ? {} : { channel: 'chrome' });
  try {
    await touch(browser);
  } finally {
    await browser.close();
  }
})();
