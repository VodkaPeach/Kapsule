const { suite, open, assert, reload } = require('./support/level.cjs');
const shots = process.env.LD_SHOTS;
const snap = async (p, name) => {
  if (shots) await p.screenshot({ path: shots + '/' + name + '.png' });
};
async function batch(b) {
  const { page: p, cmd, sample, state, ok, done } = await open(b);
  await sample();
  const before = await state(),
    d = async () => (await state()).levelDesign;
  const fish = before.items.find((i) => i.title === '巡游鱼'),
    rock = before.items.find((i) => i.title === '岩石');
  const rows = (s) => s.objects.filter((o) => o.capsuleId === fish.id);
  const inDialog = (k) => cmd(k, null, 'dialog[open]');
  const filter = () => cmd('filterObjects', '', '#level-tools');
  const options = (k, v) => p.selectOption('dialog[open] [name=' + k + ']', v);
  const count = (n) =>
    p.waitForFunction((n) => document.querySelectorAll('.ld-batch-list input:checked').length === n, n);
  await filter();
  await options('capsuleId', fish.id);
  await options('groupId', fish.groupId);
  await count(3);
  await options('override', 'yes');
  await count(1);
  await options('override', '');
  await p.fill('dialog[open] [name=attribute]', '移动速度');
  await count(3);
  await snap(p, 'batch');
  await inDialog('saveFilter');
  await p.fill('dialog[open].map-dialog [name=value]', '敌人速度');
  await ok();
  const saved = await d();
  assert.equal(saved.filters.at(-1).capsuleId, fish.id);
  await inDialog('clearFilter');
  await options('saved', saved.filters.at(-1).id);
  await count(3);
  await inDialog('batch');
  await options('property', 'attr/移动速度');
  assert.match(await p.innerText('#ld-batch-field'), /混合值/);
  await p.fill('#ld-batch-field [name=value]', '0.7');
  await ok();
  assert.deepEqual(
    rows(await d()).map((r) => r.attrs.移动速度),
    ['0.7', '0.7', '0.7']
  );
  assert.deepEqual((await state()).items, before.items);
  await p.click('#btn-undo');
  assert.deepEqual(await d(), saved);
  await p.click('#btn-redo');
  await filter();
  await count(3);
  await inDialog('batch');
  await options('property', 'attr/移动速度');
  await p.check('dialog[open] [name=reset]');
  await ok();
  assert(rows(await d()).every((o) => o.attrs?.移动速度 == null));
  await p.click('#btn-undo');
  await filter();
  await inDialog('replace');
  await options('target', rock.id);
  assert.match(await p.innerText('#ld-replace-report'), /覆盖 · 移动速度/);
  await ok();
  assert.equal(rows(await d()).length, 3);
  await snap(p, 'replace');
  await p.check('dialog[open] [name=confirm]');
  await ok();
  const altered = await d();
  assert.equal(rows(altered).length, 0);
  for (const r of rows(saved)) {
    const a = altered.objects.find((o) => o.id === r.id);
    assert.equal(a.capsuleId, rock.id);
    assert.equal(a.attrs?.移动速度, undefined);
    assert.deepEqual([a.x, a.y, a.angle], [r.x, r.y, r.angle ?? fish.appearance?.angle ?? 0]);
  }
  await p.click('#btn-undo');
  assert.equal(rows(await d()).length, 3);
  await p.click('[data-area=graph]');
  await p.click('#tab-groups');
  await p.click('[data-group-id="' + fish.groupId + '"] [data-grp-del]');
  assert.equal((await d()).filters.at(-1).groupId, '');
  await p.click('#btn-undo');
  assert.equal((await d()).filters.at(-1).groupId, fish.groupId);
  await done();
  console.log(
    'PASS reusable multi-floor filters, mixed overrides, batch restore, replacement review and single undo'
  );
}
async function travel(b) {
  const { page: p, cmd, sample, state, ok, click, done } = await open(b);
  await sample();
  const d = async () => (await state()).levelDesign,
    initial = await d(),
    size = initial.objects.length;
  const slots = async () => (await d()).palettes[0].slots,
    slot = (i) => p.locator('#ld-hotbar [data-ld=barSlot][data-val="' + i + '"]');
  const start = await slots();
  await p.keyboard.press('1');
  await click([23, 5]);
  await p.keyboard.press('2');
  await click([26, 6]);
  await p.keyboard.press('7');
  await click([28, 13]);
  const result = await d();
  assert.equal(result.objects.length, size + 2 + initial.kits[0].members.length);
  assert.equal(result.objects[size].capsuleId, start[0].ref);
  assert.equal(result.objects[size + 1].capsuleId, start[1].ref);
  await p.keyboard.press('Escape');
  const card = p.locator('#ld-left [data-item="' + start[2].ref + '"]');
  // Native WebKit headless does not fire dragstart consistently for file: URLs.
  if (!process.env.LD_WEBKIT) {
    await card.dragTo(slot(8));
    assert.deepEqual((await slots())[8], start[2]);
    await slot(8).dragTo(slot(0));
    assert.deepEqual((await slots())[8], start[0]);
    await slot(8).dragTo(p.locator('#ld-board'));
    assert.equal((await slots())[8], null);
    assert.equal((await d()).objects.length, result.objects.length);
    assert.equal((await state()).items.length, 10);
  }
  await cmd('bars', '', '#ld-hotbar');
  await p.selectOption('dialog[open] [name=bar]', '@new');
  await p.fill('dialog[open] [name=name]', '甲板');
  await p.selectOption('dialog[open] [name=slot0]', 'k' + initial.kits[0].id);
  await ok();
  assert.equal((await d()).palettes.length, 2);
  assert.match(await slot(0).getAttribute('title'), /货舱/);
  await cmd('barToggle');
  assert(await slot(0).isHidden());
  console.log(
    'PASS hotbar presets and continuous placement via number keys' +
      (process.env.LD_WEBKIT ? '' : ' with library drag, swap, remove')
  );
  const pose = () =>
    p.evaluate(() => {
      const { x, y, z } = editor.camera();
      return [x, y, z];
    });
  const old = await pose();
  await cmd('nav', '', '#level-tools');
  await cmd('save', null, 'dialog[open]');
  await ok();
  const site = (await d()).bookmarks[0];
  assert.deepEqual([site.x, site.y, site.z], old);
  await p.selectOption('dialog[open] [name=size]', '210');
  await cmd('close', null, 'dialog[open]');
  const map = p.locator('#ld-mini canvas');
  assert((await map.boundingBox()).width >= 200);
  await map.click({ position: { x: 48, y: 52 } });
  assert.notDeepEqual(old, await pose());
  await cmd('nav', '', '#level-tools');
  await cmd('jump', site.id, 'dialog[open]');
  assert.deepEqual(await pose(), old);
  await p.keyboard.press('Control+k');
  await p.fill('dialog[open] input[type=search]', '上甲板 巡游鱼');
  await p.press('dialog[open] input[type=search]', 'Enter');
  assert.equal(await p.inputValue('#level-tools [name=floor]'), initial.floors[1].id);
  await cmd('back', '', '#ld-options');
  assert.deepEqual(await pose(), old);
  await cmd('tab', 'layers');
  await cmd('newScheme');
  await ok();
  const scheme = (await d()).schemes[0],
    layer = scheme.states[0];
  await cmd('layerHide', layer.id);
  await cmd('scheme', scheme.id);
  assert.equal((await d()).layers.find((a) => a.id === layer.id).hidden, layer.hidden);
  const saved = await state();
  await reload(p);
  await p.click('[data-area=level]');
  assert.deepEqual(await state(), saved);
  await done();
  console.log('PASS minimap jump, bookmark restore, cross-floor search and back, layer presets and reload');
}
async function compact(b) {
  const {
    page: p,
    sample,
    state,
    done
  } = await open(b, { viewport: { width: 390, height: 844 }, hasTouch: true, colorScheme: 'dark' });
  await sample();
  const tap = (k, root = '') =>
    p
      .locator(root + ' [data-ld="' + k + '"]:visible')
      .first()
      .tap();
  await tap('barToggle');
  await tap('barSlot');
  await p.touchscreen.tap(178, 327);
  assert.equal((await state()).levelDesign.objects.length, 99);
  await tap('finish', '#ld-touch');
  await tap('barToggle');
  await tap('mapToggle');
  await p.locator('#ld-mini canvas').tap();
  await tap('nav', '#level-tools');
  await tap('filter', 'dialog[open]');
  await snap(p, 'filter390');
  await tap('close', 'dialog[open]');
  await p.selectOption('#level-tools [name=view]', 'topology');
  await tap('passage', '#ld-options');
  await snap(p, 'passage390');
  await p.locator('dialog[open] [data-cancel]').tap();
  for (const w of [320, 390, 768, 1024, 1440]) {
    await p.setViewportSize({ width: w, height: w < 900 ? 844 : 768 });
    for (const view of ['plane', 'topology', 'world']) {
      await p.selectOption('#level-tools [name=view]', view);
      assert(
        await p.evaluate(() =>
          ['.subbar', '#level-tools', '#ld-options'].every((k) => {
            const el = document.querySelector(k);
            return el.scrollWidth <= el.clientWidth + 1;
          })
        ),
        w + ' ' + view
      );
    }
  }
  await done();
  console.log('PASS touch slot placement, minimap, filter and passage dialogs, five widths and three views');
}
suite(async (b) => {
  await batch(b);
  await travel(b);
  await compact(b);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
