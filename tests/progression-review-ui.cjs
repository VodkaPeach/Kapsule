const { open, suite, assert, reload } = require('./support/progression.cjs');
const fs = require('node:fs/promises');
async function run(b, width) {
  const touch = width < 800;
  const {
    page: p,
    cmd,
    at,
    sample,
    state,
    activate,
    apply,
    close
  } = await open(b, { viewport: { width, height: touch ? 650 : 925 }, hasTouch: touch });
  const bar = async (k) => {
    if (touch) {
      await at('more').tap();
      await cmd(k, undefined, '.pg-more');
    } else await cmd(k);
  };
  await sample();
  const base = await state(),
    d = base.progression;
  const task = p.locator('.pg-growth-task[open]');
  await bar('task');
  const request = '调低 20–50 级的经验，保留手工奖励';
  await task.locator('[name=request]').fill(request);
  await task.locator('[type=submit]').click();
  const text = await task.locator('textarea[readonly]').inputValue();
  assert(text.includes(request));
  assert(text.includes('growthEdits'));
  const found = JSON.parse(text.split('返回结构示意，示意值不代表建议值\n')[1].split('\n\n')[0]);
  const event = p.waitForEvent('download');
  await cmd('downloadTask');
  assert.equal(await fs.readFile(await (await event).path(), 'utf8'), text);
  const first = found.growthEdits[0];
  const reply = {
    ...found,
    growthEdits: [
      { ...first, level: 15, value: 350 },
      { ...first, value: 600 },
      { ...first, level: 50, value: 2000 }
    ],
    growthRewards: [
      { id: 'extra', trackId: first.id, at: 30, capsuleId: d.growthRewards[0].capsuleId, amount: 30 }
    ],
    growthCurves: [{ id: d.growthCurves[1].id, step: 4 }]
  };
  const io = p.locator('#exchange[open]'),
    action = (k) => io.locator('[data-io=' + k + ']').click();
  const paste = async (file) => {
    await io.locator('#io-input').fill(JSON.stringify(file));
    await action('check');
    await io.locator('.pg-review').waitFor();
  };
  const upload = async () => {
    await io.locator('[type=file]').setInputFiles({
      name: 'ai.progression.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(reply))
    });
    await io.locator('[data-io=check]:enabled').waitFor();
    await action('check');
    await io.locator('.pg-review').waitFor();
  };
  await cmd('receive');
  await paste(reply);
  assert.equal(await io.locator('[data-kind=denied]').count(), 3);
  assert.equal(await io.locator('[name=pick]:checked').count(), 2);
  assert.equal(await io.locator('[data-kind=denied] [name=pick]:checked').count(), 0);
  const expand = async () => {
    if (await io.locator('.pg-filter-box:not([open])').count())
      await io.locator('.pg-filter-box summary').click();
  };
  assert.match(await io.innerText(), /核对使用方/);
  assert(!/project-/.test(await io.innerText()));
  await expand();
  const filtered = io.locator('[name=type]');
  await filtered.selectOption('denied');
  assert.equal(await io.locator('[name=pick]').count(), 3);
  await action('pgAllow');
  assert.equal(await io.locator('[name=pick]:checked').count(), 0);
  await io.locator('[data-pick]').filter({ hasText: '15 级' }).locator('input').check();
  await io.locator('[name=confirmExpand]').waitFor();
  assert(await io.locator('[data-io=apply]').isDisabled());
  await action('close');
  assert.deepEqual((await state()).progression, d);
  await reload(p);
  await activate();
  await bar('task');
  await task.locator('[name=history]').selectOption(found.growthTaskId);
  assert.equal(await task.locator('textarea[readonly]').inputValue(), text);
  await cmd('close', undefined, '.pg-growth-task');
  await bar('import');
  await upload();
  await expand();
  await io.locator('[name=low]').fill('40');
  await io.locator('[name=low]').press('Tab');
  assert.equal(await io.locator('[name=pick]').count(), 1);
  await action('pgReject');
  await action('pgReset');
  assert.equal(await io.locator('[name=pick]:checked').count(), 1);
  await action('remote');
  await io.locator('[data-tab=curve]').click();
  await io.locator('[name=changeCurve]').selectOption({ label: '等级体系 · 潜水员等级' });
  assert.equal(await io.locator('[data-line]').count(), 2);
  assert.match(await io.locator('tbody').innerText(), /20\s+1000\s+600\s+-400/);
  await action('trial');
  const test = p.locator('.pg-trial-review[open]'),
    tab = (k) => cmd('trialTab', k, '.pg-trial-review'),
    go = () => cmd('run', undefined, '.pg-trial-review');
  assert.match(await test.innerText(), /已解决/);
  await tab('cases');
  await go();
  await test.getByText(/用例通过数/).waitFor();
  assert.match(await test.innerText(), /4 \/ 4 → 4 \/ 4/);
  await tab('route');
  await test.locator('[name=profile]').selectOption({ label: '已完成救援 · 专精半价' });
  const get = d.growthItems.find((n) => n.name === '获得切割器').id;
  await test.locator('[name=target]').selectOption(get);
  await go();
  await test.locator('[data-outcome=reachable]').first().waitFor();
  assert.equal(await test.locator('[data-outcome=reachable]').count(), 2);
  await tab('walk');
  await test.locator('[name=plan]').selectOption(d.growthPlans[0].id);
  await cmd('take', undefined, '.pg-trial-review');
  assert.match(await test.innerText(), /已执行 1 步/);
  await cmd('back', undefined, '.pg-trial-review');
  assert.match(await test.innerText(), /已执行 0 步/);
  await cmd('close', undefined, '.pg-trial-review');
  assert.deepEqual((await state()).progression, d);
  await apply();
  assert.deepEqual((await state()).progression.growthTracks[0].overrides, { 20: 600 });
  assert.equal((await state()).progression.growthRewards.length, 1);
  assert.deepEqual((await state()).progression.growthCurves, d.growthCurves);
  await p.click('#btn-undo');
  assert.deepEqual((await state()).progression, d);
  await p.click('#btn-redo');
  await bar('import');
  await paste(reply);
  await action('close');
  await p.click('#btn-undo');
  await bar('import');
  const patch = await p.evaluate(() => PG.deltaSample());
  await paste({ ...patch, growthConditions: [{ id: 'shop', value: 3 }] });
  await io.locator('[data-tab=graph]').click();
  assert(await io.locator('svg[aria-label=成长图改动对照]').isVisible());
  await action('trial');
  assert.match(await test.innerText(), /废金属 × 12/);
  await tab('cases');
  await go();
  await test.getByText(/用例通过数/).waitFor();
  assert.match(await test.innerText(), /4 \/ 4 → 3 \/ 4/);
  await cmd('close', undefined, '.pg-trial-review');
  await action('close');
  await bar('import');
  await paste(require('../docs/ai/examples/delta.edits.progression.json'));
  await action('remote');
  await action('trial');
  assert.equal(await test.locator('[name=level]').inputValue(), '4');
  assert.match(await test.innerText(), /废金属 × 9/);
  await cmd('close', undefined, '.pg-trial-review');
  await action('close');
  assert.deepEqual((await state()).progression, d);
  await close();
  console.log(
    'PASS',
    width,
    'saved AI scope, deny/expand, field selection, preview checks, reachability, cost, walk, cancel and one-step undo'
  );
}
suite(async (b) => {
  for (const width of [1440, 320]) await run(b, width);
});
