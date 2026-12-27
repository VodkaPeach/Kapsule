const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { open, errors } = require('./foundation.cjs');
const { plan, drag } = require('./touch.cjs');

async function guide(p) {
  const active = () => p.getAttribute('#guide-sections [aria-pressed=true]', 'data-guide');
  const search = async (term) => {
    await p.fill('#guide-search', term);
    return p.textContent('#guide-results');
  };
  await p.focus('#board-title-input');
  await p.keyboard.press('Shift+/');
  assert(await p.isHidden('#guide'));
  await p.keyboard.press('Tab');
  await p.click('#btn-settings');
  await p.keyboard.press('Shift+/');
  assert(await p.isHidden('#guide'));
  await p.keyboard.press('Escape');
  await p.keyboard.press('Shift+/');
  assert.equal(await active(), 'graph');
  await p.keyboard.press('?');
  assert(await p.isHidden('#guide'));
  await p.click('#btn-guide');
  assert.match(await search('Ctrl+Shift+Z'), /重做/);
  assert.match(await search('⌘⇧S'), /另存为/);
  assert.match(await search('alt+shift'), /从中心等比例/);
  assert.match(await search('触屏 缩放'), /保持原宽高比/);
  assert.match(await search('等比缩放'), /拖角/);
  assert.match(await search('Backspace'), /移除所选/);
  assert.match(await search('组合键'), /组合输入/);
  assert.match(await search('这个操作不存在'), /没有找到/);
  await p.keyboard.press('Escape');
  assert.equal(await active(), 'graph');
  await p.keyboard.press('Escape');
  assert(await p.isHidden('#guide'));
  console.log('PASS Guide shortcut, focus isolation, modifier aliases and cross-category search');

  await p.click('#btn-guide');
  await p.click('[data-area=mapping]');
  assert.equal(await active(), 'mapping');
  await p.click('[data-view=touch]');
  assert.equal(await active(), 'touch');
  await p.selectOption('[data-change=addNode]', '矩形');
  await p.click('#guide-side');
  assert(await p.isVisible('#resource-detail'));
  assert(await p.isHidden('#mapping-area .sidebar-left'));
  await search('等比例');
  const read = async () => (await plan(p)).nodes[0];
  const before = await read();
  await p.keyboard.down('Shift');
  await drag(p, '[data-resize="1,1"]', 45, 8);
  await p.keyboard.up('Shift');
  const after = await read();
  assert(after.w > before.w && Math.abs(after.w / after.h - 3) < 1e-5);
  assert.equal(await p.inputValue('#guide-search'), '等比例');
  await p.click('#guide-close');
  assert(await p.isVisible('#mapping-area .sidebar-left'));
  assert(await p.isVisible('[data-resize]'));
  await p.click('#btn-undo');
  assert.deepEqual(await read(), before);
  await p.click('#btn-guide');
  await p.fill('#guide-search', '位置');
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('Escape');
  await p.keyboard.press('Escape');
  assert(await p.isVisible('[data-resize]'));
  assert.deepEqual(await read(), before);
  assert(await p.isEnabled('#btn-redo'));
  console.log('PASS contextual guide, live resize, selection and undo preserved while switching sides');

  await p.click('#btn-settings');
  await p.selectOption('#theme', 'dark');
  await p.keyboard.press('Escape');
  await p.setViewportSize({ width: 390, height: 750 });
  await p.click('#btn-guide');
  assert(await p.isHidden('#guide-side'));
  for (const id of ['common', 'mapping', 'ui', 'graph', 'cycle', 'touch']) {
    await p.click('[data-guide=' + id + ']');
    assert.equal(await active(), id);
    assert(await p.locator('#guide-results').evaluate((el) => el.scrollWidth <= el.clientWidth));
  }
  await p.click('#btn-toggle-inspector');
  assert(await p.isHidden('#guide'));
  assert(await p.isVisible('#resource-detail'));
  console.log('PASS narrow dark Guide, UI and mapping sections and inspector handoff');
}
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  try {
    await guide(await open(b));
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
