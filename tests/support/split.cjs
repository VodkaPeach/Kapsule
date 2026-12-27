'use strict';
const { open, suite, assert, upload, reload, saved, download } = require('./behavior.cjs');
const { mixed } = require('./workbench.cjs');
const { activate, edit, ready } = require('../foundation.cjs');
async function splitProject(browser, opts = {}, sample = mixed()) {
  const ctx = await open(browser, opts),
    { p } = ctx;
  await upload(p, sample);
  await p.getByText(/已打开工程文件/).waitFor();
  const focus = () => p.locator('[data-area][aria-pressed=true]').getAttribute('data-area');
  const pair = () =>
    p.locator('#ia-split > [data-pane]').evaluateAll((panes) => panes.map((el) => el.dataset.pane));
  const pane = (id) => p.locator('[data-pane="' + id + '"]');
  const beside = async (id) => {
    await p.click('#ia-search');
    await p.click('[data-beside="' + id + '"]');
    await p.waitForSelector('#' + id + '-area:not([hidden])');
  };
  return { ...ctx, focus, pane, pair, beside };
}
module.exports = { splitProject, suite, assert, upload, reload, ready, saved, download, activate, edit, mixed };
