'use strict';
const assert = require('node:assert/strict');
const { chromium, webkit } = require('playwright');
const { open, errors, reload } = require('./foundation.cjs');
const { enter, layer, tool, setting, field, edit, choose, state } = require('./ui-editor.cjs');
const D = 'dialog[open]',
  key = (k) => D + ' [name="' + k + '"]';
const cmd = (p, id, root = '#ui-right') =>
  p
    .locator(root + ' ' + tool(id))
    .first()
    .click();
const submit = (p, opt = 'ok') =>
  p
    .locator(D + ' [value="' + opt + '"][type=submit]')
    .last()
    .click();
async function example(p) {
  await enter(p);
  await p.click('#ui-empty ' + tool('example'));
  await choose(p, 'game', '通用');
}
async function system(p) {
  await example(p);
  await p.click(layer('氧气条'));
  await p.click(layer('深度计'), { modifiers: ['Shift'] });
  await cmd(p, 'makeComponent');
  await p.fill(key('name'), '遥测仪表');
  await submit(p);
  assert.equal((await state(p)).uiDesign.uiComponents.length, 1);
  await p.click('#ui-tabs [data-id=pieces]');
  await cmd(p, 'placeComponent', '#ui-left');
  await p.locator('#ui-board').click({ position: { x: 315, y: 183 } });
  const copies = p.locator(layer('氧气条'));
  assert.equal(await copies.count(), 2);
  await copies.last().click();
  await edit(p, 'font', 13);
  await cmd(p, 'partEdit');
  await p.fill(key('font'), '27');
  await submit(p);
  assert.match(await p.innerText(D), /2 处/);
  await submit(p);
  await copies.first().click();
  assert.equal(await p.inputValue(field('font')), '27');
  await copies.last().click();
  assert.equal(await p.inputValue(field('font')), '13');
  await p.click('#ui-right [data-ui=revert][data-id=font]');
  assert.equal(await p.inputValue(field('font')), '27');
  await cmd(p, 'styleSave');
  await p.fill(key('name'), '气源');
  await submit(p);
  await cmd(p, 'themeSave');
  await p.fill(key('name'), '紧急');
  await p.fill(key('font'), '25');
  await submit(p);
  assert.equal(await p.inputValue(field('font')), '25');
  await cmd(p, 'variantSave');
  await p.fill(key('name'), '紧凑');
  await p.check(key('omit1'));
  await submit(p);
  await choose(p, 'game', '打捞');
  await copies.last().click();
  await choose(p, 'variant', '紧凑');
  await submit(p);
  assert.equal(await p.locator(layer('深度计')).count(), 1);
  await choose(p, 'game', '探索');
  assert.equal(await p.locator(layer('深度计')).count(), 2);
  await reload(p);
  await enter(p);
  await choose(p, 'game', '打捞');
  assert.equal(await p.locator(layer('深度计')).count(), 1);
  console.log(
    'PASS save and reuse telemetry, edit a member, restore font, switch theme and scene variant, reopen'
  );
}
async function main() {
  const b = await (process.env.LD_WEBKIT ? webkit.launch() : chromium.launch({ channel: 'chrome' }));
  try {
    await system(await open(b));
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
}
if (require.main === module)
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
module.exports = { cmd, D, key, submit, example };
