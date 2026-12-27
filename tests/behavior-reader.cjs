'use strict';
const { assert, open, suite, upload } = require('./support/behavior.cjs');
const { blank, X } = require('./support/level-model.cjs'),
  B = window.SB;
const fs = require('node:fs/promises'),
  path = require('node:path'),
  os = require('node:os'),
  { pathToFileURL } = require('node:url');
suite(async (browser) => {
  const s = X.preview(blank(), B.testSample()).result,
    d = s.behavior,
    root = d.behaviorPlans[0];
  const find = (k, name) => d[k].find((r) => r.name === name && r.planId === root.id);
  const heard = find('behaviorInputs', '听见异响'),
    limit = find('behaviorInputs', '听觉范围（米）');
  const privateText = '不外发的私人资料',
    unsafe = '</script><script>document.title="bad"</script>';
  const current = d.states.find((r) => r.machineId === root.mainId && r.name === '调查');
  current.notes = privateText;
  current.description += unsafe;
  s.items[0].notes = privateText;
  B.plan(d, privateText);
  B.preserve(s, B.runCase(s, d.behaviorCases[0].id).sim, '巡逻现场', privateText);
  const { p, done, state } = await open(browser);
  await upload(p, s);
  await p.getByText(/已打开工程文件/).waitFor();
  await p.click('[data-area=behavior]');
  const original = await state();
  const [design, interactive, disabled] = await p.evaluate(
    async ({ planId, event, input }) => {
      const s = K.projectView.get();
      const html = async (mode, extra = {}) => {
        const opt = {
          ...SB.deliveryDefaults,
          ids: [planId],
          mode,
          events: [event],
          parametersAllowed: [input],
          history: true,
          ...extra
        };
        return (await SB.renderDelivery(SB.deliverySlice(s, opt), opt)).blob.text();
      };
      return [
        await html('design'),
        await html('interactive', { theme: 'dark' }),
        await html('interactive', { sceneIds: [], history: false })
      ];
    },
    { planId: root.id, event: heard.id, input: limit.id }
  );
  assert.deepEqual(await state(), original);
  for (const file of [design, interactive, disabled]) {
    for (const token of [
      unsafe,
      privateText,
      'localStorage',
      'sessionStorage',
      'indexedDB',
      'XMLHttpRequest',
      'fetch('
    ])
      assert(!file.includes(token), token);
    assert(file.includes("default-src 'none'"));
  }
  assert(
    !design.includes('class Simulation') &&
      interactive.includes('class Simulation') &&
      !disabled.includes('class Simulation')
  );
  const body = await p.evaluate(async (salv) => {
    const selected = salv.behavior.behaviorCases.find((r) => r.name.includes('取得遗物'));
    const opts = {
      ...SB.deliveryDefaults,
      ids: [selected.planId],
      mode: 'interactive',
      sceneIds: [selected.sceneId],
      caseIds: [selected.id]
    };
    const data = SB.deliverySlice(salv, opts);
    if (data.behavior.behaviorPlans.length !== 8) throw Error('货舱依赖错误');
    return (await SB.renderDelivery(data, opts)).blob.text();
  }, X.preview(blank(), B.salvage()).result);
  assert(!body.includes('迟到的计时'));
  await done();
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 840 }, hasTouch: true });
  const requests = [],
    errors = [];
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'behavior-reader-'));
  try {
    await ctx.addInitScript(() => {
      window.writes = [];
      Object.defineProperty(Storage.prototype, 'setItem', { value: (key) => window.writes.push(key) });
      Object.defineProperty(Storage.prototype, 'removeItem', { value: (key) => window.writes.push(key) });
      Object.defineProperty(Storage.prototype, 'clear', { value: () => window.writes.push('clear') });
    });
    await ctx.route(/^https?:/, (route) => {
      requests.push(route.request().url());
      return route.abort();
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(5200);
    page.on('pageerror', (e) => {
      console.error(e.message, e.stack);
      errors.push(e.message);
    });
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('request', (r) => {
      if (!r.isNavigationRequest()) requests.push(r.url());
    });
    const shot = async (name) => {
      if (process.env.LD_SHOTS) {
        await page.waitForTimeout(140);
        await page.screenshot({ path: path.join(process.env.LD_SHOTS, 'sb-' + name + '.png') });
      }
    };
    const show = async (key, file) => {
      const location = path.join(dir, key + '.html');
      await fs.writeFile(location, file);
      await ctx.setOffline(!process.env.LD_WEBKIT);
      await page.goto(pathToFileURL(location).href);
      await ctx.setOffline(true);
      await page.waitForSelector('[data-ready=true]');
      assert.notEqual(await page.title(), 'bad');
    };
    const intact = async () => {
      assert.deepEqual(await page.evaluate(() => window.writes), []);
      assert.deepEqual(requests, []);
      assert.deepEqual(errors, []);
    };
    const tab = (k) => page.click('[data-tab="' + k + '"]');
    const kind = (k) => page.click('#kinds [data-kind="' + k + '"]');
    await show('design', design);
    assert.equal(await page.locator('#scene,#play,#inject,#value,#tests,[contenteditable]').count(), 0);
    assert.equal(await page.inputValue('#chart'), root.mainId);
    await shot('design');
    await page.tap('#graph [data-id="' + current.id + '"] rect');
    assert.match(await page.innerText('#info'), /在声源附近/);
    assert((await page.textContent('#info')).includes(unsafe));
    const trans = () => page.getAttribute('#graph', 'transform');
    const init = await trans();
    await page.click('#plus');
    assert.notEqual(await trans(), init);
    await page.click('#zoom');
    const box = await page.locator('#stage').boundingBox();
    await page.mouse.move(box.x + 80, box.y + 60);
    await page.mouse.down();
    await page.mouse.move(box.x + 140, box.y + 90, { steps: 5 });
    await page.mouse.up();
    assert.notEqual(await trans(), init);
    for (const [chart, expected] of [
      ['tree', '选择搜索方向'],
      ['rules', '距离'],
      ['sequence', '警报']
    ]) {
      await kind(chart);
      assert((await page.textContent('#graph')).includes(expected));
    }
    await tab('params');
    assert.match(await page.innerText('#params'), /听觉范围/);
    await tab('docs');
    assert.match(await page.innerText('#docs'), /转换表/);
    await tab('replay');
    await page.locator('#time').press('End');
    assert(+(await page.inputValue('#time')) > 0);
    await page.click('#playRecord');
    await page.waitForFunction(() => +document.querySelector('#time').value > 0);
    await page.click('#playRecord');
    assert.match(await page.innerText('#log'), /进入|决策|输入|巡逻/);
    await intact();
    console.log(
      'PASS standalone design file, touch details, graph pan/zoom, charts, parameters and history, inert markup and no simulation'
    );
    await show('live', interactive);
    assert.match(await page.innerText('#state'), /巡逻/);
    assert.deepEqual(await page.locator('#event option').evaluateAll((rows) => rows.map((r) => r.value)), [
      heard.id
    ]);
    assert.deepEqual(await page.locator('#parameter option').evaluateAll((rows) => rows.map((r) => r.value)), [
      limit.id
    ]);
    assert.equal(await page.inputValue('#value'), '10');
    await page.fill('#value', '2');
    await page.click('#apply');
    assert.match(await page.innerText('#vars'), /听觉范围（米）\s+2\b/);
    await page.click('#inject');
    assert.match(await page.innerText('#state'), /巡逻/);
    await page.click('#restart');
    assert.equal(await page.inputValue('#value'), '10');
    await page.click('#inject');
    assert.match(await page.innerText('#state'), /调查/);
    assert.match(await page.innerText('#decisions'), /6 ≤ 10|听见异响/);
    await page.click('#restart');
    await page.click('#step');
    await page.click('#step');
    assert.match(await page.innerText('#clock'), /^2 秒/);
    assert.match(await page.innerText('#state'), /调查/);
    await page.click('#play');
    await page.waitForFunction(() => document.querySelector('#clock').textContent.startsWith('2.'));
    await page.click('#play');
    const t = await page.innerText('#clock');
    await page.waitForTimeout(220);
    assert.equal(await page.innerText('#clock'), t);
    await page.click('#testBox summary');
    await page.click('#tests');
    await page.waitForSelector('#results article:nth-child(4)');
    const verdicts = await page
      .locator('#results article')
      .evaluateAll((rows) => rows.map((r) => [r.dataset.caseId, r.dataset.status]));
    assert.deepEqual(
      verdicts,
      d.behaviorCases.map((c) => [c.id, B.runCase(s, c.id).status])
    );
    assert.equal(await page.innerText('#clock'), t);
    await shot('live-dark');
    await page.setViewportSize({ width: 390, height: 820 });
    await page.selectOption('#scene', d.behaviorScenes[1].id);
    assert.match(await page.innerText('#clock'), /^0 秒/);
    await page.tap('#step');
    assert.match(await page.innerText('#clock'), /^1 秒/);
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot('live-phone');
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await intact();
    await show('hold', body);
    await tab('live');
    for (let i = 0; i < 5; i++) await page.tap('#step');
    await page.selectOption('#actor', { label: '潜水员' });
    await page.selectOption('#solution', { label: '开箱' });
    assert.equal(await page.innerText('#state'), '已停用');
    assert.match(await page.innerText('#decisions'), /中断/);
    await page.selectOption('#solution', { label: '照明' });
    assert.equal(await page.innerText('#state'), '警戒闪烁');
    await page.tap('#testBox summary');
    await page.tap('#tests');
    await page.waitForSelector('#results article[data-status=pass]');
    assert.equal(await page.locator('#results article').count(), 1);
    await intact();
    console.log('PASS offline six actors, keyed alarms and channel interruption across eight plans');
    await show('limited', disabled);
    assert.equal(await page.locator('[data-tab=live],[data-tab=replay]').count(), 0);
    await tab('docs');
    assert.match(await page.innerText('#docs'), /没有可启动的测试场景/);
    await intact();
    console.log(
      'PASS allowed events and temporary values, restart, pause, single step, seeded case verdicts, touch, read-only omissions, zero network and storage writes'
    );
  } finally {
    await ctx.close();
    await fs.rm(dir, { recursive: true, force: true });
  }
});
