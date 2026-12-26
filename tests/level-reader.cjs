const { suite, open, assert } = require('./support/level.cjs');
const os = require('node:os');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
async function reader(browser) {
  const { page: p, sample, state, done } = await open(browser);
  await sample();
  const before = await state();
  const { full, part, levels, scales } = await p.evaluate(async () => {
    const s = structuredClone(editor.sc.s),
      L = LD,
      d = s.levelDesign;
    d.runs.push(...L.consume(L.runCases(s, d.cases)).map((a) => a.run));
    const ocean = L.addLevel(d, { name: '海面' }),
      floor = d.floors.at(-1);
    const port = {
      id: L.id(),
      levelId: ocean.id,
      floorId: floor.id,
      name: '浮标',
      x: 5,
      y: -6,
      enabled: false
    };
    Object.assign(d.portals[0], {
      targetId: port.id,
      enabled: true,
      returnable: true,
      condition: '浮标还在吗？'
    });
    d.portals.push(port);
    const actor = structuredClone(d.players[0]);
    Object.assign(actor, {
      id: L.id(),
      name: '通路测试',
      objectId: '',
      areaId: '',
      x: d.portals[0].x,
      y: d.portals[0].y
    });
    d.players.push(actor);
    const sc = L.scene(s);
    const opt = L.deliveryOptions(sc, { levelIds: [ocean.id] });
    opt.views = Object.keys(L.outputViews);
    opt.include.ranges = opt.include.grid = true;
    const sentinel = '</script><script>document.title="误执行"<\/script> & <img src="bad">';
    opt.name = sentinel;
    d.objects.find((o) => o.name === '巡游鱼 01').notes = sentinel;
    const full = await L.deliveryFile(s, opt, 'html');
    const partial = L.deliveryOptions(sc, d.deliveries[0]);
    const part = await L.deliveryFile(s, partial, 'html');
    return {
      full: await full.blob.text(),
      part: await part.blob.text(),
      levels: d.levels.map((a) => a.id),
      scales: d.floors.map((f) => f.id)
    };
  });
  assert(!full.includes('res://salvage'));
  assert(!part.includes('上甲板') && !part.includes('海面'));
  assert.deepEqual((await state()).levelDesign, before.levelDesign);
  await done();
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'kapsule-reader-'));
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, hasTouch: true });
  try {
    // WebKit's transport also blocks file: navigation in offline mode. Deny HTTP(S)
    // throughout loading, then switch that context to offline for interaction as well.
    if (process.env.LD_WEBKIT) await ctx.route(/^https?:/, (route) => route.abort());
    else await ctx.setOffline(true);
    const q = await ctx.newPage();
    q.setDefaultTimeout(4500);
    const errors = [],
      requests = [];
    q.on('request', (r) => {
      if (!r.url().startsWith('file:') && !r.url().startsWith('data:') && !r.url().startsWith('blob:'))
        requests.push(r.url());
    });
    q.on('pageerror', (e) => {
      errors.push(String(e));
      console.error(e.message);
    });
    q.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    const shot = async (name) => {
      if (!process.env.LD_SHOTS) return;
      await q.waitForTimeout(250);
      await q.screenshot({ path: path.join(process.env.LD_SHOTS, 'ld06-reader-' + name + '.png') });
    };
    async function show(k, data) {
      const file = path.join(dir, k + '.html');
      await fs.writeFile(file, data);
      if (process.env.LD_WEBKIT) await ctx.setOffline(false);
      await q.goto(pathToFileURL(file).href);
      if (process.env.LD_WEBKIT) await ctx.setOffline(true);
      await q.locator('#content h2').waitFor();
      assert(await q.isVisible('#board'));
    }
    const read = () => q.innerText('#status');
    await show('walk', full);
    assert.match(await q.title(), /^<\/script>.*Kapsule/);
    assert.equal(await q.locator('#level option').count(), 2);
    await q.selectOption('#floor', scales[1]);
    assert.match(await q.innerText('#content'), /上甲板/);
    await q.selectOption('#floor', scales[0]);
    await q.click('[data-tab=layers]');
    const enemies = q.locator('.toggle').filter({ hasText: '敌人与角色' }).locator('input');
    await enemies.uncheck();
    assert(!(await enemies.isChecked()));
    await enemies.check();
    await q.click('[data-tab=info]');
    await q.getByRole('button', { name: '巡游鱼 01' }).click();
    assert.match(await q.innerText('#content'), /移动速度/);
    assert.equal(await q.locator('#content img').count(), 0);
    await q.click('#fit');
    await q.click('#play');
    await q.waitForTimeout(330);
    await q.click('#play');
    assert(Number(await q.inputValue('#scrub')) > 0.02);
    await q.click('#restart');
    await q.click('#next');
    assert.equal(await q.inputValue('#scrub'), '1');
    await q.click('#in');
    await q.click('#out');
    await q.click('#fit');
    await shot('map');
    for (const view of ['topology', 'events', 'world']) {
      await q.selectOption('#view', view);
      await q.locator('#graph [data-node]').first().click();
      assert(await q.isVisible('#content h2'));
      await shot(view);
    }
    await q.selectOption('#level', levels[1]);
    assert.equal(await q.inputValue('#floor'), scales[2]);
    await q.selectOption('#level', levels[0]);
    await q.selectOption('#view', 'plane');
    await q.click('[data-tab=report]');
    assert.match(await q.innerText('#content'), /轻装潜行.*|84\.87/);
    console.log(
      'PASS offline HTML, inert names and notes, layer display, selection, patrol, four views and level switching'
    );
    await q.selectOption('#mode', 'record');
    await q.click('#next');
    assert.match(await read(), /氧气/);
    await q.focus('#scrub');
    await q.keyboard.press('End');
    assert.match(await read(), /84\.87/);
    await q.click('#back');
    await q.selectOption('#run', { index: 2 });
    assert.equal(await q.inputValue('#scrub'), '0');
    await q.selectOption('#mode', 'walk');
    await q.click('#next');
    const first = Number(await q.inputValue('#scrub'));
    assert(first > 0);
    await q.click('#back');
    assert(+(await q.inputValue('#scrub')) < first);
    await q.click('#restart');
    for (let i = 0; i < 16 && (await q.isEnabled('#next')); i++) await q.click('#next');
    assert.match(await read(), /已撤离.*94\.89.*84\.87/);
    await q.click('#theme');
    await shot('exit');
    await q.selectOption('#journey', '');
    await q.selectOption('#player', { label: '通路测试' });
    await q.click('[data-do=portal]');
    assert.match(await q.innerText('#options'), /浮标/);
    await q.click('[data-do=answer][data-key=yes]');
    assert.equal(await q.inputValue('#level'), levels[1]);
    await q.click('[data-do=portal]');
    assert.equal(await q.inputValue('#level'), levels[0]);
    console.log(
      'PASS three saved runs, scrub to end, decision, automatic exit, player resources, free walk and two-way portal'
    );
    await q.setViewportSize({ width: 390, height: 844 });
    await q.selectOption('#mode', 'patrol');
    await q.tap('[data-tab=layers]');
    await enemies.tap();
    assert(!(await enemies.isChecked()));
    await enemies.tap();
    await q.tap('#next');
    assert.equal(await q.inputValue('#scrub'), '1');
    await q.tap('#fit');
    await q.tap('[data-tab=info]');
    await q.tap('#board');
    await shot('touch');
    assert.equal(await q.evaluate(() => document.documentElement.scrollWidth), 390);
    assert.equal(await q.evaluate(() => localStorage.length), 0);
    await show('part', part);
    assert.equal(await q.locator('#mode option').count(), 1);
    assert.equal(await q.locator('#level option').count(), 1);
    assert.equal(await q.locator('#floor option').count(), 1);
    assert.match(await q.innerText('#content'), /局部资料/);
    await shot('partial');
    assert.deepEqual(requests, []);
    assert.deepEqual(errors, []);
    console.log(
      'PASS narrow touch, scoped reader with disabled incomplete simulations, no network or storage writes'
    );
  } finally {
    await ctx.close();
    await fs.rm(dir, { recursive: true, force: true });
  }
}
suite(reader).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
