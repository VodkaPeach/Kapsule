'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { open, errors, reload } = require('./foundation.cjs');
const { enter, choose, state, layer } = require('./ui-editor.cjs');
const click = (p, k) => p.click('#exchange [data-io="' + k + '"]');
const example = (k) => require('../docs/ai/examples/' + k + '.ui.json');
async function preview(p, file) {
  await p.click('#btn-io-menu');
  await p.click('[data-action=workspace-import]');
  await p.fill('#io-input', JSON.stringify(file));
  await click(p, 'check');
  if (await p.locator('#exchange [role=alert]').innerText())
    console.log((await p.locator('#exchange [role=alert]').innerText()).slice(0, 120));
}
async function apply(p) {
  await click(p, 'apply');
  await p.waitForSelector('#exchange', { state: 'hidden' });
}
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  try {
    const blank = await open(b);
    await enter(blank);
    await preview(blank, example('minimal'));
    await apply(blank);
    await blank.waitForSelector(layer('数字'));
    assert.equal((await state(blank)).controls, undefined);
    await blank.context().close();
    const p = await open(b);
    await enter(p);
    await preview(p, example('full'));
    await p.waitForSelector('#exchange [aria-label=导入后布局]');
    assert.match(await p.innerText('#exchange'), /此版本没有对应的画面/);
    assert(await p.isDisabled('#exchange [data-pair=overlay]'));
    assert.deepEqual((await state(p)).uiDesign.uiPlans, []);
    await apply(p);
    await choose(p, 'game', '打捞');
    assert.equal(await p.getAttribute(layer('地图'), 'data-w'), '100');
    await p.click('#btn-workspace');
    const full = JSON.parse(await p.inputValue('#exchange textarea'));
    assert.equal(full.workspace, 'ui');
    assert.equal(full.uiLayouts.length, 4);
    assert.equal(full.media.length, 1);
    await click(p, 'ai');
    let prompt = await p.inputValue('#exchange textarea');
    assert.deepEqual(JSON.parse(prompt.split('最小示例（标识仅作示范）')[1].trim()), example('minimal'));
    assert.match(prompt, /打捞场景增量示例/);
    assert(!prompt.includes(full.uiPlans[0].id));
    assert(!prompt.includes('data:image'));
    await p.check('#exchange [name=context]');
    prompt = await p.inputValue('#exchange textarea');
    const part = prompt.split('本次工程的标识和引用')[1];
    assert(part.includes(full.uiPlans[0].id) && !part.includes('data:image'));
    await click(p, 'close');
    await preview(p, example('delta'));
    await apply(p);
    await choose(p, 'game', '打捞');
    assert.equal(await p.getAttribute(layer('地图'), 'data-w'), '80');
    await p.click('#btn-undo');
    assert.equal(await p.getAttribute(layer('地图'), 'data-w'), '100');
    await p.click('#btn-redo');
    await reload(p);
    await enter(p);
    await choose(p, 'game', '打捞');
    assert.equal(await p.getAttribute(layer('地图'), 'data-w'), '80');
    assert.equal((await state(p)).exchange.records.length, 2);
    await preview(p, example('delta'));
    assert.match(await p.innerText('#exchange'), /内容已是最新/);
    await click(p, 'done');
    assert.deepEqual(errors, []);
    console.log('PASS UI browser preview, full and delta, opt-in AI IDs, undo, redo and reload');
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
