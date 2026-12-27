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
  const { p, pane, beside, focus, state, done } = await splitProject(browser, {
    viewport: { width: 2420, height: 1010 }
  });
  const lock = async (id) => {
    const b = pane(id).locator('[data-panel=lock]');
    await b.click();
    assert.equal(await focus(), id);
    assert.equal(await b.getAttribute('aria-pressed'), 'true');
  };
  await activate(p, 'graph');
  await beside('progression');
  const before = await state();
  await lock('progression');
  await p.selectOption('#progression-tools [data-field=graph]', { label: '沉船区域解锁' });
  await p.locator('.pg-node[aria-label=开放货舱探索]').waitFor();
  await p.selectOption('#progression-tools [data-field=graph]', { label: '装备科技树' });
  await p.locator('.pg-node[aria-label=获得切割器]').click();
  const title = p.locator('#pg-right [data-field=name]');
  await title.click();
  await p.keyboard.press('ControlOrMeta+a');
  await p.keyboard.type('blocked!');
  await p.keyboard.press('Tab');
  assert.equal(await title.inputValue(), '获得切割器');
  await activate(p, 'cycle');
  await lock('cycle');
  await p.click('#cycle-tools [data-cmd=add]');
  assert.deepEqual((await state()).cycle, before.cycle);
  await activate(p, 'economy');
  await lock('economy');
  await p.click('#ec-bar [data-ec=view][data-id=values]');
  await p.locator('#ec-content button').filter({ hasText: '回收率' }).first().click();
  await p.click('#ec-right [name=name]');
  await p.keyboard.press('ControlOrMeta+a');
  await p.keyboard.type('blocked!');
  await p.keyboard.press('Tab');
  assert.deepEqual((await state()).economy, before.economy);
  await activate(p, 'mapping');
  await lock('mapping');
  await p.click('#mapping-tools [data-view=touch]');
  await p.selectOption('[data-change=addNode]', '矩形');
  assert.deepEqual((await state()).controls, before.controls);
  await activate(p, 'ui');
  await lock('ui');
  await p.click('#ui-stage [data-ui=example]');
  assert.deepEqual(await state(), before);
  await done();
  console.log('PASS 只读可切换成长图、选择和浏览定义，保护成长、环路、数值、触屏控件和界面内容');
});
