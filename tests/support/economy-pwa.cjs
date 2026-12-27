'use strict';
const assert = require('node:assert/strict');
async function sample(p) {
  await p.selectOption('[name=ecDesk]', 'ecTables');
  await p.click('#economy-tools [data-lab=sample]');
  await p.click('[data-io=apply]');
  await p.waitForSelector('.ec-grid');
  await p.selectOption('[name=ecDesk]', 'flow');
}
async function offline(p, economy) {
  const choose = (key) => p.selectOption('[name=ecDesk]', key);
  await choose('ecTables');
  await p.click('[data-cell][data-r="2"][data-c="1"]');
  await p.fill('[data-ec-formula]', '1.4');
  await p.press('[data-ec-formula]', 'Enter');
  assert.equal(await p.textContent('[data-cell][data-r="2"][data-c="3"] .ec-cell-value'), '49');
  await choose('ecCurves');
  await p.fill('[data-lab-field=read-x]', '20');
  assert.match(await p.textContent('.ec-curve-values'), /1.4 倍/);
  await p.click('#btn-undo');
  assert.deepEqual(await p.evaluate(() => K.projectView.get().economy), economy);
  await choose('ecPlans');
  assert(await p.isVisible('.ec-pin'));
  await choose('workshop');
  await p.click('#economy-tools [data-lab=op-sample]');
  await p.click('[data-io=apply]');
  await p.waitForSelector('.ec-workshop');
  assert.match(await p.textContent('.ec-work-profit'), /135/);
  await p.selectOption('[data-lab-field=opGroup]', 'ecStores');
  assert.match(await p.textContent('.ec-workshop'), /本次成交 255 金币/);
  await p.click('#btn-undo');
  assert.deepEqual(await p.evaluate(() => K.projectView.get().economy), economy);
  await choose('flow');
  console.log('PASS offline operation sample upgrade, shared shop receipt and undo');
  console.log(
    'PASS offline cell, dependent formula, linked curve, plan and undo after installed PWA relaunch'
  );
}
module.exports = { sample, offline };
