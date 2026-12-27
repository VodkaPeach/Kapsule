'use strict';
const { chromium, webkit } = require('playwright'),
  { open, errors, reload } = require('./foundation.cjs'),
  assert = require('node:assert/strict');
const { act, shot, design } = require('./economy-batch-editor.cjs');
const tab = (p, id) => p.click('#ec-bar ' + shot('study-tab', id));
const form = (k) => '#ec-right [data-lab-form="' + k + '"]';
const save = async (p, k = 'studySave') => {
  await p.click(form(k) + ' [type=submit]');
  await p.waitForSelector(form(k), { state: 'detached' });
  assert.equal((await p.locator('#ec-right .ec-error').allTextContents()).join(''), '');
};
const sample = async (p) => {
  await p.click('[data-area=economy]');
  await p.selectOption('[name=ecDesk]', 'studies');
  await p.click('#economy-tools [data-lab=study-example]');
  await p.click('[data-io=apply]');
  await p.waitForSelector('.ec-study-setup');
};
const run = async (p) => {
  await p.click('#ec-content [data-lab=study-run]');
  await p.waitForSelector('.ec-study-results', { timeout: 35000 });
};
const text = (p, s) => p.innerText('#ec-content ' + s);
async function check(p) {
  await sample(p);
  const initial = await design(p),
    [a, g] = initial.ecStudies;
  assert.equal(initial.ecStudies.length, 2);
  assert.match(await text(p, '.ec-study-setup'), /83\.33/);
  await act(p, 'study-edit', a.id);
  await p.fill(form('studySave') + ' [name=limit]', '3');
  await save(p);
  assert.equal((await design(p)).ecStudies[0].limit, 3);
  await p.click('#btn-undo');
  assert.deepEqual(await design(p), initial);
  await run(p);
  assert.match(await text(p, '.ec-study-results'), /84\s*%/);
  assert.match(await text(p, '.ec-study-results'), /152/);
  assert.equal(await p.locator('.ec-study-results tbody [data-lab=study-pick-row]').count(), 16);
  await p.selectOption('[data-lab-field=studyState]', 'met');
  assert.equal(await p.locator('.ec-study-results tbody [data-lab=study-pick-row]').count(), 7);
  await act(p, 'study-pick-row', '10');
  assert.match(await text(p, '.ec-study-compare'), /125/);
  assert.match(await text(p, '.ec-study-compare'), /152/);
  assert.match(await text(p, '.ec-study-compare'), /首次差异/);
  assert.match(await text(p, '.ec-study-compare'), /\+9 个百分点/);
  await act(p, 'study-save-plan');
  await p.fill(form('candidateSave') + ' [name=name]', '回收率 84%');
  await p.check(form('candidateSave') + ' [name=asBatch]');
  await save(p, 'candidateSave');
  const after = await design(p);
  assert.equal(after.ecPlans.at(-1).name, '回收率 84%');
  assert.equal(after.ecBatches.at(-1).planId, after.ecPlans.at(-1).id);
  assert.equal(after.ecAdjustments.find((t) => t.planId === after.ecPlans.at(-1).id).value, 84);
  assert.equal(after.ecAdjustments[0].value, 75);
  await p.click('#btn-undo');
  assert.deepEqual(await design(p), initial);
  console.log(
    'PASS 16 settings, 7 feasible, lowest 84%, first difference, save a new plan and batch, single undo'
  );
  await p.selectOption('#economy-tools [data-lab-field=studyChoose]', g.id);
  assert.match(await text(p, '.ec-study-setup'), /3,?600/);
  await run(p);
  assert.equal(await p.locator('.ec-study-matrix [data-lab=study-pick-row]').count(), 12);
  await p.selectOption('[data-lab-field=studyX]', '2');
  assert.match(await text(p, '.ec-study-sensitivity'), /12 组/);
  assert.match(await text(p, '.ec-study-sensitivity'), /-100/);
  await p.selectOption('[data-lab-field=studyFixed][data-axis="0"]', '150');
  assert.equal(await p.locator('.ec-study-results tbody [data-lab=study-pick-row].ec-link').count(), 9);
  await p.click('.ec-study-matrix button');
  assert(await p.locator('.ec-study-compare').isVisible());
  await tab(p, 'queue');
  assert.equal(await p.locator('[data-task-state=done]').count(), 2);
  await p.locator('[data-command=pin]').first().click();
  await p.waitForSelector('[data-command=pin]:text("取消保留")');
  console.log(
    'PASS 36 × 100, heatmap, isolate the 12 pairs and inspect the selected stock level, pinned history'
  );
}
module.exports = { sample, shot, act, tab, design, form, save, run, text };
if (require.main === module)
  (async () => {
    const b = await (process.env.LD_WEBKIT ? webkit : chromium).launch(
      process.env.LD_WEBKIT ? {} : { channel: 'chrome' }
    );
    try {
      const p = await open(b);
      p.setDefaultTimeout(5000);
      p.on('pageerror', (e) => console.log(e.message));
      await check(p);
      assert.deepEqual(errors, []);
    } finally {
      await b.close();
    }
  })().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
