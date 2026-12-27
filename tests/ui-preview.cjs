'use strict';
const assert = require('node:assert/strict');
const { chromium, webkit } = require('playwright');
const { open, errors, reload, upload } = require('./foundation.cjs');
const { enter, layer, tool, field, edit, choose, state } = require('./ui-editor.cjs');
const { example, cmd, D, key, submit } = require('./ui-system.cjs');
const eye = '#ui-views [data-id=preview]',
  canvas = '#ui-views [data-id=canvas]';
async function standalone(p) {
  await example(p);
  await p.click(layer('氧气条'));
  const data = await state(p);
  await p.click(eye);
  const change = async (v) => {
    await p.fill('#ui-percent', String(v));
    await p.press('#ui-percent', 'Enter');
  };
  await change(14);
  assert.match(await p.innerText('#ui-right'), /危险/);
  await change(16);
  assert.match(await p.innerText('#ui-right'), /危险/);
  await change(20);
  assert.doesNotMatch(await p.innerText('#ui-right'), /危险/);
  await change(5);
  assert.match(await p.locator(layer('氧气条')).textContent(), /6\/120/);
  const original = await state(p);
  assert.deepEqual(original.uiDesign, data.uiDesign);
  assert.deepEqual(original.controls, data.controls);
  await cmd(p, 'savePreview');
  await p.fill(key('name'), '背包试排');
  await submit(p);
  await p.click(canvas);
  assert.equal(await p.inputValue(field('sample')), '85/120');
  assert.equal(await p.locator('#ui-outlines [data-ring]').count(), 1);
  await p.click(eye);
  await choose(p, 'previewId', '背包试排');
  assert.match(await p.locator(layer('氧气条')).textContent(), /6\/120/);
  await p.click(canvas);
  await cmd(p, 'addState');
  await p.fill(key('name'), '待充电');
  await p.selectOption(key('when-0-key'), 'flag');
  await p.fill(key('when-0-value'), '冷却');
  await submit(p);
  await p.click(eye);
  await cmd(p, 'previewFlags');
  await p.check(D + ' [value="冷却"]');
  await submit(p);
  assert.match(await p.innerText('#ui-right'), /待充电/);
  await reload(p);
  await enter(p);
  await p.click(layer('氧气条'));
  await p.click(eye);
  await choose(p, 'previewId', '背包试排');
  assert.equal(await p.inputValue('#ui-percent'), '5');
  console.log(
    'PASS independent preview, hysteresis, one saved condition, flag editor, canvas selection, reopen'
  );
}
async function reading(p) {
  const project = await p.evaluate(() => {
    const d = EC.ship(),
      s = structuredClone(K.projectView.get());
    s.items = d.items;
    for (const k of EC.collections) s.economy[k] = d[k];
    return KapsuleProjects.normalize(s);
  });
  await upload(p, project);
  await enter(p);
  await p.click('#ui-empty [data-id="血条"]');
  await cmd(p, 'displayEdit');
  await p.selectOption(key('current-source'), { label: '持有量 · 沉船打捞 / 随身氧气瓶' });
  await p.selectOption(key('max-source'), { label: '容量 · 沉船打捞 / 随身氧气瓶' });
  await p.selectOption(key('kind'), 'percent');
  await p.fill(key('precision'), '2');
  await submit(p);
  assert.match(await p.locator(layer('血条')).textContent(), /66.67%/);
  await p.click(eye);
  await cmd(p, 'trial');
  await p.selectOption(key('modelId'), { label: '沉船打捞' });
  await p.selectOption(key('step'), { label: '3 · 潜水耗氧' });
  await submit(p);
  assert.match(await p.locator(layer('血条')).textContent(), /70.83%/);
  const trial = await state(p);
  assert.deepEqual(trial.economy, project.economy);
  await p.click(canvas);
  assert.match(await p.locator(layer('血条')).textContent(), /66.67%/);
  console.log('PASS choose real oxygen stock, read event 3 and return without writing simulation');
}
(async () => {
  const b = await (process.env.LD_WEBKIT ? webkit.launch() : chromium.launch({ channel: 'chrome' }));
  try {
    await standalone(await open(b));
    await reading(await open(b));
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
