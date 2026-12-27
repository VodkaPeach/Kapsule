const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { suite, assert, ready, saved, reload, upload, download } = require('./level.cjs');
async function open(browser, settings = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...settings });
  const page = await context.newPage();
  page.setDefaultTimeout(4500);
  const errors = [];
  page.on('pageerror', (err) => {
    errors.push(err);
    console.error(err);
  });
  await page.addInitScript(() => {
    window.showSaveFilePicker = window.showOpenFilePicker = undefined;
  });
  await page.goto(pathToFileURL(path.resolve(__dirname, '../../index.html')).href);
  await ready(page);
  const activate = async () => {
    await require('../foundation.cjs').activate(page, 'progression');
    await page.waitForSelector('#pg-board');
  };
  await activate();
  const state = () => page.evaluate(() => K.projectView.get());
  const at = (key, v, root = '') =>
    page
      .locator(
        root + ' [data-pg="' + key + '"]' + (v === undefined ? '' : '[data-value="' + v + '"]') + ':visible'
      )
      .first();
  const cmd = (key, v, root) => at(key, v, root).click();
  const node = (name) => page.locator('.pg-node[aria-label="' + name + '"]');
  const cap = (name) => page.locator('#pg-left [data-cap]').filter({ hasText: name }).first();
  const field = async (sel, v) => {
    const el = page.locator(sel).first();
    await el.fill(String(v));
    await el.press('Tab');
  };
  const form = () => page.locator('dialog[open] form').last();
  const ok = () => form().locator('button[type=submit]').first().click();
  const cancel = () => form().locator('[data-cancel]').first().click();
  const apply = async () => {
    const apply = page.locator('#exchange [data-io=apply]');
    await apply.waitFor();
    if (await apply.isDisabled()) throw Error(await page.innerText('#exchange'));
    await apply.click();
    await page.waitForSelector('#exchange', { state: 'hidden' });
  };
  const sample = async () => {
    await cmd('sample');
    await apply();
    await page.waitForSelector('.pg-node');
  };
  const point = async (selector, x = 0.5, y = 0.5) => {
    const el = typeof selector === 'string' ? page.locator(selector) : selector;
    await el.waitFor();
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    );
    const box = await el.boundingBox();
    return [box.x + x * box.width, box.y + y * box.height];
  };
  const drag = async (p, q) => {
    await page.mouse.move(...p);
    await page.mouse.down();
    await page.mouse.move(...q, { steps: 9 });
    await page.mouse.up();
  };
  const close = async () => {
    await saved(page);
    assert.deepEqual(errors, []);
    await context.close();
  };
  return {
    page,
    context,
    activate,
    state,
    at,
    cmd,
    node,
    cap,
    field,
    form,
    ok,
    cancel,
    apply,
    sample,
    point,
    drag,
    close
  };
}
module.exports = { open, suite, assert, saved, reload, upload, download };
