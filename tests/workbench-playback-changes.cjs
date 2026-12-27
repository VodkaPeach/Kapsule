'use strict';
const { splitProject, suite, assert, activate, edit } = require('./support/split.cjs');
suite(async (browser) => {
  const { p, ld, beside, done } = await splitProject(browser, { viewport: { width: 2400, height: 1080 } });
  await activate(p, 'level');
  await ld.click([52, 32]);
  const fish = (await ld.selected())[0];
  await ld.cmd('walk');
  await beside('graph');
  await ld.cmd('walkPlay', null, '#ld-bottom');
  await p.waitForFunction(() => editor.ui.walk.w.q.t > 0.1);
  const prior = await p.evaluate(() => {
    window.original = editor.ui.walk.w;
    return original.q.t;
  });
  await p.locator(`.pool-capsule[data-item-id="${fish.capsuleId}"]`).click();
  const original = await p.inputValue('#cap-title');
  const change = '灰鳍潜鱼';
  await edit(p, '#cap-title', change);
  const isRunning = () => p.evaluate(() => editor.ui.walk?.w === original);
  assert(await isRunning(), '共享数据变化后保留原走查');
  assert(await p.isEnabled('#btn-undo'));
  const fresh = p.locator('#ld-bottom [data-ld=walkLatest]');
  await fresh.waitFor();
  assert.match(await p.innerText('#ld-bottom'), /原版本/);
  assert.equal(
    await p.evaluate((id) => original.s.items.find((o) => o.id === id).title, fish.capsuleId),
    original
  );
  await p.click('#btn-undo');
  await fresh.waitFor({ state: 'hidden' });
  assert.equal(await p.inputValue('#cap-title'), original);
  assert(await isRunning());
  await p.click('#btn-redo');
  await fresh.waitFor();
  assert(await isRunning());
  assert(await p.evaluate((t) => original.q.t >= t, prior));
  p.once('dialog', (d) => d.accept());
  await fresh.click();
  assert.equal(
    await p.evaluate((id) => editor.ui.walk.w.s.items.find((o) => o.id === id).title, fish.capsuleId),
    change
  );
  assert(!(await isRunning()));
  assert.equal(await p.evaluate(() => editor.ui.walk.w.cursor), 0);
  await p.click('#ia-close-split');
  assert(await p.isDisabled('#btn-undo'));
  await ld.cmd('closeDock', null, '#ld-bottom');
  assert(await p.isEnabled('#btn-undo'));
  await done();
  console.log('PASS 共享胶囊更新保留走查版本、支持另一侧编辑与撤销，确认重跑后才读取最新设计');
});
