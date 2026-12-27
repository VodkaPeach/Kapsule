const { suite, assert, open } = require('./support/progression.cjs');
async function run(b, width) {
  const touch = width < 900,
    {
      page: p,
      at,
      cmd,
      ok,
      form,
      cancel,
      sample,
      state,
      close,
      node
    } = await open(b, { viewport: { width, height: touch ? 640 : 900 }, hasTouch: touch });
  await sample();
  const original = await state(),
    d = original.progression,
    graph = d.growthGraphs[1],
    byName = (k, name) => d[k].find((r) => r.name === name).id;
  const v = p.locator('.pg-verify[open]'),
    button = (key, value) => at(key, value, '.pg-verify'),
    select = (key, label) =>
      v
        .locator('[name=' + key + ']')
        .first()
        .selectOption({ label }),
    act = (key, value) => button(key, value).click(),
    tab = (id) => act('tab', id),
    result = () => v.locator('[data-result]').innerText();
  if (touch) await at('verify').tap();
  else await cmd('verify');
  await act('search');
  await v.locator('[data-result] [data-outcome=pending]').waitFor();
  assert.match(await result(), /还差 2块/);
  await select('profileId', '已完成救援 · 专精半价');
  await act('search');
  await button('guide').waitFor();
  assert.match(await result(), /任务奖励[\s\S]*自动取得[\s\S]*探索资格/);
  assert.deepEqual((await state()).progression, d);
  await act('save');
  await form().locator('[name=name]').fill('救援起点到货舱');
  await ok();
  const saved = (await state()).progression;
  assert.equal(saved.growthPlans.length, d.growthPlans.length + 1);
  assert.equal(saved.growthSteps.at(-1).targetId, byName('growthPaths', '任务奖励'));
  await act('guide');
  await p.locator('.pg-walking').first().waitFor();
  await cmd('walkNext');
  if (await p.locator('.pg-walk-preview[open]').count()) await ok();
  assert.match(await p.innerText('#pg-bottom'), /1\/1/);
  await cmd('walkSave');
  await form().locator('[name=name]').fill('船长奖励');
  await ok();
  await cmd('walkLeave');
  await cmd('walk');
  await form().locator('[name=source]').selectOption('target');
  await ok();
  await select('profileId', '已完成救援 · 专精半价');
  await select('scope', '逐项检查一张图');
  await select('graphId', '潜水员技能树');
  await act('search');
  await v.locator('.pg-by-target').first().waitFor();
  assert.equal(await v.locator('.pg-by-target').count(), 3);
  assert.match(await result(), /3 \/ 3 项分别可达/);
  await select('scope', '同时取得所选目标');
  await select('goal', '潜水员技能树 / 勘探专精');
  await act('append');
  await v.locator('[name=goal]').nth(1).selectOption({ label: '潜水员技能树 / 打捞专精' });
  await act('search');
  await v.locator('[data-outcome=unreachable]').waitFor();
  assert.match(await result(), /最多选 1 项/);
  await act('drop', '1');
  await select('by', '最少指定资源消耗');
  await select('resourceId', '技能点');
  await act('search');
  await button('guide').waitFor();
  assert.match(await result(), /先备 3，净消耗 3/);
  await v.locator('.pg-ledger summary').first().click();
  assert.match(await result(), /累计支出 3/);
  await tab('issues');
  await act('ignore');
  await form().locator('[name=notes]').fill('仅检查探索资格');
  await ok();
  assert.equal((await state()).progression.growthReviews.length, 1);
  await select('status', '已忽略');
  assert.match(await v.innerText(), /仅检查探索资格/);
  await act('restore');
  assert.equal((await state()).progression.growthReviews.length, 0);
  await act('required');
  await act('search');
  await button('guide').waitFor();
  assert.match(await result(), /货舱/);
  await tab('cases');
  await act('batch');
  await v.locator('[data-outcome=pass]').first().waitFor();
  assert.equal(await v.locator('[data-outcome=pass]').count(), 4);
  await select('subset', '图 · 潜水员技能树');
  await act('batch');
  await v.locator('[data-outcome=pass]').first().waitFor();
  assert.match(await result(), /通过 2 \/ 2/);
  await act('new');
  await form().locator('[name=name]').fill('检查货舱路线');
  await form().locator('[name=category]').fill('路线检查');
  await form().locator('[name=variant]').nth(1).check();
  await ok();
  await act('addCheck');
  await form().locator('[name=kind]').selectOption('route');
  await form().locator('[name=targetId]').selectOption({ label: '沉船区域解锁 / 开放货舱探索' });
  await form().locator('[name=pathId]').selectOption({ label: '获得切割器 / 任务奖励' });
  await form().locator('[name=truth]').selectOption('no');
  await ok();
  assert.equal((await state()).progression.growthChecks.at(-1).value, false);
  await act('one');
  await button('retry').waitFor();
  assert.match(await result(), /预期 = 否，实际 是/);
  await act('retry');
  await button('retry').waitFor();
  await act('editCheck');
  await form().locator('[name=truth]').selectOption('yes');
  await ok();
  await act('one');
  await v.locator('[data-outcome=pass]').waitFor();
  await act('copy');
  assert.equal((await state()).progression.growthCases.length, 6);
  await act('remove');
  await ok();
  await p.waitForFunction(() => K.projectView.get().progression.growthCases.length === 5);
  await tab('compare');
  assert.match(await v.innerText(), /开放货舱探索/);
  await act('capture');
  await ok();
  await act('one');
  await v.locator('[data-outcome=pass]').waitFor();
  const after = await state();
  assert.equal(after.progression.growthCases.at(-1).runId, after.progression.growthRuns[0].id);
  await act('close');
  await cmd('walk');
  await form().locator('[name=source]').selectOption('plan');
  await form().locator('[name=key]').selectOption({ label: '一次下潜与撤离' });
  await ok();
  for (let i = 0; i < 5; i++) {
    await cmd('walkNext');
    await ok();
  }
  await cmd('walkSave');
  await form().locator('[name=name]').fill('成功撤离');
  await ok();
  await cmd('walkLeave');
  await cmd('verify');
  await tab('compare');
  assert.equal(await v.locator('select[name=record]').count(), 2);
  assert.match(await v.innerText(), /310 经验/);
  assert.match(await v.innerText(), /净获得 4块，余额 14块/);
  assert(await v.locator('svg[role=img]').count());
  await act('close');
  assert.deepEqual((await state()).items, original.items);
  await p.click('#btn-undo');
  assert.equal((await state()).progression.growthRuns.length, 1);
  await p.click('#btn-redo');
  assert.equal((await state()).progression.growthRuns.length, 2);
  await close();
  console.log(
    'PASS',
    width,
    'search, save, walkthrough, graph search, audit, multi-goals, direct case editing, failing diff, retry, comparison, conversion and undo'
  );
}
suite(async (b) => {
  for (const w of [1440, 320]) await run(b, w);
});
