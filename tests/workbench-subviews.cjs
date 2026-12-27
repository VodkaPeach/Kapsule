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
  const { p, cmd, form, pane, beside, focus, state, done } = await splitProject(browser);
  const start = await state();
  await activate(p, 'behavior');
  await cmd('splitMenu', null, '#sb-tabs');
  await form({ readonly: true, direction: 'right' });
  await p.locator('#sb-reference').waitFor();
  const before = await p.inputValue('#sb-reference [name=reference]');
  await beside('level');
  const b = pane('behavior');
  await b.locator('[data-inner="1"]').click();
  assert(await p.isHidden('#sb-primary'));
  assert(await p.isVisible('#sb-reference'));
  assert.equal(await p.inputValue('#sb-reference [name=reference]'), before);
  await p.click('#ia-max');
  await p.locator('#sb-primary').waitFor();
  assert(await p.isVisible('#sb-reference'));
  await p.click('#ia-max');
  await p.locator('#sb-primary').waitFor({ state: 'hidden' });
  await b.locator('[data-inner="0"]').click();
  assert.equal(await focus(), 'behavior');
  await p.click('#ia-close-split');
  assert((await p.isVisible('#sb-primary')) && (await p.isVisible('#sb-reference')));
  await cmd('closeSplit');
  await activate(p, 'economy');
  await p.selectOption('[name=ecDesk]', 'ecTables');
  await p.click('[data-lab=layout]');
  await p.click('[data-lab=split][data-id="2"]');
  await p.locator('.ec-pane[data-position="1"]').waitFor();
  await beside('level');
  await pane('economy').locator('[data-inner="1"]').click();
  assert(await p.isHidden('.ec-pane[data-position="0"]'));
  await p.selectOption('[data-lab-field=sideView]', 'ledger');
  assert.equal(await focus(), 'economy');
  await pane('economy').locator('[data-inner="0"]').click();
  await pane('economy').locator('[data-inner="1"]').click();
  assert.equal(await p.inputValue('[data-lab-field=sideView]'), 'ledger');
  await p.setViewportSize({ width: 390, height: 844 });
  await p.click('#ia-flip');
  await p.waitForFunction(() =>
    [...document.querySelectorAll('#level-tools label select')]
      .filter((e) => e.offsetWidth)
      .every((e) => e.offsetWidth >= 60)
  );
  assert(await p.locator('#level-tools').evaluate((e) => e.scrollWidth > e.clientWidth));
  await p.click('#ia-flip');
  assert.equal(await p.inputValue('[data-lab-field=sideView]'), 'ledger');
  assert.deepEqual(await state(), start);
  console.log(
    'PASS 分屏对照与数值并排视图按可用空间收成标签，最大化、窄屏互换和退出保留内部选择，关卡工具仍可读'
  );
  await done();
});
