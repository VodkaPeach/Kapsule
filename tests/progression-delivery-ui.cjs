const { open, suite, assert, reload } = require('./support/progression.cjs');
const fs = require('node:fs/promises');
const path = require('node:path');
async function run(browser, width) {
  const touch = width < 800;
  const {
    page: p,
    cmd,
    at,
    state,
    sample,
    activate,
    close
  } = await open(browser, { viewport: { width, height: touch ? 670 : 900 }, hasTouch: touch });
  await sample();
  const before = await state();
  const show = async () => {
    if (touch) {
      await at('more').tap();
      await at('deliver', undefined, '.pg-more').tap();
    } else await cmd('deliver');
    await p.waitForSelector('.pg-delivery[open]');
  };
  const root = p.locator('.pg-delivery[open]');
  const field = (k) => root.locator('[name="' + k + '"]');
  const select = (k, v) => field(k).selectOption(v);
  const action = (k) => cmd(k, undefined, '.pg-delivery');
  const status = () => root.locator('[role=status]').innerText();
  const fit = async () =>
    assert(
      await root.evaluate(
        (d) =>
          d.scrollWidth <= d.clientWidth + 1 &&
          d.querySelector('.pg-content').scrollWidth <= d.querySelector('.pg-content').clientWidth + 1 &&
          d.querySelector('footer').getBoundingClientRect().bottom <= innerHeight
      )
    );
  async function file(format, suffix) {
    await select('format', format);
    await fit();
    const pending = p.waitForEvent('download', { timeout: 18000 });
    await action('download');
    const dl = await pending;
    assert(dl.suggestedFilename().endsWith(suffix), dl.suggestedFilename());
    assert.match(await status(), /已生成/);
    return fs.readFile(await dl.path());
  }
  await show();
  await fit();
  assert.equal(await field('scope').inputValue(), 'growthGraphs');
  // Optionally keep the real downloads for independent checks outside the browser.
  if (!touch && process.env.PG_FILES) {
    const folder = process.env.PG_FILES;
    await fs.mkdir(folder, { recursive: true });
    const save = async (name, format, ext = format) => {
      await field('name').fill(name);
      const bytes = await file(format, '.' + ext);
      await fs.writeFile(path.join(folder, name + '.' + ext), bytes, { flag: 'wx' });
    };
    await select('scope', 'all');
    await select('fold', 'open');
    await field('checks').check();
    await field('report').check();
    for (const format of ['html', 'md', 'csv', 'xlsx', 'svg', 'pdf']) await save('沉船打捞', format);
    await save('沉船打捞', 'json', 'progression.json');
    await save('沉船打捞', 'png', 'zip');
    await save('公式', 'engine', 'progression.engine.json');
    await select('values', 'levels');
    await save('沉船打捞', 'engine', 'progression.engine.json');
    await select('scope', 'growthRange');
    await select('rangeKind', 'growthTracks');
    await field('from').fill('20');
    await field('to').fill('50');
    await save('区间', 'json', 'progression.json');
    await save('区间', 'xlsx');
    await select('scope', 'growthItems');
    await select('density', 'compact');
    await field('checks').uncheck();
    await field('report').uncheck();
    await save('研究', 'png');
    await action('close');
    assert.deepEqual(await state(), before);
    await show();
  }
  await field('name').fill('打捞评审');
  await select('scope', 'all');
  await select('fold', 'closed');
  await select('levels', 'marks');
  await field('checks').check();
  await field('report').check();
  assert.equal(await field('includeNotes').isChecked(), false);
  await action('savePreset');
  assert.match(await status(), /已将/);
  const one = (await state()).progression.growthPresets[0];
  assert.equal(one.name, '打捞评审');
  assert(one.report && one.checks && one.fold === 'closed');
  await select('density', 'detail');
  await action('savePreset');
  await field('name').fill('另一个版本');
  await action('copyPreset');
  assert.equal((await state()).progression.growthPresets.length, 2);
  p.once('dialog', (dialog) => dialog.accept());
  await action('removePreset');
  await action('close');
  assert.equal((await state()).progression.growthPresets.length, 1);
  await p.click('#btn-undo');
  assert.equal((await state()).progression.growthPresets.length, 2);
  await p.click('#btn-redo');
  await reload(p);
  await activate();
  await show();
  await select('preset', one.id);
  assert.equal(await field('density').inputValue(), 'detail');
  assert.equal(await field('fold').inputValue(), 'closed');
  assert(await field('checks').isChecked());
  const saved = await state();
  const doc = (await file('html', '.html')).toString();
  assert(doc.startsWith('<!doctype html>'));
  assert(doc.includes('走查报告'));
  assert(!doc.includes('另一个版本'));
  await select('scope', 'growthRange');
  await select('rangeKind', 'growthTracks');
  await field('from').fill('20');
  await field('to').fill('15');
  assert(await at('download', undefined, '.pg-delivery').isDisabled());
  await field('to').fill('50');
  await select('levels', 'all');
  const json = JSON.parse(await file('json', '.progression.json'));
  assert.equal(json.growthScope.to, 50);
  assert.equal(json.growthScope.from, 20);
  assert.equal(json.growthItems.length, 0);
  await select('format', 'engine');
  await select('values', 'levels');
  const engine = JSON.parse(await file('engine', '.progression.engine.json'));
  assert.equal(Object.keys(engine.growthTracks[0].levelValues).length, 31);
  if (!touch) {
    const csv = (await file('csv', '.csv')).toString();
    assert(csv.startsWith('\ufeff'));
    assert.equal(csv.match(/"等级体系",/g).length, 31);
    const md = (await file('md', '.md')).toString();
    assert(md.includes('潜水员等级'));
    assert((await file('xlsx', '.xlsx')).subarray(0, 2).toString() === 'PK');
    const svg = (await file('svg', '.svg')).toString();
    assert(svg.includes('潜水员等级') && svg.includes('最低'));
    assert((await file('pdf', '.pdf')).subarray(0, 5).toString() === '%PDF-');
    assert((await file('png', '.zip')).subarray(0, 2).toString() === 'PK');
    await select('scope', 'growthItems');
    await select('density', 'compact');
    await field('checks').uncheck();
    await field('report').uncheck();
    assert.equal((await file('png', '.png')).subarray(1, 4).toString(), 'PNG');
    await select('scope', 'all');
    await select('format', 'pdf');
    let downloads = 0;
    p.on('download', () => downloads++);
    // Cancel synchronously in the visible dialog before any asynchronous page is drawn.
    await root.evaluate((d) => {
      d.querySelector('[data-pg=download]').click();
      d.querySelector('[data-pg=cancelFile]').click();
    });
    assert.match(await status(), /已取消/);
    await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    assert.equal(downloads, 0);
  }
  await action('close');
  assert.deepEqual(await state(), saved);
  assert.deepEqual(saved.items, before.items);
  assert.deepEqual(saved.levelDesign, before.levelDesign);
  assert.deepEqual(saved.economy, before.economy);
  assert.deepEqual(saved.behavior, before.behavior);
  if (!touch) {
    const id = saved.progression.growthGraphs[0].id;
    await cmd('manage');
    await cmd('settings', id, '.pg-manager');
    await p.fill('dialog[open] form [name=name]', '工程学与装备打捞技术分支的进阶研发方案设计');
    await p.click('dialog[open] form button[type=submit]');
    await cmd('close', undefined, '.pg-manager');
    await p.selectOption('[data-field=graph]', { label: '沉船区域解锁' });
    await p.locator('.pg-node[aria-label=开放货舱探索]').click();
    await cmd('jump', undefined, '#pg-right');
    const bar = '#progression-tools';
    await cmd('navigate', undefined, bar);
    await cmd('trace', 'up', 'dialog[open]');
    for (const w of [1440, 1341, 1241, 1151, 1091, 1024, 961, 960, 821, 820, 481, 415, 390, 320]) {
      await p.setViewportSize({ width: w, height: 740 });
      assert(await p.locator(bar).evaluate((el) => el.clientWidth >= el.scrollWidth), String(w));
      assert(await at('back', undefined, bar).isVisible());
      if (w === 1024) {
        const glyph = (key) => at(key, undefined, bar).locator('svg path').getAttribute('d');
        assert.notEqual(await glyph('layout'), await glyph('manage'));
        assert.notEqual(await glyph('deliver'), await glyph('import'));
      }
      if (w <= 820) await cmd('more', undefined, bar);
      const root = w <= 820 ? '.pg-more' : bar;
      assert(await at('trace', 'clear', root).isVisible());
      assert(await at('deliver', undefined, root).isVisible());
      if (w <= 820) await cmd('close', undefined, '.pg-more');
    }
    await cmd('more', undefined, bar);
    await cmd('deliver', undefined, '.pg-more');
    await fit();
    await action('close');
    await cmd('more', undefined, bar);
    await cmd('trace', 'clear', '.pg-more');
    await cmd('back', undefined, bar);
    assert.equal(await p.locator('[data-field=graph] option:checked').innerText(), '沉船区域解锁');
  }
  await close();
  console.log('PASS', width, 'growth handoff, named settings and undo, file downloads and isolated reads');
}
suite(async (browser) => {
  for (const width of [1440, 360]) await run(browser, width);
});
