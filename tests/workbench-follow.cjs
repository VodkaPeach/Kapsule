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
  const { mixed } = require('./support/split.cjs');
  const sample = mixed();
  const fish = sample.levelDesign.objects.filter((o) => o.name?.startsWith('巡游鱼 '));
  const check = sample.behavior.states.find((s) => s.name === '调查');
  window.SB.override(sample, fish[1], { initialId: check.id, values: [] });
  const { p, pane, focus, state, beside, ld, status, done } = await splitProject(
    browser,
    { viewport: { width: 2300, height: 1030 } },
    sample
  );
  await activate(p, 'level');
  await beside('behavior');
  await ld.cmd('fit', '', '#ld-status');
  await ld.click([29, 22]);
  const original = await state(),
    object = (id) => pane(id).locator('.ia-object');
  await pane('behavior').locator('[data-panel=lock]').click();
  await ld.click([52, 32]);
  await object('level').getByText('巡游鱼 02', { exact: true }).waitFor();
  assert.equal(await p.evaluate(() => sb.ui.instance), '');
  await p.click('#ia-follow');
  const subject = async (i, init) => {
    await p.waitForFunction((id) => sb.ui.instance === id, fish[i].id);
    assert.equal(await focus(), 'level');
    assert.equal((await status()).plan, '警戒巡逻');
    assert.equal(await p.inputValue('#sb-right [name=instanceInitial]'), init);
    assert.equal((await ld.selected())[0].id, fish[i].id);
  };
  await subject(1, check.id);
  await ld.click([29, 22]);
  await subject(0, '');
  await p.click('#ia-back');
  await subject(1, check.id);
  await p.click('#ia-forward');
  await subject(0, '');
  await pane('behavior').locator('[data-panel=pin]').click();
  await ld.click([52, 32]);
  await object('level').getByText('巡游鱼 02', { exact: true }).waitFor();
  assert.equal(await p.evaluate(() => sb.ui.instance), fish[0].id);
  assert.equal(await p.getAttribute('#ia-follow', 'aria-pressed'), 'false');
  assert.deepEqual(await state(), original);
  console.log(
    'PASS 联动默认关闭，按关卡实例的实际行为方案与独立初态定位，保留只读、焦点和两侧历史，固定后独立选择'
  );
  await done();
});
