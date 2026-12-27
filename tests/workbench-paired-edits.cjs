'use strict';
const {
  splitProject,
  suite,
  assert,
  activate,
  reload,
  saved,
  download,
  edit,
  ready
} = require('./support/split.cjs');
suite(async (browser) => {
  const { p, pane, focus, beside, ld, state, done } = await splitProject(browser, {
    viewport: { width: 2280, height: 1050 }
  });
  await activate(p, 'level');
  await ld.click([52, 32]);
  const fish = (await ld.selected())[0];
  await beside('graph');
  const fishCard = p.locator(`.pool-capsule[data-item-id="${fish.capsuleId}"]`);
  await fishCard.click();
  const original = await p.inputValue('#cap-title');
  await edit(p, '#cap-title', '长鳍巡游鱼');
  const detail = p.locator('#ld-right [data-ld=source]');
  await detail.getByText('长鳍巡游鱼', { exact: true }).waitFor();
  assert.equal((await ld.selected())[0].name, fish.name);
  const undo = () => p.getAttribute('#btn-undo', 'title');
  assert.match(await undo(), /关系画布.*胶囊名称/);
  await edit(p, '#ld-right [data-bind=prop][data-key=name]', '后舱守卫');
  assert.match(await undo(), /关卡设计.*实例别名/);
  await edit(p, '#cap-title', '灰鳍鱼');
  assert.match(await undo(), /关系画布.*胶囊名称/);
  await p.click('#btn-undo');
  assert.equal(await p.inputValue('#cap-title'), '长鳍巡游鱼');
  assert.equal((await ld.selected())[0].name, '后舱守卫');
  assert.match(await undo(), /关卡设计/);
  await p.click('#btn-undo');
  assert.equal((await ld.selected())[0].name, fish.name);
  assert.equal(await p.inputValue('#cap-title'), '长鳍巡游鱼');
  await p.click('#btn-undo');
  assert.equal(await p.inputValue('#cap-title'), original);
  await p.click('#btn-redo');
  await p.click('#btn-redo');
  assert.equal((await ld.selected())[0].name, '后舱守卫');
  await pane('graph').locator('[data-panel=lock]').click();
  assert.equal(await focus(), 'graph');
  const prev = await state();
  await p.click('#cap-title');
  await p.keyboard.press('ControlOrMeta+a');
  await p.keyboard.type('blocked');
  assert.equal(await p.inputValue('#cap-title'), '长鳍巡游鱼');
  await p.evaluate(() => document.activeElement.blur());
  await p.keyboard.press('ControlOrMeta+z');
  await p.keyboard.press('Delete');
  await p.click('#btn-new-capsule');
  assert.deepEqual(await state(), prev);
  await p.click('#btn-undo');
  assert.equal((await ld.selected())[0].name, fish.name);
  await pane('graph').locator('[data-panel=lock]').click();
  await pane('level').locator('[data-panel=lock]').click();
  await edit(p, '#cap-title', '金鳍鱼');
  await detail.getByText('金鳍鱼', { exact: true }).waitFor();
  const current = await state();
  await p.click('#ld-right [data-bind=prop][data-key=name]');
  await p.keyboard.press('ControlOrMeta+a');
  await p.keyboard.type('cannot overwrite');
  await p.keyboard.press('Tab');
  await p.evaluate(() => document.activeElement.blur());
  await p.keyboard.press('ArrowRight');
  await p.keyboard.press('Backspace');
  assert.deepEqual(await state(), current);
  await reload(p);
  assert.equal(await pane('level').locator('[data-panel=lock]').getAttribute('aria-pressed'), 'true');
  assert.equal(await p.inputValue('#cap-title'), '金鳍鱼');
  console.log(
    'PASS 同一胶囊的名称跨区同步、实例别名独立，依次撤销重做，只读禁改仍可显式撤销和同步，重开保留只读'
  );
  await done();
});
