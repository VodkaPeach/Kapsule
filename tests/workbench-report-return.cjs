'use strict';
const { splitProject, suite, assert, activate, edit } = require('./support/split.cjs');
suite(async (browser) => {
  const { p, ld, beside, state, done } = await splitProject(browser, {
    viewport: { width: 2400, height: 1050 }
  });
  await activate(p, 'level');
  await ld.click([52, 32]);
  const [fish] = await ld.selected();
  await beside('graph');
  await p.click(`.pool-capsule[data-item-id="${fish.capsuleId}"]`);
  const old = await p.inputValue('#cap-title');
  await ld.cmd('walk');
  await ld.cmd('walkNext');
  await ld.cmd('walkNext');
  const cursor = await p.evaluate(() => {
    window.underTest = editor.ui.walk.w;
    return underTest.cursor;
  });
  assert(cursor > 0);
  await ld.cmd('walkReport');
  await ld.cmd('saveReport');
  await ld.ok();
  const record = (await state()).levelDesign.runs[0];
  assert(record);
  const resume = p.locator('#ld-bottom [data-ld=resumeWalk]');
  const latest = p.locator('#ld-bottom [data-ld=walkLatest]');
  assert(await resume.isVisible(), '保存结果后可回到原走查');
  await resume.click();
  assert.equal(await p.evaluate(() => editor.ui.walk.w === underTest && editor.ui.walk.w.cursor), cursor);
  assert(await latest.isHidden(), '单独保存报告不会改变走查依据');
  await ld.cmd('walkReport');
  await edit(p, '#cap-title', '寒潮巡游鱼');
  await resume.click();
  await latest.waitFor();
  assert.equal(await p.evaluate(() => editor.ui.walk.w === underTest && editor.ui.walk.w.cursor), cursor);
  assert.equal(await p.evaluate((id) => editor.sc.s.items.find((o) => o.id === id).title, fish.capsuleId), old);
  await p.click('#btn-undo');
  await latest.waitFor({ state: 'hidden' });
  assert.deepEqual((await state()).levelDesign.runs[0], record);
  assert.equal(await p.evaluate(() => editor.ui.walk.w.cursor), cursor);
  await done();
  console.log('PASS 保存报告返回原走查，跨侧修改后保留原版本与步骤，撤销后恢复一致');
});
