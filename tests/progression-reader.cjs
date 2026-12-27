const { open, suite, assert } = require('./support/progression.cjs');
const path = require('node:path');
const fs = require('node:fs/promises');
const os = require('node:os');
const { pathToFileURL } = require('node:url');

suite(async (browser) => {
  const { page, close, sample, state } = await open(browser);
  await sample();
  const before = await state();
  const files = await page.evaluate(() => {
    const s = structuredClone(K.projectView.get()),
      d = s.progression;
    const privateText = '内部试算，不可共享';
    d.growthItems[0].notes = privateText;
    d.growthCurves[0].markers = { 23: '允许进入甲板' };
    d.growthGraphs[0].description = privateText;
    s.items[0].attrs.push({ key: '来历', value: privateText, type: 'text' });
    d.growthVersions.push(PG.capture(s, { name: privateText, ids: [d.growthGraphs[0].id], version: true }));
    const a = PG.index(s),
      w = PG.newWalk(a, { planId: d.growthPlans[0].id });
    PG.applyWalk(a, w, a.steps(w.planId)[0], { plan: true });
    d.growthRuns.push(PG.archiveWalk(a, w, privateText));
    const make = (opt) =>
      PG.growthReader(
        LD.consume(PG.deliveryBook(PG.deliverySlice(s, { name: '沉船打捞', levels: 'first', ...opt })))
      );
    return {
      full: make({ checks: true }),
      report: make({ report: true, includeNotes: true }),
      limited: make({
        scope: 'growthRange',
        rangeKind: 'growthTracks',
        ids: [d.growthTracks[0].id],
        from: 20,
        to: 50
      }),
      hidden: make({ costs: false, effects: false, report: true, checks: true }),
      bad: make({ name: '</title><script>window.evil=1</script><img src="https://invalid.example/read">' })
    };
  });
  assert.deepEqual(await state(), before);
  await close();
  assert(!files.full.includes('内部试算，不可共享'));
  assert(!files.full.includes('允许进入甲板'));
  assert(files.report.includes('内部试算，不可共享'));
  assert(!files.hidden.includes('废金属 × 10'));
  assert(!files.hidden.includes('装备强化成本'));
  assert(!files.limited.includes('氧气瓶强化'));
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'pg-reader-'));
  try {
    for (const [key, value] of Object.entries(files))
      await fs.writeFile(path.join(root, key + '.html'), value);
    for (const width of [1440, 375]) {
      const narrow = width === 375,
        context = await browser.newContext({
          viewport: { width, height: 860 },
          offline: true,
          hasTouch: narrow
        });
      const requests = [],
        errors = [],
        p = await context.newPage();
      p.setDefaultTimeout(4100);
      p.on('request', (r) => {
        if (!r.url().startsWith('file:')) requests.push(r.url());
      });
      p.on('pageerror', (e) => errors.push(String(e)));
      p.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
      });
      // WebKit treats offline file: navigations as failed network loads. Block external
      // requests throughout and enable offline mode for every interaction.
      await context.route(/^https?:/, (route) => route.abort());
      const openFile = async (key) => {
        if (process.env.LD_WEBKIT) await context.setOffline(false);
        await p.goto(pathToFileURL(path.join(root, key + '.html')).href);
        if (process.env.LD_WEBKIT) await context.setOffline(true);
      };
      const tap = async (key, value = '') => {
        const b = p
          .locator('[data-cmd="' + key + '"]' + (value ? '[data-value="' + value + '"]' : ''))
          .first();
        if (narrow) await b.tap();
        else await b.click();
      };
      const main = () => p.innerText('main');
      const fit = async () =>
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      const choose = async (label) => {
        if (narrow) {
          const selector = p.locator('#choose-node'),
            id = await selector.locator('option').filter({ hasText: label }).first().getAttribute('value');
          await selector.selectOption(id);
        } else await p.locator('aside').getByRole('button', { name: label, exact: true }).click();
      };
      await openFile('full');
      assert.match(await main(), /基础工程学/);
      await fit();
      await choose('获得切割器');
      assert.match(await main(), /废金属 × 10/);
      assert.match(await main(), /救援任务/);
      await p.locator('.trace').getByRole('button', { name: '开放货舱探索' }).click();
      assert.equal(await p.innerText('h1'), '开放货舱探索');
      await p.locator('.trace').getByRole('button', { name: '获得切割器' }).click();
      await choose('氧气瓶强化');
      assert.equal(await p.locator('tbody tr').count(), 1);
      await tap('toggle');
      assert.equal(await p.locator('tbody tr').count(), 10);
      assert.match(await main(), /稀有核心/);
      await fit();
      await tap('page', 'values');
      await p.focus('#point');
      await p.keyboard.press('End');
      assert.match(await p.innerText('output'), /101 级 · 5050经验/);
      await p.click('#theme');
      await fit();
      await tap('page', 'rules');
      assert.match(await main(), /检查/);
      assert.match(await main(), /按比例保留 · 25%/);
      assert.match(await main(), /待解析/);
      await tap('page', 'walk');
      assert.match(await main(), /已有资格，废金属 8\/10，还差 2块/);
      await tap('next');
      assert.match(await main(), /可取得/);
      await tap('next');
      assert.match(await main(), /废金属 10 → 0块/);
      assert.match(await main(), /通行须在关卡中验证/);
      await tap('back');
      assert.match(await main(), /已完成 1 \/ 2 步/);
      await tap('try');
      assert.match(await main(), /获得切割器 0 → 1 级/);
      await tap('restart');
      assert.match(await main(), /废金属 8\/10/);
      await p.selectOption('#start', { index: 1 });
      await tap('next');
      assert.match(await main(), /获得切割器 0 → 1 级 · 外部授予 · 任务奖励/);
      for (let i = 0; i < 3; i++) await tap('next');
      assert.match(await main(), /方案已走完/);
      await p.selectOption('#start', { index: 2 });
      for (let i = 0; i < 4; i++) await tap('next');
      await p.locator('.run summary').click();
      await tap('end', 'death');
      assert.match(await main(), /3 级 · 250 经验/);
      await fit();
      if (process.env.LD_WEBKIT) await openFile('full');
      else await p.reload();
      await tap('page', 'walk');
      assert.match(await main(), /废金属 8\/10/);
      assert.equal(await p.evaluate(() => localStorage.length + sessionStorage.length), 0);
      await openFile('limited');
      assert.equal(await p.locator('[data-value=walk]').count(), 0);
      await tap('toggle');
      assert.equal(await p.locator('tbody tr').count(), 31);
      assert.match(await main(), /20–50 级/);
      await fit();
      await openFile('report');
      await tap('page', 'values');
      if (narrow) await p.selectOption('#choose-series', { label: '潜水员升级经验' });
      else await p.locator('aside button').filter({ hasText: '潜水员升级经验' }).first().click();
      await tap('toggle');
      assert.match(await main(), /允许进入甲板/);
      await fit();
      await openFile('hidden');
      assert.equal(await p.locator('[data-value=walk]').count(), 0);
      assert.equal(await p.locator('th').filter({ hasText: '成本' }).count(), 0);
      await openFile('bad');
      assert.equal(await p.evaluate(() => window.evil), undefined);
      assert.equal(await p.locator('img').count(), 0);
      assert.match(await main(), /基础工程学/);
      await fit();
      assert.deepEqual(errors, []);
      assert.deepEqual(requests, []);
      await context.close();
    }
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
  console.log(
    'PASS disconnected single-file reader, safe text and scope, dependency tracing, levels, curves, three plans and replay on wide and touch screens'
  );
});
