'use strict';
const assert = require('node:assert/strict');
async function sample(p) {
  await p.selectOption('[name=ecDesk]', 'ecTables');
  await p.click('#economy-tools [data-lab=sample]');
  await p.click('[data-io=apply]');
  await p.waitForSelector('.ec-grid');
  const design = await p.evaluate(() => K.projectView.get().economy);
  await p.selectOption('[name=ecDesk]', 'simulation');
  await p.click('#economy-tools [data-lab=sim-example]');
  await p.click('[data-io=apply]');
  await p.click('#economy-tools [data-lab=sim-run]');
  await p.waitForSelector('.ec-sim-session');
  await p.evaluate(async () => {
    const s = K.projectView.get();
    await EC.tasks.submit('offline-economy', 'experiments', s, {
      name: '跨重启重算',
      scenarioId: s.economy.ecScenarios[0].id,
      runs: 400,
      rounds: 4,
      store: 'summary'
    });
  });
  await p.evaluate(async () => {
    const item = (await EC.tasks.history('offline-economy'))[0];
    if (item.state === 'running' && !item.done)
      await new Promise((resolve, reject) => {
        const stop = EC.tasks.listen((r) => {
          if (r.id !== item.id) return;
          if (r.done > 0) {
            stop();
            resolve();
          } else if (r.state === 'failed') {
            stop();
            reject(Error(r.reason));
          }
        });
      });
    await EC.tasks.control(item.id, 'pause');
  });
  await p.click('[data-lab=sim-save]');
  await p.fill('#ec-right [name=title]', '断网回看六局');
  await p.click('[data-lab-form=simSave] [type=submit]');
  await p.waitForSelector('[data-lab-form=simSave]', { state: 'hidden' });
  await p.click('#btn-undo');
  assert.deepEqual(await p.evaluate(() => K.projectView.get().economy), design);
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
  await choose('simulation');
  await p.click('#ec-bar [data-id=records]');
  await p.click('[data-lab=sim-resume]');
  await p.waitForSelector('.ec-sim-session');
  assert.match(await p.innerText('.ec-sim-session'), /1820 金币/);
  assert.match(await p.innerText('.ec-sim-tick'), /第 6 \/ 6/);
  assert.deepEqual(await p.evaluate(() => K.projectView.get().economy), economy);
  const output = await p.evaluate(async () => {
    const item = (await EC.tasks.history('offline-economy'))[0];
    const ready = new Promise((resolve, reject) => {
      const stop = EC.tasks.listen((r) => {
        if (r.id !== item.id) return;
        if (r.state === 'failed') {
          stop();
          reject(Error(r.reason));
        }
        if (r.state === 'done') {
          stop();
          resolve(r);
        }
      });
    });
    await EC.tasks.control(item.id, 'resume');
    const end = await ready;
    const { rows } = await EC.tasks.read(item.id);
    return { method: end.method, rounds: end.totals.rounds, count: rows.length };
  });
  assert.deepEqual(output, { method: 'worker', rounds: 1600, count: 400 });
  assert.deepEqual(await p.evaluate(() => K.projectView.get().economy), economy);
  console.log(
    'PASS offline worker resumes a saved queue on installed PWA after the source design was undone'
  );
  console.log('PASS simulator checkpoint restores original seed, model and wallet after offline relaunch');
  await choose('studies');
  await p.click('#economy-tools [data-lab=study-example]');
  await p.click('[data-io=apply]');
  await p.click('#ec-content [data-lab=study-run]');
  await p.waitForSelector('.ec-study-results');
  assert.match(await p.innerText('.ec-study-results'), /84%/);
  await p.click('.ec-study-proof [data-lab=study-pick-row]');
  await p.click('.ec-study-compare [data-lab=study-request]');
  await p.click('[data-lab-form=requestSave] [type=submit]');
  await p.click('[data-lab=request-sample]');
  await p.click('[data-lab=request-trial]');
  await p.waitForSelector('.ec-request-verdict[data-status=passed]');
  assert.match(await p.innerText('.ec-request-verdict'), /152/);
  await p.click('#ec-bar [data-id=queue]');
  assert.equal((await p.innerText('#ec-content')).match(/后台线程/g)?.length, 2);
  await p.click('#btn-undo');
  assert.deepEqual(await p.evaluate(() => K.projectView.get().economy), economy);
  console.log('PASS offline PWA uses workers for search and paired trial, then undoes just the sample');
  await choose('delivery');
  await p.click('#economy-tools [data-lab=delivery-example]');
  await p.click('[data-io=apply]');
  await p.click('#ec-bar [data-id=preview]');
  const cases = await p.innerText('.ec-delivery-cases');
  assert.match(cases, /27金币/);
  assert.match(cases, /28金币/);
  const [download] = await Promise.all([
    p.waitForEvent('download'),
    p.click('#ec-content [data-lab=delivery-download]')
  ]);
  const file = JSON.parse(await require('node:fs/promises').readFile(await download.path()));
  assert.equal(file.verification.cases.length, 2);
  await download.delete();
  await p.selectOption('[data-lab-field=deliverySetting][data-key=format]', 'html');
  const frame = p.locator('.ec-delivery-reader');
  await frame.locator('[data-view=replay]').click();
  await frame.locator('#replay').selectOption('1');
  await frame.locator('[type=range]').press('End');
  assert.match(await frame.locator('#frame').innerText(), /28金币/);
  await p.click('#btn-undo');
  assert.deepEqual(await p.evaluate(() => K.projectView.get().economy), economy);
  console.log('PASS offline PWA engine JSON, 27/28 receipts, interactive delivery report, undo');
  await choose('flow');
  console.log('PASS offline operation sample upgrade, shared shop receipt and undo');
  console.log(
    'PASS offline cell, dependent formula, linked curve, plan and undo after installed PWA relaunch'
  );
}
module.exports = { sample, offline };
