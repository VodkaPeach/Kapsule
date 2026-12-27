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
  const { p, pane, pair, focus, beside, done, ld } = await splitProject(browser);
  await activate(p, 'level');
  await ld.click([52, 32]);
  const fish = (await ld.selected())[0];
  assert.equal(fish.name, '巡游鱼 02');
  await beside('behavior');
  assert.deepEqual(await pair(), ['level', 'behavior']);
  assert.equal(await focus(), 'behavior');
  for (const id of await pair()) {
    assert(
      await pane(id)
        .locator('#' + id + '-area')
        .isVisible()
    );
    assert(
      await pane(id)
        .locator('#' + id + '-tools')
        .isVisible()
    );
    assert(await pane(id).locator('.sidebar-left').isHidden());
  }
  assert.match(await pane('level').locator('.ia-pane-title').innerText(), /关卡设计/);
  await pane('level').locator('.ia-pane-title').hover();
  assert.equal(await focus(), 'behavior');
  await pane('level').locator('[data-panel=left]').click();
  assert.equal(await focus(), 'level');
  assert(await pane('level').locator('.sidebar-left').isVisible());
  assert(await pane('behavior').locator('.sidebar-left').isHidden());
  await pane('behavior').locator('[data-panel=right]').focus();
  assert.equal(await focus(), 'behavior');
  await p.keyboard.press('Enter');
  assert(await pane('behavior').locator('.sidebar-right').isVisible());
  assert(await pane('level').locator('.sidebar-left').isVisible());
  await p.click('#ia-back');
  assert(await p.isHidden('#ia-split'));
  assert.equal(await focus(), 'level');
  assert.equal((await ld.selected())[0].id, fish.id);
  await p.click('#ia-forward');
  assert.deepEqual(await pair(), ['level', 'behavior']);
  assert.equal(await focus(), 'behavior');
  await p.click('#ia-close-split');
  assert(await p.isHidden('#ia-split'));
  assert.equal(await focus(), 'behavior');
  await activate(p, 'level');
  assert.equal((await ld.selected())[0].id, fish.id);
  console.log('PASS 并排保留原选区、各侧工具和独立抽屉，悬停不抢焦点，点击及键盘换侧不占导航历史');
  await done();
});
