const { chromium } = require('playwright');
const { open, download, errors, reload } = require('./foundation.cjs');
const { action, change, view, dialog } = require('./mapping.cjs');
const assert = require('node:assert/strict');
const pos = async (p) => p.locator('[data-node]').first().getAttribute('transform');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const p = await open(browser);
    await view(p, 'touch');
    await p.selectOption(change('addNode'), '道具栏');
    const initial = await pos(p);
    const original = await download(p);
    assert.equal(original.uiDesign.uiPlans.length, 1);
    dialog(p, '打捞');
    await p.selectOption(change('sceneCommand'), 'new');
    assert.equal(await p.inputValue(change('editScope')), 'scene');
    const current = await p.inputValue(change('scene'));
    await p.locator('.touch-scope button').filter({ hasText: '通用布局' }).click();
    assert.equal(await p.inputValue(change('editScope')), 'base');
    await p.selectOption(change('editScope'), 'scene');
    await p.selectOption(change('node'), original.controls.plans[0].nodes[0].id);
    await p.click(action('style'));
    await p.fill('dialog[open] [name=x]', '276');
    await p.click('dialog[open] [value=ok]');
    assert.match(await pos(p), /276/);
    const adjusted = await download(p);
    assert.deepEqual(adjusted.uiDesign.uiLayouts[0].values, { x: 276 });
    assert.equal(adjusted.uiDesign.gameScenes[0].links[0].sceneId, current);
    await p.click(action('toggleNode') + '[data-value=hidden]');
    assert.equal(await p.locator('[data-node]').count(), 0);
    await p.selectOption(change('scene'), '');
    assert.equal(await pos(p), initial);
    await reload(p);
    await view(p, 'touch');
    await p.selectOption(change('scene'), current);
    assert.equal(await p.locator('[data-node]').count(), 0);
    await p.selectOption(change('node'), original.controls.plans[0].nodes[0].id);
    await p.click(action('toggleNode') + '[data-value=hidden]');
    assert.match(await pos(p), /276/);
    assert.deepEqual(errors, []);
    console.log('PASS mapping scene edits isolate properties, with item bar visibility and reload');
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
