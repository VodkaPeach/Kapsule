const { open, suite, assert } = require('./support/progression.cjs');
suite(async (browser) => {
  const { page: p, cmd, apply, form, ok, close } = await open(browser);
  p.setDefaultTimeout(35000);
  await p.evaluate(() => {
    const count = 1000;
    const f = PG.minimal();
    f.source = 'study-at-scale';
    f.groups = [{ id: 'parts', name: '物资', color: '#526879' }];
    f.items = [{ id: 'metal', title: '废金属', groupId: 'parts' }];
    f.growthItems = Array.from({ length: count }, (_, i) => ({
      id: 'item' + i,
      name: '强化 ' + (i + 1),
      x: (i % 40) * 264,
      y: Math.floor(i / 40) * 164
    }));
    f.growthConditions = [];
    f.growthCosts = f.growthItems.map((r, i) => ({
      id: 'cost' + i,
      pathId: r.id,
      amount: 10,
      capsuleId: 'metal'
    }));
    f.growthCurves = [
      { id: 'xp', name: '百级经验', kind: 'formula', start: 2, count: 100, formula: '100+50*i', unit: '经验' }
    ];
    f.growthTracks = [{ id: 'rank', name: '潜水员', start: 1, max: 101, curveId: 'xp' }];
    WorkspaceIO.openData(f);
  });
  await apply();
  const check = (amount) =>
    p.evaluate((amount) => {
      const r = K.projectView.get().progression.growthCosts;
      return r.length === 1000 && r.every((v) => v.amount === amount);
    }, amount);
  const timing = await p.evaluate(() => {
    const s = K.projectView.get(),
      d = s.progression,
      first = performance.now();
    const report = PG.growthEngine(s, {
      scope: 'growthTracks',
      ids: [d.growthTracks[0].id],
      values: 'levels'
    });
    return { ms: performance.now() - first, values: Object.entries(report.growthTracks[0].levelValues) };
  });
  assert.equal(timing.values.length, 100);
  for (const [level, value] of timing.values) assert.equal(value, 100 + (Number(level) - 2) * 50);
  await cmd('view', 'table');
  const t = Date.now();
  await p.check('[name=sheetAll]');
  await cmd('bulkRows');
  assert.match(await form().innerText(), /1000 行/);
  await form().locator('[name=value]').fill('20');
  const preview = Date.now();
  await ok();
  await p.waitForSelector('.pg-diffs');
  const t1 = Date.now();
  assert.equal(await p.locator('.pg-diffs > div').count(), 1000);
  assert(await check(10));
  await ok();
  assert(await check(12));
  const t2 = Date.now();
  await p.click('#btn-undo');
  assert(await check(10));
  await p.click('#btn-redo');
  assert(await check(12));
  const t3 = Date.now();
  console.log(
    'PASS 100 XP increments, 1000 price changes in one preview and undo/redo, ms:',
    JSON.stringify({
      series: timing.ms,
      total: t3 - t,
      preview: t1 - preview,
      apply: t2 - t1,
      undoRedo: t3 - t2
    })
  );
  await close();
});
