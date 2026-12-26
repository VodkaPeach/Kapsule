const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const { chromium, webkit } = require('playwright');
const { ready, saved, reload, download, upload } = require('../foundation.cjs');
const url = pathToFileURL(path.resolve(__dirname, '../../index.html')).href;
function observe() {
  window.showSaveFilePicker = window.showOpenFilePicker = undefined;
  let ld;
  Object.defineProperty(window, 'LD', {
    get: () => ld,
    set(value) {
      ld = value;
      let modules;
      Object.defineProperty(ld, 'modules', {
        get: () => modules,
        set(v) {
          modules = v;
          v.push((editor) => {
            window.editor = editor;
          });
        }
      });
    }
  });
}
async function open(browser, settings = {}, location = url, context = null) {
  context ??= await browser.newContext({ viewport: { width: 1440, height: 900 }, ...settings });
  const page = await context.newPage();
  page.setDefaultTimeout(4500);
  const errors = [];
  page.on('pageerror', (err) => {
    console.error(err);
    errors.push(err);
  });
  await page.addInitScript(observe);
  await page.goto(location);
  await ready(page);
  await page.click('[data-area=level]');
  const cmd = (k, v, root = '') =>
    page
      .locator(root + ' [data-ld="' + k + '"]' + (v != null ? '[data-val="' + v + '"]' : '') + ':visible')
      .first()
      .click();
  const state = () => page.evaluate(() => K.projectView.get());
  const selected = () => page.evaluate(() => editor.picked(true));
  const sample = async (mode = 'merge') => {
    await cmd('sample');
    if (mode !== 'merge') await page.selectOption('#exchange [name=mode]', mode);
    await page.click('[data-io=apply]');
    await page.locator('#exchange').waitFor({ state: 'hidden' });
    await page.waitForFunction(() => editor.sc?.level);
  };
  const point = ([x, y]) =>
    page.evaluate(
      ([x, y]) => {
        const b = editor.board.getBoundingClientRect(),
          p = editor.camera().screen([x, y]);
        return [b.left + p[0], b.top + p[1]];
      },
      [x, y]
    );
  const click = async (p) => page.mouse.click(...(await point(p)));
  const drag = async (p, q, steps = 6) => {
    await page.mouse.move(...p);
    await page.mouse.down();
    await page.mouse.move(...q, { steps });
    await page.mouse.up();
  };
  const field = async (selector, v) => {
    const el = page.locator(selector).first();
    await el.fill(String(v));
    await el.press('Tab');
  };
  const prop = (k, v) => field('#ld-right [data-bind=prop][data-key="' + k + '"]', v);
  const ok = () => page.locator('dialog[open]').last().locator('button[type=submit]').first().click();
  const done = async () => {
    assert.deepEqual(errors, []);
    await saved(page);
    await context.close();
  };
  return { page, context, cmd, state, selected, sample, point, click, drag, field, prop, ok, done, errors };
}
async function suite(fn) {
  const options = process.env.LD_CHROMIUM_BIN
    ? { executablePath: process.env.LD_CHROMIUM_BIN }
    : { channel: 'chrome' };
  const browser = process.env.LD_WEBKIT ? await webkit.launch() : await chromium.launch(options);
  try {
    await fn(browser);
  } finally {
    await browser.close();
  }
}
module.exports = { suite, open, observe, ready, saved, reload, download, upload, assert };
