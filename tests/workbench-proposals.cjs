'use strict';
const { open, suite, assert, upload, reload } = require('./support/behavior.cjs');
const { mixed } = require('./support/workbench.cjs');
const { activate } = require('./foundation.cjs');
const { act, design, save } = require('./economy-study-editor.cjs');
const { inspect, taskData, packet, trial } = require('./economy-request-editor.cjs');
const { X } = require('./support/level-model.cjs');
suite(async (browser) => {
  const { p, done } = await open(browser);
  const s = mixed();
  const sample = await p.evaluate(() => EC.searchSample());
  const replacement = X.preview(s, sample, { mode: 'replace' }).result;
  await upload(p, replacement);
  await p.getByText(/已打开工程文件/).waitFor();
  const tasks = async () => {
    await p.click('#ia-project');
    await p.click('[data-tool=tasks]');
  };
  const choose = async (title) => {
    await tasks();
    await p.locator('#ia-task-list [data-task]').filter({ hasText: title }).first().click();
    await p.waitForSelector('#ia-task-detail textarea', { state: 'attached' });
    return p.inputValue('#ia-task-detail textarea');
  };
  const button = (cmd) => p.click('[data-task-action=' + cmd + ']');
  const make = async (w) => {
    await tasks();
    await p.selectOption('#ia-task-area', w);
    await button('new');
  };
  await make('progression');
  const pg = p.locator('.pg-growth-task[open]');
  const goal = '降低升级所需经验';
  await pg.locator('[name=request]').fill(goal);
  await pg.locator('[type=submit]').click();
  const prompt = await pg.locator('textarea[readonly]').inputValue();
  const out = JSON.parse(prompt.split('返回结构示意，示意值不代表建议值\n')[1].split('\n\n')[0]);
  const first = out.growthEdits[0];
  const answer = {
    ...out,
    growthEdits: [
      { ...first, value: 600 },
      { ...first, level: 15, value: 350 }
    ]
  };
  await p.keyboard.press('Escape');
  await reload(p);
  assert.equal(await choose(goal), prompt);
  await button('receive');
  await p.fill('#io-input', JSON.stringify(answer));
  await p.click('#exchange [data-io=check]');
  await p.waitForSelector('.pg-review');
  assert.equal(await p.locator('.pg-review [data-kind=denied]').count(), 1);
  if (await p.isVisible('#exchange [data-io=remote]')) await p.click('#exchange [data-io=remote]');
  assert(await p.isEnabled('#exchange [data-io=apply]'));
  await p.click('#exchange [data-io=apply]');
  await p.waitForSelector('#exchange', { state: 'hidden' });
  await choose(goal);
  assert.match(await p.innerText('#ia-task-detail'), /部分采纳/);
  assert(await p.locator('[data-task-locate]').count());
  await p.click('#ia-close');
  await activate(p, 'economy');
  await p.selectOption('[name=ecDesk]', 'studies');
  await make('economy');
  await save(p, 'requestSave');
  const task = await taskData(p);
  const rate = (await design(p)).ecAdjustments.find((r) => r.id === task.permissions.write[0].id);
  await reload(p);
  const text = await choose('数值推演');
  assert.deepEqual(JSON.parse(text), task);
  await button('receive');
  await p.waitForSelector('.ec-request-packet');
  await inspect(p, packet(task, rate, 84));
  await trial(p, 'passed');
  assert.equal((await design(p)).ecAdjustments.find((r) => r.id === rate.id).value, 75);
  await act(p, 'request-apply');
  await p.waitForFunction(
    (id) => K.projectView.get().economy.ecAdjustments.find((r) => r.id === id).value === 84,
    rate.id
  );
  await choose('数值推演');
  assert.match(await p.innerText('#ia-task-detail'), /已采纳/);
  await p.click('[data-task-locate]');
  assert(await p.isVisible('#economy-area'));
  await p.click('#ia-project');
  await p.click('[data-tool=timeline]');
  await p.selectOption('#ia-time-type', 'run');
  await p.locator('#ia-records [data-record]').filter({ hasText: '本地对照' }).first().click();
  await p.click('[data-history=run]');
  await p.waitForSelector('.ec-request-verdict');
  console.log('PASS 从工程入口生成成长和数值任务，逐级授权、原任务回传、本地对照、采纳与定位、回看试算');
  await done();
});
