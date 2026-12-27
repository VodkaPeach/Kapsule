'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { open, errors } = require('./foundation.cjs');
const { example, cmd, D, key, submit } = require('./ui-system.cjs');
const { state, tool, layer, edit, choose } = require('./ui-editor.cjs');
async function run(p) {
  await example(p);
  await p.click('#ui-tabs [data-id=pieces]');
  await p.click('#ui-left [data-id="容器"]');
  await p.locator('#ui-board').click({ position: { x: 350, y: 170 } });
  await edit(p, 'w', 400);
  await edit(p, 'h', 190);
  await cmd(p, 'fillSlots');
  await submit(p);
  const items = p.locator(layer('物品格'));
  assert.equal(await items.count(), 30);
  await cmd(p, 'arrange');
  await p.fill(key('cell'), '52');
  await submit(p);
  const pos = () =>
    items.evaluateAll((all) =>
      all.map((el) => el.getAttribute('transform').split('(')[1].split(')')[0].split(' ').map(Number))
    );
  const grid = await pos();
  assert.equal(grid[0][0], grid[6][0]);
  assert.equal(grid[0][1], grid[5][1]);
  assert(grid[6][1] > grid[5][1]);
  assert.equal(await p.locator('#ui-board clipPath[id^="ui-clip"]').count(), 30);
  await p.locator('#ui-left [data-ui=pick][title="物品格 2"]').click();
  await cmd(p, 'lock');
  await p.click('#ui-tabs [data-id=assets]');
  await cmd(p, 'batch', '#ui-left');
  await p.selectOption(key('type'), { label: '物品格' });
  await p.selectOption(key('attribute'), 'alpha');
  await p.fill(key('value'), '65');
  await submit(p);
  assert.match(await p.innerText(D), /29 处.*1 处/);
  const values = async () =>
    (await state(p)).controls.plans[0].nodes.filter((n) => n.type === '物品格').map((n) => n.alpha);
  assert((await values()).every((v) => v === 100));
  await submit(p);
  assert.equal((await values()).filter((v) => v === 65).length, 29);
  assert.equal((await values())[1], 100);
  await p.click('#btn-undo');
  assert((await values()).every((v) => v === 100));
  await cmd(p, 'audit', '#ui-left');
  await p.check(D + ' [name="device"][value="4:3"]');
  await submit(p);
  const report = await p.innerText(D);
  assert.match(report, /12 个图层超出可见区域，已裁剪/);
  assert.match(report, /4:3/);
  await p.keyboard.press('Escape');
  console.log(
    'PASS 30-cell pack, responsive columns, clipping, locked batch preview, undo, multi-device audit'
  );
}
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  try {
    await run(await open(b));
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
