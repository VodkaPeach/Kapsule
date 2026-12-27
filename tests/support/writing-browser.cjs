'use strict';
const { chromium, webkit } = require('playwright');
const f = require('../foundation.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const sel = (action, k) => '[data-gw="' + action + '"]' + (k != null ? '[data-key="' + k + '"]' : '');
const viewName = '#writing-tools ';
const pop = '.gw-dialog[open]:not([inert]) ';
const book = (p) => p.evaluate(() => K.projectView.get().writing);
const official = (p, id, lang, variant) =>
  p.evaluate(([id, l, v]) => GW.index(K.projectView.get().writing).formal(id, l, v), [id, lang, variant]);
const fromJson = async (p, d, submit = true, opt = {}) => {
  await p.evaluate(([d, opt]) => WorkspaceIO.openData(d, opt), [d, opt]);
  if (submit) {
    await p.click('#exchange [data-io=apply]');
    await p.locator('#exchange').waitFor({ state: 'hidden' });
  }
};
const snapshot = async (p, name) => {
  if (process.env.GW_SCREENSHOTS) {
    await fs.mkdir(process.env.GW_SCREENSHOTS, { recursive: true });
    await p.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())))
    );
    await p.screenshot({ animations: 'disabled', path: process.env.GW_SCREENSHOTS + '/' + name + '.png' });
  }
};
const action = (p, key, id, scope = '#writing-area ') =>
  p
    .locator(scope + sel(key, id))
    .first()
    .click();
const form = (p, key, id) => action(p, key, id, pop);
const field = (p, name) => p.locator(pop + '[name=' + name + ']').first();
const view = (p, name) => action(p, 'view', name, viewName);
const confirm = async (p, name = '沈清') => {
  await field(p, 'by').fill(name);
  await form(p, 'submit');
  await p.locator('.gw-dialog[open]').waitFor({ state: 'hidden' });
};
function browserTest(test) {
  (async () => {
    const browser = await (process.env.LD_WEBKIT ? webkit.launch() : chromium.launch({ channel: 'chrome' }));
    let p;
    try {
      p = await f.open(browser);
      await f.activate(p, 'writing');
      await test(p, browser);
      assert.deepEqual(f.errors, []);
    } catch (e) {
      if (p) {
        await snapshot(p, 'failed');
        console.error(
          (
            await p
              .locator('dialog[open],#writing-stage')
              .allInnerTexts()
              .catch(() => [])
          )
            .join('\n')
            .slice(-580)
        );
      }
      throw e;
    } finally {
      await browser.close();
    }
  })().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
}
module.exports = {
  ...f,
  sel,
  pop,
  book,
  official,
  fromJson,
  snapshot,
  form,
  field,
  view,
  confirm,
  browserTest,
  assert,
  action
};
