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
  const { p, pane, beside, focus, status, state, pick, ld, cmd, form, done } = await splitProject(browser, {
    viewport: { width: 2340, height: 1040 }
  });
  await activate(p, 'level');
  await ld.click([52, 32]);
  const fish = (await ld.selected())[0];
  await beside('behavior');
  await cmd('fit');
  await pick('追踪');
  assert.deepEqual((await status()).selected, ['追踪']);
  const before = await state();
  await p.keyboard.press('Delete');
  await p.getByText('移除行为内容', { exact: true }).waitFor();
  await form();
  assert.equal((await state()).behavior.states.length, before.behavior.states.length - 1);
  assert.deepEqual((await state()).levelDesign, before.levelDesign);
  assert.equal((await ld.selected())[0].id, fish.id);
  await p.click('#btn-undo');
  assert.equal((await state()).behavior.states.length, before.behavior.states.length);
  await cmd('fit');
  await pane('behavior').locator('[data-panel=lock]').click();
  await pick('追踪');
  await p.keyboard.press('ControlOrMeta+c');
  await p.keyboard.press('ControlOrMeta+v');
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('Delete');
  assert.equal(await p.locator('dialog[open]').count(), 0);
  assert.deepEqual((await state()).behavior, before.behavior);
  assert.equal((await ld.selected())[0].id, fish.id);
  await ld.click([52, 32]);
  assert.equal(await focus(), 'level');
  await p.keyboard.press('ArrowRight');
  assert.notDeepEqual((await state()).levelDesign, before.levelDesign);
  assert.deepEqual((await state()).behavior, before.behavior);
  await p.keyboard.press('ControlOrMeta+z');
  assert.deepEqual((await state()).levelDesign, before.levelDesign);
  await done();
  console.log('PASS 焦点侧单独处理删除、移动、撤销，另一侧保留选区，只读禁止粘贴覆盖');
});
