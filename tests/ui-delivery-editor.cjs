'use strict';
const assert = require('node:assert/strict'),
  fs = require('node:fs/promises');
const { chromium, webkit } = require('playwright');
const { open, errors, reload, saved } = require('./foundation.cjs');
const { example, D, key, submit, cmd } = require('./ui-system.cjs');
const { state, enter } = require('./ui-editor.cjs');
const { offline } = require('./ui-reader.cjs');
const panel = () => D + ' .ui-delivery';
const act = (k) => D + ' [data-deliver="' + k + '"]';
async function begin(p) {
  await p.click('#ui-views [data-ui="delivery"]');
  await p.waitForSelector(panel());
}
async function output(p, op = 'download') {
  const receive = p.waitForEvent('download');
  await submit(p, op);
  const download = await receive;
  const name = download.suggestedFilename(),
    data = await fs.readFile(await download.path());
  await p.waitForSelector(panel(), { state: 'detached' });
  return { name, data };
}
async function run(p, b) {
  await example(p);
  const src = await state(p),
    d = src.uiDesign;
  await begin(p);
  await p.fill(key('name'), '打捞确认');
  await p.selectOption(key('mode'), 'formal');
  await p.selectOption(key('gameRef'), { label: '探索' });
  await p.selectOption(key('device'), { label: '桌面 16:9' });
  await p.click(act('duplicate'));
  await p.selectOption(key('previewId'), { label: '背包打开时缺氧' });
  await p.click(act('up'));
  await p.click(act('down'));
  await p.fill(key('notes'), '背包和确认框下的缺氧提示');
  await submit(p, 'save');
  const settings = (await state(p)).uiDesign.uiDeliveries;
  assert.equal(settings.length, 1);
  const opt = settings[0];
  assert.equal(opt.mode, 'formal');
  assert.equal(opt.situations.length, 2);
  assert.equal(opt.situations[1].previewId, d.uiPreviews.find((t) => t.name === '背包打开时缺氧').id);
  assert.equal(opt.situations[1].deviceRef, d.uiDevices[0].id);
  await saved(p);
  await reload(p);
  await enter(p);
  await begin(p);
  await p.selectOption(key('saved'), { label: '打捞确认' });
  assert.equal(await p.inputValue(key('mode')), 'formal');
  assert.equal(await p.inputValue(key('notes')), opt.notes);
  await submit(p, 'review');
  await p.waitForSelector(D + ' .ui-delivery-report');
  await p.waitForSelector(D + ' .ui-delivery-art svg');
  assert.match(await p.innerText(panel()), /试听|未验证/);
  assert(!(await p.isEnabled(D + ' [value=download]')));
  await p.check(key('confirm'));
  const html = await output(p);
  assert.match(html.name, /打捞确认\.html$/);
  const stage = await offline(b, html.data.toString());
  assert.equal(await stage.locator('#scene option').count(), 2);
  await stage.selectOption('#scene', { index: 1 });
  await stage.waitForSelector('#stage [aria-label="氧气不足"]');
  await stage.close();
  await begin(p);
  await p.setViewportSize({ width: 375, height: 720 });
  await p.selectOption(key('format'), 'workspace');
  assert(
    await p.locator(key('format')).evaluate((el) => {
      const ctx = document.createElement('canvas').getContext('2d'),
        style = getComputedStyle(el);
      ctx.font = style.fontSize + ' ' + style.fontFamily;
      return (
        ctx.measureText(el.selectedOptions[0].text).width <=
        el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
      );
    })
  );
  await p.check(key('legacyImages'));
  await submit(p, 'review');
  await p.waitForSelector(D + ' .ui-delivery-report');
  const shared = await output(p);
  await p.setViewportSize({ width: 1400, height: 850 });
  const editable = JSON.parse(shared.data.toString());
  assert.equal(editable.uiDeliveries[0].legacyImages, false);
  assert.equal(editable.uiDeliveries[0].format, 'workspace');
  assert(editable.media.some((r) => r.data));
  await begin(p);
  assert(!(await p.isChecked(key('legacyImages'))));
  await p.selectOption(key('saved'), opt.id);
  await p.selectOption(key('format'), 'engine');
  await p.selectOption(key('layout'), 'resolved');
  await p.uncheck(key('embed'));
  await submit(p, 'review');
  await p.waitForSelector(D + ' .ui-delivery-report');
  await p.click(act('return'));
  assert.equal(await p.inputValue(key('layout')), 'resolved');
  await p.selectOption(key('mode'), 'draft');
  await submit(p, 'review');
  await p.waitForSelector(D + ' .ui-delivery-report');
  const out = await output(p),
    data = JSON.parse(out.data.toString());
  assert.match(out.name, /\.engine\.json$/);
  assert.equal(data.layout, 'resolved');
  assert(!out.data.toString().includes('base64,'));
  assert.deepEqual((await state(p)).uiDesign.uiDeliveries, settings);
  await p.setViewportSize({ width: 375, height: 720 });
  await p.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
  await begin(p);
  await p.selectOption(key('saved'), opt.id);
  await p.click(act('remove'));
  await p.click(act('duplicate'));
  assert(
    await p.evaluate(() =>
      Array.from(
        document.querySelectorAll(
          'dialog[open],dialog[open] .modal-body,dialog[open] .ui-delivery,dialog[open] footer'
        )
      ).every((el) => el.scrollWidth <= el.clientWidth + 2)
    )
  );
  await submit(p, 'review');
  await p.waitForSelector(D + ' .ui-delivery-report');
  assert(
    await p.evaluate(
      () =>
        document.querySelector('.ui-delivery').scrollWidth <=
        document.querySelector('.ui-delivery').clientWidth + 2
    )
  );
  await p.click(D + ' [data-cancel]');
  await p.waitForSelector(panel(), { state: 'detached' });
  await begin(p);
  await p.selectOption(key('saved'), opt.id);
  await p.click(act('delete'));
  await submit(p, 'delete');
  assert.equal((await state(p)).uiDesign.uiDeliveries.length, 0);
  await p.keyboard.press('Control+z');
  await p.waitForFunction(() => K.projectView.get().uiDesign.uiDeliveries.length === 1);
  assert.deepEqual(errors, []);
  console.log(
    'PASS explicit saved presets, add/remove/reorder, reopen and undo, formal preflight, downloaded HTML in offline context, expanded JSON and narrow dark mode'
  );
}
module.exports = { run, begin, act, output };
if (require.main === module)
  (async () => {
    const b = await (process.env.LD_WEBKIT ? webkit.launch() : chromium.launch({ channel: 'chrome' }));
    try {
      const p = await open(b);
      p.setDefaultTimeout(7500);
      await run(p, b);
    } finally {
      await b.close();
    }
  })().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
