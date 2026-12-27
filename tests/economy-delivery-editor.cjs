'use strict';
const { chromium, webkit } = require('playwright'),
  fs = require('node:fs/promises'),
  assert = require('node:assert/strict');
const { open, errors, reload } = require('./foundation.cjs'),
  { act, shot, design } = require('./economy-batch-editor.cjs');
const tab = (p, key) => p.click('#ec-bar ' + shot('delivery-tab', key));
const control = (key) => '[data-lab-field=deliverySetting][data-key="' + key + '"]';
const format = (p, key) => p.selectOption(control('format'), key);
const pick = (p, id) => p.selectOption('#economy-tools [data-lab-field=deliveryChoose]', id);
const text = (p) => p.innerText('#ec-content');
async function sample(p) {
  await p.click('[data-area=economy]');
  await p.selectOption('[name=ecDesk]', 'delivery');
  await p.click('#economy-tools [data-lab=delivery-example]');
  await p.click('[data-io=apply]');
  await p.waitForSelector('.ec-delivery-scope');
}
async function download(p, key = 'delivery-download') {
  const [download] = await Promise.all([p.waitForEvent('download', { timeout: 12000 }), act(p, key)]);
  assert.equal(await download.failure(), null);
  const result = { name: download.suggestedFilename(), data: await fs.readFile(await download.path()) };
  await download.delete();
  return result;
}
async function check(p) {
  await sample(p);
  const initial = await design(p),
    [cfg, book] = initial.ecDeliveries;
  assert.equal(await p.inputValue(control('format')), 'engine');
  assert.match(await text(p), /逐件取整/);
  assert.match(await text(p), /整笔取整/);
  assert.match(await text(p), /随附|独立/);
  await tab(p, 'preview');
  assert.match(await text(p), /27金币/);
  assert.match(await text(p), /28金币/);
  assert.match(await text(p), /28\.05/);
  const file = await download(p);
  assert.equal(file.name, cfg.name + '.economy.engine.json');
  const engine = JSON.parse(file.data);
  assert.equal(engine.config.ecModels.length, 2);
  await tab(p, 'scope');
  await format(p, 'md');
  await p.fill(control('name'), '一笔与三件');
  await p.press(control('name'), 'Tab');
  await act(p, 'delivery-save-as');
  const after = await design(p);
  assert.equal(after.ecDeliveries.length, 3);
  assert.equal(after.ecDeliveries[2].format, 'md');
  assert.equal(after.ecDeliveries[2].name, '一笔与三件');
  assert.equal(after.ecDeliveries[0].format, 'engine');
  await p.click('#btn-undo');
  assert.deepEqual(await design(p), initial);
  await p.click('#btn-redo');
  assert.deepEqual(await design(p), after);
  await reload(p);
  assert(await p.isVisible('#economy-area'));
  await p.selectOption('[name=ecDesk]', 'delivery');
  await pick(p, after.ecDeliveries[2].id);
  assert.match((await download(p)).data.toString(), /28金币/);
  await pick(p, book.id);
  assert.equal(await p.inputValue(control('format')), 'html');
  await tab(p, 'preview');
  await p.locator('.ec-delivery-reader').locator('[data-view=replay]').click();
  const replay = p.locator('.ec-delivery-reader');
  await replay.locator('#frame').waitFor();
  await replay.locator('#replay').selectOption('6');
  await replay.locator('[type=range]').press('End');
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForSelector('.ec-delivery-title .ec-mobile');
  assert.match(await replay.locator('#frame').innerText({ timeout: 1300 }), /28金币/);
  await p.setViewportSize({ width: 1400, height: 850 });
  await p.waitForSelector('.ec-delivery-title .ec-mobile', { state: 'hidden' });
  assert.match(await replay.locator('#frame').innerText({ timeout: 1300 }), /28金币/);
  console.log(
    'PASS saved settings, real downloads, 27/28 comparison, undo, redo, reload and interactive report'
  );
}
module.exports = { sample, download, tab, format, control, pick, act, design, text };
if (require.main === module)
  (async () => {
    const b = await (process.env.LD_WEBKIT ? webkit : chromium).launch(
      process.env.LD_WEBKIT ? {} : { channel: 'chrome' }
    );
    try {
      await check(await open(b));
      assert.deepEqual(errors, []);
    } finally {
      await b.close();
    }
  })().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
