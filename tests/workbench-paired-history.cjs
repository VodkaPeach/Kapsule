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
  const { p, pair, pane, focus, beside, status, ld, top, form, done } = await splitProject(browser);
  await activate(p, 'level');
  await ld.click([52, 32]);
  const fish = (await ld.selected())[0];
  const pose = () =>
    p.evaluate(() => {
      const { x, y, z } = editor.camera();
      return [x, y, z];
    });
  await beside('behavior');
  await top('newPlan');
  await form({ name: '海鳗警戒' });
  assert.equal((await status()).plan, '海鳗警戒');
  await pane('level').locator('[data-panel=right]').click();
  const camera = await pose();
  await ld.cmd('behavior', fish.id);
  assert.deepEqual(await pair(), ['level', 'behavior']);
  assert.equal(await focus(), 'behavior');
  assert.equal((await status()).plan, '警戒巡逻');
  assert.match(await p.innerText('#sb-right'), /巡游鱼 02/);
  assert.deepEqual(await pose(), camera);
  await p.click('#ia-back');
  assert.equal(await focus(), 'level');
  assert.equal((await status()).plan, '海鳗警戒');
  assert.equal((await ld.selected())[0].id, fish.id);
  assert.deepEqual(await pose(), camera);
  await p.click('#ia-forward');
  assert.equal((await status()).plan, '警戒巡逻');
  await pane('behavior').locator('[data-panel=stay]').click();
  await activate(p, 'economy');
  assert.deepEqual(await pair(), ['level', 'economy']);
  await activate(p, 'behavior');
  assert.equal((await status()).plan, '警戒巡逻');
  await p.click('#ia-back');
  assert.deepEqual(await pair(), ['level', 'economy']);
  await p.click('#ia-forward');
  assert.deepEqual(await pair(), ['level', 'behavior']);
  console.log('PASS 引用定位已开的一侧，后退与前进恢复两侧，留在此处保留新位置，普通导航替换焦点侧');
  await done();
});
