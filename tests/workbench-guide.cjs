'use strict';
const { splitProject, suite, assert, activate } = require('./support/split.cjs');
suite(async (browser) => {
  const { p, pane, beside, state, focus, done } = await splitProject(browser, {
    viewport: { width: 1460, height: 920 }
  });
  await activate(p, 'level');
  await beside('behavior');
  const start = await state();
  const guide = p.locator('#guide');
  await pane('level').locator('[data-panel=right]').focus();
  const composing = async (flag) =>
    p.evaluate((flag) => {
      const event = new KeyboardEvent('keydown', {
        key: '?',
        shiftKey: true,
        code: 'Slash',
        isComposing: flag,
        bubbles: true,
        cancelable: true
      });
      if (!flag) Object.defineProperty(event, 'keyCode', { value: 229 });
      document.activeElement.dispatchEvent(event);
    }, flag);
  for (const flag of [true, false]) {
    await composing(flag);
    assert(await guide.isHidden(), '中文输入期间不能打开指南');
  }
  await p.keyboard.press('Shift+/');
  await pane('level').locator('#guide').waitFor();
  assert.equal(await p.getAttribute('#guide [data-guide=level]', 'aria-pressed'), 'true');
  await p.fill('#guide-search', '并排');
  for (const word of ['在另一侧打开', '单向联动', '只读', '工程撤销', '重跑', '保存布局'])
    assert((await p.innerText('#guide-results')).includes(word), word);
  assert.equal(
    await p.locator('#guide-results [data-guide-link=navigate]').first().innerText(),
    '打开工作区导航器'
  );
  await p.keyboard.press('Escape');
  assert.equal(await p.inputValue('#guide-search'), '');
  await pane('behavior').locator('.ia-object').click();
  await pane('behavior').locator('#guide').waitFor();
  assert.equal(await p.getAttribute('#guide [data-guide=behavior]', 'aria-pressed'), 'true');
  await p.click('#guide-side');
  assert.equal(await guide.getAttribute('data-side'), 'left');
  await p.click('#guide-close');
  assert.equal(await focus(), 'behavior');
  await p.click('#ia-layout');
  await p.keyboard.press('Escape');
  assert.equal(await focus(), 'behavior');
  await p.click('#ia-project');
  await p.keyboard.press('Escape');
  assert.equal(await focus(), 'behavior');
  await p.setViewportSize({ width: 390, height: 844 });
  await p.click('#ia-flip');
  await p.click('#btn-guide');
  await pane('level').locator('#guide').waitFor();
  assert(await guide.evaluate((el) => el.getBoundingClientRect().width <= innerWidth));
  await p.click('#guide-close');
  assert.equal(await focus(), 'level');
  assert.deepEqual(await state(), start);
  await done();
  console.log('PASS Guide 随焦点侧切换，搜索并排操作，输入法组合与公共面板不改变原选区');
});
