const { open, suite, assert } = require('./support/progression.cjs');
async function paths(b) {
  const t = await open(b),
    { page: p, node, cmd, form, ok, cancel, sample, state, close } = t;
  const right = '#pg-right',
    choose = (key, label) => p.selectOption(right + ' [data-field="' + key + '"]', { label });
  const opts = (key, v) =>
    form()
      .locator('[name="' + key + '"]')
      .selectOption(v);
  await sample();
  await node('获得切割器').click();
  const start = await state();
  await cmd('tryPath');
  let trial = p.locator('.pg-trial');
  assert.match(await trial.innerText(), /未满足/);
  const nums = p.locator('.pg-dialog input[type=number]');
  await nums.first().fill('1');
  await nums.last().fill('8');
  assert.match(await trial.innerText(), /已满足/);
  assert.match(await trial.innerText(), /还差 2/);
  await p.keyboard.press('Escape');
  await choose('path', '商店购买');
  assert.equal(await p.inputValue('[data-field=price]'), '500');
  await p.waitForSelector('.pg-node[aria-label=获得切割器][title*="商店购买"]');
  assert.doesNotMatch(await node('获得切割器').innerText(), /3 项条件/);
  await cmd('upstream', undefined, right);
  assert.match(await p.innerText('.pg-route'), /500/);
  assert.doesNotMatch(await p.innerText('.pg-route'), /图纸/);
  await p.keyboard.press('Escape');
  await choose('path', '任务奖励');
  assert.equal(await p.inputValue('[data-field=mode]'), 'external');
  assert.equal(await p.locator('[data-field=price]').count(), 0);
  assert.deepEqual((await state()).progression, start.progression);
  await cmd('newPath');
  await form().locator('[name=name]').fill('打捞宝箱');
  await opts('mode', 'auto');
  await ok();
  await cmd('rule', 'condition', right);
  await opts('kind', 'attribute');
  await form().locator('[name=factKey]').fill('声望');
  await opts('compare', 'between');
  await form().locator('[name=factValue]').fill('10');
  await form().locator('[name=high]').fill('8');
  await ok();
  assert.match(await form().innerText(), /上限/);
  await form().locator('[name=high]').fill('20');
  await ok();
  await cmd('rule', 'condition', right);
  await opts('kind', 'manual');
  await form().locator('[name=factKey]').fill('得到船长许可');
  await ok();
  const before = await state();
  await cmd('groups');
  await form().locator('[name=picked]').first().check();
  await form().locator('[name=picked]').last().check();
  await cmd('wrap');
  assert.match(await form().innerText(), /任一/);
  await cancel();
  assert.deepEqual((await state()).progression, before.progression);
  await cmd('groups');
  for (const c of await form().locator('[name=picked]').all()) await c.check();
  await cmd('wrap');
  await ok();
  const after = (await state()).progression;
  assert.equal(after.growthConditions.at(-1).kind, 'group');
  await cmd('tryPath');
  await p.locator('dialog[open] input[type=number]').fill('17');
  assert.match(await trial.innerText(), /已满足/);
  assert.doesNotMatch(await trial.innerText(), /许可/);
  await p.locator('dialog[open] input[type=number]').fill('21');
  assert.match(await trial.innerText(), /待确认/);
  await p.keyboard.press('Escape');
  await cmd('groups');
  await form().locator('[data-op]').selectOption('atLeast');
  await form().locator('[name=threshold]').fill('2');
  await ok();
  assert.equal((await state()).progression.growthConditions.at(-1).amount, 2);
  await p.click('#btn-undo');
  assert.deepEqual((await state()).progression, after);
  await cmd('newActive');
  await ok();
  await cmd('addActive');
  await opts('kind', 'quest');
  await form().locator('[name=factKey]').fill('救援任务');
  await ok();
  const active = await state();
  const path = active.progression.growthPaths.at(-1);
  assert.equal(path.purpose, 'active');
  assert.equal(active.progression.growthConditions.at(-1).pathId, path.id);
  await cmd('deletePath', undefined, right);
  await ok();
  assert.equal((await state()).progression.growthPaths.length, start.progression.growthPaths.length + 1);
  await close();
  console.log(
    'PASS browser route selection, route-only upstream, transient trial, conditions, group preview, activation and undo'
  );
}
async function table(b) {
  const { page: p, cmd, form, ok, cancel, state, sample, close } = await open(b);
  await sample();
  await cmd('view', 'table');
  const start = await state();
  const rows = p.locator('.pg-sheet tbody tr');
  assert.equal(await rows.count(), 5);
  await p.check('[name=expandPaths]');
  assert.equal(await rows.count(), 7);
  await p.uncheck('[name=expandPaths]');
  const first = p.locator('.pg-sheet input[data-column=name]').first();
  const originalCell = await first.elementHandle();
  await first.fill('新研究');
  await first.press('Enter');
  await form().waitFor();
  await cancel();
  await p.waitForSelector('dialog.map-dialog', { state: 'detached' });
  assert(
    await originalCell.evaluate((el) => el.isConnected),
    'cancelling a draft keeps the paste target mounted'
  );
  assert.deepEqual((await state()).progression, start.progression);
  const paste = () =>
    first.evaluate((el) => {
      const dt = new DataTransfer();
      dt.setData('text/plain', '工具学\t学会工具学\n识图\t画图');
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    });
  await paste();
  await form().waitFor();
  assert.match(await form().innerText(), /4 处修改/);
  assert.deepEqual((await state()).progression, start.progression);
  await ok();
  const pasted = await state();
  assert.equal(pasted.progression.growthItems[0].name, '工具学');
  assert.equal(pasted.progression.growthPaths[1].name, '画图');
  await p.click('#btn-undo');
  assert.deepEqual((await state()).progression, start.progression);
  await p.check('[name=sheetAll]');
  await cmd('bulkRows');
  await form().locator('[name=value]').fill('20');
  await ok();
  await p.waitForSelector('.pg-diffs');
  assert.equal((await state()).progression.growthCosts[0].amount, 10);
  await ok();
  const adjusted = await state();
  assert.equal(adjusted.progression.growthCosts[0].amount, 12);
  assert.equal(adjusted.progression.growthCosts[1].amount, 6);
  assert.equal(adjusted.progression.growthCosts.at(-1).amount, 500);
  await p.click('#btn-undo');
  assert.deepEqual((await state()).progression, start.progression);
  await cmd('bulkRows');
  await form().locator('[name=op]').selectOption('div');
  await form().locator('[name=value]').fill('0');
  await ok();
  assert.match(await form().innerText(), /除数/);
  await cancel();
  await cmd('columns');
  await form().locator('[value=notes]').uncheck();
  await ok();
  assert.equal(await p.locator('.pg-sheet [data-key=notes]').count(), 0);
  await cmd('sort', 'name');
  await p.fill('[data-field=sheetQuery]', '获得切割器');
  await p.locator('[data-field=sheetQuery]').press('Tab');
  assert.equal(await rows.count(), 1);
  await cmd('rowGraph');
  await p.waitForSelector('.pg-node[aria-pressed=true][aria-label=获得切割器]');
  await close();
  console.log(
    'PASS editable data table, rectangular paste, per-path rows, atomic preview, bulk percentage adjustment, sort/filter and jump'
  );
}
suite(async (b) => {
  await paths(b);
  await table(b);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
