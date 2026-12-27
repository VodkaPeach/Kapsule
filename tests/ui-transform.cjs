'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { open, errors } = require('./foundation.cjs');
const { enter, state, drag, choose, layer, tool } = require('./ui-editor.cjs');
const right = (k) => '#ui-right ' + tool(k);

async function run(p) {
  await enter(p);
  await p.click('#ui-empty ' + tool('example'));
  await choose(p, 'game', '通用');
  const node = async (type) => (await state(p)).controls.plans[0].nodes.find((n) => n.type === type);
  const map = layer('地图');
  const original = await node('地图'),
    bindings = (await state(p)).controls.plans[0].bindings;
  await p.click(map);
  await drag(p, '[data-grip="1,1"]', -18, -18);
  const changed = await node('地图');
  assert(changed.w < original.w && changed.h < original.h);
  assert(Math.abs(changed.x - changed.w / 2 - (original.x - original.w / 2)) < 0.001);
  await p.keyboard.down('Shift');
  await drag(p, '[data-grip=rotate]', 25, 15);
  await p.keyboard.up('Shift');
  const rotated = await node('地图');
  assert.notEqual(rotated.angle, 0);
  assert.equal(Math.abs(rotated.angle % 15), 0);
  await p.click(right('lock'));
  await drag(p, map, -25, 25);
  await p.keyboard.press('ArrowDown');
  assert.deepEqual(await node('地图'), { ...rotated, locked: true });
  await p.click(right('lock'));
  await p.click('#ui-actions [data-id=wire]');
  assert.equal((await p.textContent(map)).trim(), '小地图');
  await p.click('#ui-actions [data-id=wire]');
  await p.click(right('duplicate'));
  const copy = (await state(p)).controls.plans[0].nodes.find((n) => n.label === '小地图 · 副本');
  assert(copy && copy.id !== rotated.id && copy.x === rotated.x + 16);
  await p.click('#btn-undo');
  assert.equal(await p.locator(map).count(), 1);
  console.log('PASS corner resize, snapped rotation, lock, wireframe, duplicate and undo');

  await p.click(layer('血条'));
  await p.click(layer('氧气条'), { modifiers: ['Shift'] });
  await p.click(right('group'));
  const hp = await node('血条'),
    o2 = await node('氧气条');
  assert(hp.group && hp.group === o2.group);
  await p.click(map);
  await p.click(layer('血条'));
  assert.equal(await p.locator('#ui-outlines [data-ring]').count(), 2);
  await p.keyboard.press('Shift+ArrowRight');
  assert.equal((await node('血条')).x, hp.x + 10);
  assert.equal((await node('氧气条')).x, o2.x + 10);
  await p.click(right('group'));
  assert(!(await node('氧气条')).group && !(await node('血条')).group);
  await p.click('#ui-left [data-ui=pick][title="小地图"]', { modifiers: ['Shift'] });
  await p.click(right('align') + '[data-id=T]');
  const row = await Promise.all(['血条', '氧气条', '地图'].map(node));
  const box = (n) => {
    const r = (n.angle * Math.PI) / 180,
      s = Math.abs(Math.sin(r)),
      c = Math.abs(Math.cos(r));
    return { ...n, w: n.w * c + n.h * s, h: n.h * c + n.w * s };
  };
  const tops = row.map(box).map((n) => n.y - n.h / 2);
  assert(tops.every((y) => Math.abs(y - tops[0]) < 0.001));
  await p.click(right('align') + '[data-id=spaceX]');
  const [a, b, c] = (await Promise.all(['血条', '氧气条', '地图'].map(node)))
    .map(box)
    .sort((a, b) => a.x - b.x);
  assert(Math.abs(b.x - b.w / 2 - a.x - a.w / 2 - (c.x - c.w / 2 - b.x - b.w / 2)) < 0.001);
  assert.deepEqual((await state(p)).controls.plans[0].bindings, bindings);
  console.log(
    'PASS shared group movement, ungroup, align and distribute without changing any input bindings'
  );
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    await run(await open(browser));
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
