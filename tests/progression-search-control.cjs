const { suite, assert, open } = require('./support/progression.cjs');
suite(async (browser) => {
  const {
    page: p,
    cmd,
    apply,
    form,
    ok,
    at,
    state,
    close
  } = await open(browser, { viewport: { width: 1180, height: 760 } });
  await p.evaluate(() => {
    const P = window.PG,
      f = P.minimal();
    f.growthConditions = [];
    for (let i = 0; i < 14; i++) {
      f.growthItems.push({ id: 'option' + i, name: '加工部件 ' + i });
      f.growthConditions.push({ id: 'need' + i, kind: 'item', targetId: 'option' + i, pathId: 'plan' });
    }
    f.growthCases = Array.from({ length: 160 }, (_, i) => ({
      id: 'test' + i,
      name: '检查资料 ' + i,
      category: '资料'
    }));
    f.growthChecks = f.growthCases.map((r) => ({
      id: r.id,
      kind: 'route',
      caseId: r.id,
      targetId: 'study',
      value: true
    }));
    window.WorkspaceIO.openData(f);
  });
  await apply();
  const before = await state();
  await cmd('verify');
  const v = p.locator('.pg-verify'),
    act = (k, value) => cmd(k, value, '.pg-verify');
  await v.locator('[name=goal]').selectOption({ label: '科技树 / 切割器图纸' });
  await act('search');
  await act('pause');
  const status = v.locator('[role=status]');
  await p.waitForTimeout(130);
  const paused = await status.innerText();
  assert.match(paused, /已暂停/);
  await p.waitForTimeout(140);
  assert.equal(await status.innerText(), paused);
  await act('pause');
  await act('cancel');
  assert.match(await v.innerText(), /未验证/);
  assert.match(await v.innerText(), /已取消/);
  await act('tab', 'cases');
  // Pause before the first frame, even on a machine that can solve the whole batch in one tick.
  await v.evaluate((view) => {
    view.querySelector('[data-pg=batch]').click();
    view.querySelector('[data-pg=pause]').click();
  });
  assert.match(await v.locator('.pg-job [role=status]').innerText(), /已暂停.*0 \/ 160/);
  await act('cancel');
  assert.equal(await v.locator('[data-outcome=unknown]').count(), 160);
  await act('batch');
  const pass = v.locator('[data-outcome=pass]');
  await pass.first().waitFor();
  assert.equal(await pass.count(), 160);
  await act('close');
  assert.deepEqual((await state()).progression, before.progression);
  await close();
  console.log(
    'PASS Chrome/WebKit UI pause-resume-cancel on a 14-way join and 160 in-browser route assertions'
  );
});
