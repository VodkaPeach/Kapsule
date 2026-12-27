'use strict';
const { chromium, webkit } = require('playwright'),
  assert = require('node:assert/strict');
const { open, errors, saved, reload } = require('./foundation.cjs');
const engine = process.env.LD_WEBKIT ? webkit : chromium;
const get = (p) => p.evaluate(() => K.projectView.get().economy);
const action = (name, id) => '[data-lab=' + name + ']' + (id ? '[data-id="' + id + '"]' : '');
const tab = (p, k) => p.click('#ec-bar ' + action('sim-tab', k));
const form = '#ec-right [data-lab-form=simRecord]';
async function save(p, root = form) {
  await p.click(root + ' [type=submit]');
  assert.equal((await p.locator('#ec-right .ec-error').allTextContents()).join(''), '');
}
async function sample(p) {
  await p.click('[data-area=economy]');
  await p.selectOption('[name=ecDesk]', 'simulation');
  await p.click('#economy-tools [data-lab=sim-example]');
  await p.click('[data-io=apply]');
  await p.waitForSelector('.ec-sim-setup');
}
async function edit(p) {
  await sample(p);
  const base = await get(p);
  await p.fill(form + ' [name=rounds]', '8');
  await save(p);
  assert.equal((await get(p)).ecScenarios[0].rounds, 8);
  await p.click('#btn-undo');
  assert.deepEqual(await get(p), base);
  await p.click('[data-lab=sim-add][data-k=ecInputs]');
  await p.fill(form + ' [name=name]', '维修费波动');
  await p.selectOption(form + ' [name=definitionId]', { label: '维修预算' });
  await p.selectOption(form + ' [name=distribution]', 'weighted');
  await p.fill(form + ' [name=samples]', '20:3，25:1');
  await save(p);
  assert.equal((await get(p)).ecInputs.at(-1).samples, '20:3，25:1');
  await p.click('#btn-undo');
  await p.click('[data-lab=sim-add][data-k=ecSteps]');
  await p.fill(form + ' [name=name]', '临时等待');
  await p.selectOption(form + ' [name=placement]', 'before');
  await p.selectOption(form + ' [name=cueId]', { label: '购买补给' });
  await p.selectOption(form + ' [name=command]', 'wait');
  await p.fill(form + ' [name=amount]', '10');
  await save(p);
  assert.equal((await get(p)).ecSteps[0].amount, 10);
  await p.click('#btn-undo');
  await p.click('[data-lab=sim-add][data-k=ecWatches]');
  await p.fill(form + ' [name=name]', '首次超过 800');
  await p.selectOption(form + ' [name=metric]', 'wallet');
  await p.selectOption(form + ' [name=pause]', 'true');
  await p.fill(form + ' [name=threshold]', '800');
  await save(p);
  await p.click('#economy-tools [data-lab=sim-run]');
  assert.match(await p.innerText('.ec-sim-readings'), /1820/);
  await p.selectOption('[data-lab-field=simStride]', 'breakpoint');
  await p.click(action('sim-step', '-1'));
  assert.match(await p.innerText('.ec-sim-tick'), /第 3/);
  assert.match(await p.innerText('.ec-sim-active'), /首次超过 800/);
  await p.click('#btn-undo');
  assert.deepEqual(await get(p), base);
  await p.click('#economy-tools [data-lab=sim-compare]');
  const table = p.locator('.ec-sim-matrix tbody');
  for (const n of [1310, 1820, 880]) assert.match(await table.innerText(), new RegExp(n));
  await table.getByRole('button', { name: '400', exact: true }).last().click();
  assert.match(await p.innerText('.ec-sim-branch-title'), /激进/);
  await p.locator('.ec-sim-row').filter({ hasText: '带走物品' }).first().click();
  await p.click(action('sim-edit-run'));
  const intervention = '#ec-right [data-lab-form=simIntervention]';
  await p.selectOption(intervention + ' [name=stockId]', { label: '随身氧气瓶' });
  await p.fill(intervention + ' [name=amount]', '20');
  await p.fill(intervention + ' [name=name]', '额外补气');
  await save(p, intervention);
  assert.match(await p.innerText('.ec-sim-active'), /额外补气/);
  assert.match(await p.innerText('.ec-sim-readings'), /75 点/);
  await p.selectOption('[data-lab-field=simStride]', 'event');
  await p.click(action('sim-step', '1'));
  assert.match(await p.innerText('.ec-sim-active'), /成功撤离/);
  await p.click(action('sim-save'));
  await p.fill('#ec-right [name=title]', '首局补气前后');
  await save(p, '[data-lab-form=simSave]');
  await p.waitForSelector('[data-lab-form=simSave]', { state: 'hidden' });
  await p.click('[data-lab=sim-save]');
  await p.click('[data-lab=sim-apply]');
  const changed = await get(p);
  assert.equal(changed.ecScenarios.length, 2);
  assert.equal(changed.ecSteps[0].amount, 20);
  await p.click('#btn-undo');
  assert.deepEqual(await get(p), base);
  await saved(p);
  await reload(p);
  assert(await p.isVisible('#economy-area'));
  await p.selectOption('[name=ecDesk]', 'simulation');
  assert.equal(
    await p.locator(form + ' [autofocus]').count(),
    0,
    'the default panel must not take focus from the active control'
  );
  await p.fill(form + ' [name=rounds]', '2');
  await p.press(form + ' [name=rounds]', 'Tab');
  assert.equal(await p.inputValue(form + ' [name=rounds]'), '2');
  await save(p);
  assert.equal((await get(p)).ecScenarios[0].rounds, 2, 'the current design saves before history opens');
  await tab(p, 'records');
  await p.click('[data-lab=sim-resume]');
  await p.waitForSelector('.ec-sim-tick');
  assert.match(await p.innerText('.ec-sim-body'), /历史回放/);
  assert.match(await p.innerText('.ec-sim-active'), /成功撤离/);
  assert.match(await p.innerText('.ec-sim-tick'), /1 \/ 6/);
  assert.equal((await get(p)).ecScenarios[0].rounds, 2);
  await p.click(action('sim-step', '-1'));
  assert.match(await p.innerText('.ec-sim-active'), /额外补气/);
  await p.selectOption('[data-lab-field=simSpeed]', '10');
  await p.click('[data-lab=sim-play]');
  await p.waitForFunction(() => document.querySelector('[data-lab-field=simRange]').value > 9);
  await p.click('[data-lab=sim-play]');
  await tab(p, 'records');
  p.once('dialog', (d) => d.accept());
  await p.click(action('sim-drop'));
  await p.waitForSelector('[data-lab=sim-drop]', { state: 'hidden' });
  assert.match(await p.textContent('.ec-sim-body'), /尚未保存推演进度/);
  console.log(
    'PASS live policy comparison, watches, playback, temporary rescue, save as scenario, undo, reload, pinned historical basis and record removal'
  );
}
async function manual(p) {
  await sample(p);
  await p.click('[data-lab=sim-add][data-k=ecSteps]');
  await p.fill(form + ' [name=name]', '要额外补氧吗');
  await p.selectOption(form + ' [name=placement]', 'before');
  await p.selectOption(form + ' [name=cueId]', { label: '撤离判定' });
  await p.selectOption(form + ' [name=command]', 'judge');
  await p.selectOption(form + ' [name=ruleId]', { label: '加购氧气' });
  await p.fill(form + ' [name=round]', '1');
  await save(p);
  await p.click('#economy-tools [data-lab=sim-run]');
  assert.match(await p.innerText('.ec-sim-decision'), /要额外补氧吗/);
  await p.click('[data-lab=sim-answer][data-id=both]');
  assert.equal(await p.locator('.ec-sim-comparisons section').count(), 3);
  assert.match(await p.innerText('.ec-sim-comparisons'), /待人工决定/);
  assert.match(await p.innerText('.ec-sim-comparisons'), /1780/);
  console.log('PASS pending manual decision, response branches and side-by-side settlement');
}
(async () => {
  const b = await engine.launch(process.env.LD_WEBKIT ? {} : { channel: 'chrome' });
  try {
    for (const fn of [edit, manual]) {
      const p = await open(b);
      p.setDefaultTimeout(5500);
      p.on('pageerror', (e) => console.error(e));
      try {
        await fn(p);
      } finally {
        await p.context().close();
      }
    }
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})();
