'use strict';
const { splitProject, suite, assert, activate, edit } = require('./support/split.cjs');
suite(async (browser) => {
  const { p, beside, state, pane, focus, done } = await splitProject(browser, {
    viewport: { width: 2510, height: 1080 }
  });
  await activate(p, 'ui');
  await p.click('#ui-empty [data-ui=example]');
  await p.selectOption('[data-ui-setting=game]', { label: '通用' });
  await p.click('#ui-views [data-id=flow]');
  await p.click('#ui-actions [data-ui=walk]');
  await beside('graph');
  await p.click('#ui-board [aria-label="背包按钮"]');
  const selected = p.locator('#ui-board [data-focused]');
  assert.equal(await selected.getAttribute('aria-label'), '补氧瓶');
  const play = p.locator('#ui-workbench [data-ui=walkPlay]');
  await play.click();
  await p.waitForFunction(
    () => Number(document.querySelector('#ui-workbench')?.innerText.match(/([\d.]+) 秒/)?.[1]) > 0
  );
  const item = (await state()).items.findLast((x) => x.title === '氧气');
  const card = p.locator(`.pool-capsule[data-item-id="${item.id}"]`);
  await card.click();
  assert.equal(await focus(), 'graph');
  await p.keyboard.press('ArrowRight');
  assert.equal(await selected.getAttribute('aria-label'), '补氧瓶');
  await edit(p, '#cap-title', '金属氧气瓶');
  const latest = p.locator('#ui-workbench [data-ui=walkLatest]');
  await latest.waitFor();
  assert.match(await play.innerText(), /暂停/);
  await pane('graph').locator('[data-panel=use]').click();
  assert.equal(await p.locator('dialog[open]').count(), 0);
  assert.equal(await selected.getAttribute('aria-label'), '补氧瓶');
  await p.click('#btn-undo');
  await latest.waitFor({ state: 'hidden' });
  await p.click('#btn-redo');
  await latest.waitFor();
  p.once('dialog', (d) => d.accept());
  await latest.click();
  await latest.waitFor({ state: 'hidden' });
  assert.match(await play.innerText(), /播放/);
  assert.match(await p.innerText('#ui-workbench'), /0.00 秒/);
  assert.equal((await state()).items.find((x) => x.id === item.id).title, '金属氧气瓶');
  await done();
  console.log('PASS 界面走查只接收焦点侧按键，拒绝放置，保留原版本，可按新设计重跑');
});
