'use strict';
const { chromium, webkit } = require('playwright'),
  { open, errors, reload } = require('./foundation.cjs'),
  assert = require('node:assert/strict');
const { act, shot, design, sample, form, save, tab, text } = require('./economy-study-editor.cjs');
const taskData = async (p) => JSON.parse(await p.locator('#ec-content [data-request-material]').inputValue());
const waitTask = (p) => p.waitForSelector('#ec-content .ec-request-packet');
const create = async (p) => {
  await p.click('#ec-content [data-lab=study-request]');
  await save(p, 'requestSave');
  await waitTask(p);
  return taskData(p);
};
const inspect = async (p, d) => {
  await p.fill('#ec-content [name=reply]', typeof d === 'string' ? d : JSON.stringify(d));
  await act(p, 'request-inspect');
};
const trial = async (p, status) => {
  await act(p, 'request-trial');
  await p.waitForSelector('.ec-request-verdict[data-status=' + status + ']', { timeout: 18000 });
};
const packet = (task, rate, value) => ({
  type: 'kapsule-economy-reply',
  version: 1,
  taskId: task.id,
  source: '专家建议 · 第 1 轮',
  analysis: '实际可赚 190 金币 <b>并未在本地验证</b>',
  patch: { ...task.response, ecAdjustments: [{ id: rate.id, value }] }
});
async function check(p) {
  await sample(p);
  const old = await design(p),
    rate = old.ecAdjustments[0],
    cost = old.ecDefinitions.find((a) => a.name === '补给费用');
  const task = await create(p);
  assert.deepEqual(task.permissions.write, [{ k: 'ecAdjustments', id: rate.id, field: 'value' }]);
  assert.equal(task.design.ecDefinitions.find((a) => a.id === cost.id).value, 100);
  assert(!JSON.stringify(task).includes('一次出售一件遗物。以实际入账核对公式结果。'));
  await inspect(p, '{"unexpected":false}');
  assert.match(await text(p, '.ec-request-errors'), /增量/);
  const raw = packet(task, rate, 84);
  raw.patch.ecDefinitions = [{ id: cost.id, value: 10 }];
  assert(task.schema.ecAdjustments.fields.value);
  await p.setInputFiles('#ec-content [data-lab-field=requestFile]', {
    name: '回收建议.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(raw))
  });
  await p.waitForSelector('.ec-request-preview');
  assert.equal(await p.locator('.ec-request-blocked').count(), 1);
  assert.equal(await p.locator('[data-lab=request-trial]').count(), 0);
  assert.match(await text(p, '.ec-request-preview'), /补给费用/);
  await act(p, 'request-reject-blocked');
  assert.equal(await p.locator('.ec-request-blocked').count(), 0);
  await trial(p, 'passed');
  assert.match(await text(p, '.ec-request-verdict'), /152/);
  assert.match(await text(p, '.ec-request-external'), /190/);
  assert.equal(await p.locator('.ec-request-external b').count(), 0);
  assert.deepEqual(await design(p), old);
  console.log(
    'PASS task material, unknown format, protected cost excluded, 84% / 152 locally, external 190 kept as plain text'
  );
  await p.click('#ec-content [data-lab=locate][data-id="' + cost.id + '"]');
  await p.fill('#ec-form [name=value]', '110');
  await p.click('#ec-form [type=submit]');
  await p.selectOption('[name=ecDesk]', 'studies');
  await tab(p, 'request');
  assert.match(await text(p, '.ec-request-stale'), /补给费用/);
  assert.equal(await p.locator('#ec-content [data-lab=request-apply]:enabled').count(), 0);
  await trial(p, 'failed');
  assert.match(await text(p, '.ec-request-verdict'), /142/);
  assert.match(await text(p, '.ec-request-verdict'), /差 8/);
  await p.fill('.ec-request-op input[data-value]', '87');
  await p.click('.ec-request-op [data-lab=request-value]');
  await trial(p, 'passed');
  assert.match(await text(p, '.ec-request-verdict'), /151/);
  assert.equal((await design(p)).ecAdjustments[0].value, 75);
  const state = () => p.evaluate(() => K.projectView.get());
  const before = await state();
  await act(p, 'request-apply');
  await p
    .waitForFunction(() => K.projectView.get().economy.ecAdjustments[0].value === 87, undefined, {
      timeout: 3500
    })
    .catch(async (e) => {
      console.log(await p.locator('#toast,.ec-error:visible').allTextContents());
      throw e;
    });
  const after = await state();
  assert.equal(after.economy.ecAdjustments[0].value, 87);
  assert.equal(after.economy.ecDefinitions.find((a) => a.id === cost.id).value, 110);
  assert.match(after.snapshots[0].name, /采纳前/);
  assert.equal(after.snapshots[0].data.economy.ecAdjustments[0].value, 75);
  assert.deepEqual(after.items, before.items);
  await p.click('#btn-undo');
  assert.deepEqual(await design(p), before.economy);
  await p.click('#btn-redo');
  assert.deepEqual(await design(p), after.economy);
  await reload(p);
  assert(await p.isVisible('#economy-area'));
  await p.selectOption('[name=ecDesk]', 'studies');
  await tab(p, 'queue');
  await p.waitForSelector('[data-task-state=done]');
  assert.equal(await p.locator('[data-task-state=done]').count(), 3);
  await p.locator('[data-lab=study-result]').last().click();
  await p.waitForSelector('.ec-request-verdict');
  assert.match(await text(p, '.ec-request-verdict'), /152/);
  assert.match(await text(p, '.ec-request-stale'), /重验|重新试算/);
  assert.equal(await p.locator('[data-lab=request-apply]:enabled').count(), 0);
  await act(p, 'request-next');
  await save(p, 'requestSave');
  await waitTask(p);
  const revised = await taskData(p);
  assert.notEqual(revised.id, task.id);
  assert.equal(revised.attachments[0].after.metrics.profit.mean, 152);
  assert.equal(revised.design.ecDefinitions.find((a) => a.id === cost.id).value, 110);
  assert(!JSON.stringify(revised.attachments[0]).includes('190 金币'));
  console.log(
    'PASS 100→110 invalidation, 142 fails by 8, revise to 87%, 151 passes, pre-apply snapshot and undo/redo, reopen three trials and continue with current data'
  );
}
module.exports = { taskData, waitTask, create, inspect, trial, packet };
if (require.main === module)
  (async () => {
    const b = await (process.env.LD_WEBKIT ? webkit : chromium).launch(
      process.env.LD_WEBKIT ? {} : { channel: 'chrome' }
    );
    try {
      const p = await open(b);
      p.setDefaultTimeout(4500);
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
