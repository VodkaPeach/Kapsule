'use strict';
const { splitProject, suite, assert, activate, edit } = require('./support/split.cjs');
suite(async (browser) => {
  const { p, pane, beside, state, done, focus } = await splitProject(browser, {
    viewport: { width: 2350, height: 1000 }
  });
  const { fromJson, view, confirm, book } = require('./support/writing-browser.cjs');
  await activate(p, 'writing');
  await fromJson(p, require('../docs/ai/examples/full.writing.json'));
  await view(p, 'review');
  await p.waitForSelector('#writing-stage .gw-paper [data-gw=approve]:enabled');
  const before = await book(p);
  await beside('graph');
  const fish = (await state()).items.find((i) => i.title === '巡游鱼');
  await p.click(`.pool-capsule[data-item-id="${fish.id}"]`);
  await edit(p, '#cap-title', '夜游鱼');
  await pane('graph').focus();
  assert.equal(await focus(), 'graph');
  await p.keyboard.press('Control+Enter');
  assert.equal(await p.locator('dialog[open]').count(), 0, '画布侧快捷键不得打开文案审核');
  const lock = pane('writing').locator('[data-panel=lock]');
  await lock.click();
  await pane('writing').focus();
  await p.keyboard.press('Control+Enter');
  assert.equal(await p.locator('dialog[open]').count(), 0, '只读时禁止进入批准操作');
  const approve = p.locator('#writing-stage .gw-paper [data-gw=approve]').first();
  assert(await approve.isDisabled(), '只读侧的批准按钮须明确禁用');
  await approve.evaluate((b) => b.click());
  assert.equal(await p.locator('dialog[open]').count(), 0);
  assert.match(await p.innerText('#writing-foot'), /只读参考/);
  for (const [width, height] of [
    [390, 844],
    [320, 568]
  ]) {
    await p.setViewportSize({ width, height });
    await p.waitForFunction(() => {
      const nav = document.querySelector('#writing-tools').getBoundingClientRect();
      const tab = document.querySelector('#writing-tools [aria-pressed=true]').getBoundingClientRect();
      return tab.left >= nav.left - 1 && tab.right <= nav.right + 1;
    });
    assert(
      await p.locator('#writing-actions [name=search]').evaluate((el) => {
        const search = el.getBoundingClientRect(),
          toolbar = document.getElementById('writing-actions').getBoundingClientRect();
        return search.top >= toolbar.top && search.bottom <= toolbar.bottom;
      }),
      '只读审核台的搜索框应在首屏完整可见'
    );
    const bar = p.locator('#writing-stage .gw-decisions');
    assert.equal(await bar.evaluate((el) => getComputedStyle(el).position), 'static');
  }
  await p.selectOption('#writing-actions [name=review-status]', { index: 1 });
  assert.equal(await p.locator('#writing-actions [name=review-status]').evaluate((el) => el.selectedIndex), 1);
  await p.selectOption('#writing-actions [name=review-status]', { index: 0 });
  await p.setViewportSize({ width: 2350, height: 1000 });
  await view(p, 'library');
  await p.fill('#writing-actions [name=search]', '低氧');
  await p.waitForSelector('#writing-stage tr[data-key=oxygen]');
  assert.deepEqual(await book(p), before);
  await view(p, 'review');
  await lock.click();
  assert(await approve.isEnabled());
  await pane('writing').focus();
  await p.keyboard.press('Control+Enter');
  await p.locator('.gw-dialog[open]').waitFor();
  assert.deepEqual(await book(p), before);
  await confirm(p);
  const approved = await book(p);
  assert.equal(approved.decisions.length, before.decisions.length + 1);
  await p.click('#btn-undo');
  assert.equal((await state()).items.find((i) => i.id === fish.id).title, fish.title);
  assert.deepEqual(await book(p), approved);
  await p.click('#btn-redo');
  assert.equal((await state()).items.find((i) => i.id === fish.id).title, '夜游鱼');
  assert.deepEqual(await book(p), approved);
  await done();
  console.log('PASS 审核快捷键只响应可写焦点侧，保留人工确认，撤销相邻的胶囊编辑不撤回审核');
});
