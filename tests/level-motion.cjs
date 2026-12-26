const { suite, open, assert, reload } = require('./support/level.cjs');
async function snap(p, key) {
  if (process.env.LD_SHOTS) {
    await p.waitForTimeout(80);
    await p.screenshot({ path: process.env.LD_SHOTS + '/' + key + '.png' });
  }
}
async function edit(b) {
  const { page: p, sample, done, state, click, point, drag, ok, cmd } = await open(b);
  await sample();
  const design = async () => (await state()).levelDesign;
  const base = await state(),
    d = base.levelDesign,
    fish = d.objects.find((o) => o.name === '巡游鱼 01'),
    second = d.objects.find((o) => o.name === '巡游鱼 02');
  const right = (key, v) => cmd(key, v, '#ld-right'),
    dialog = 'dialog[open] ';
  await click([29, 22]);
  await right('editRange', 'sight');
  await snap(p, 'ranged');
  await p.fill(dialog + '[name=radius]', '17');
  await ok();
  const local = async () => (await design()).objects.find((o) => o.id === fish.id);
  assert.equal((await local()).ranges[0].radius, 17);
  assert.deepEqual((await state()).items, base.items);
  await right('adoptRange', 'sight').then(() => {});
  assert.deepEqual((await state()).items, base.items);
  await right('inheritRange', 'sight');
  assert.equal((await local()).ranges, undefined);
  await right('editRange', '');
  await p.selectOption(dialog + '[name=shape]', 'polygon');
  await p.fill(dialog + 'textarea', '1,1\n2,2');
  await ok();
  assert.match(await p.innerText(dialog + '[role=alert]'), /三个/);
  await p.fill(dialog + 'textarea', '0,0\n2,1\n2,-1');
  await ok();
  assert.equal((await local()).ranges.length, 1);
  await right('copyRanges');
  await click([52, 32]);
  p.once('dialog', (x) => x.accept());
  await right('pasteRanges');
  assert.equal((await design()).objects.find((o) => o.id === second.id).ranges.length, 2);
  await right('restoreRanges');
  console.log(
    'PASS per-range edit, cancelled global change, inheritance, invalid polygon, component copy, paste and restore'
  );
  await right('drawFor', second.id);
  await click([49, 31]);
  await click([48, 27]);
  await cmd('finish', null, '#ld-options');
  await p.fill(dialog + '[name=name]', '水下折返');
  await p.fill(dialog + '[name=wait1]', '3');
  await p.selectOption(dialog + '[name=style]', 'smooth');
  await p
    .locator(dialog + '.ld-step')
    .nth(1)
    .locator('summary')
    .click();
  await p.fill(dialog + '[name=angle1]', '85');
  await p.fill(dialog + '[name=event1]', '靠近舱壁');
  await snap(p, 'waypoints');
  await ok();
  const r = (await design()).routes.at(-1);
  assert.equal(r.name, '水下折返');
  assert.equal(r.points.length, 3);
  assert.equal(r.points[1].wait, 3);
  assert.equal(r.points[1].angle, 85);
  const job = async (o) => (await design()).patrols.find((a) => a.objectId === o.id);
  assert.equal((await job(second)).routeId, r.id);
  await click([29, 22]);
  await right('patrol', fish.id);
  await p.selectOption(dialog + '[name=routeId]', r.id);
  await p.fill(dialog + '[name=delay]', '4');
  await ok();
  assert.equal((await job(fish)).routeId, r.id);
  assert.equal((await job(fish)).delay, 4);
  await right('routePoints', r.id);
  await drag(await point([49, 31]), await point([50, 30]));
  const changed = (await design()).routes.at(-1).points[1];
  assert(Math.abs(changed.x - 50) < 0.5 && Math.abs(changed.y - 30) < 0.5);
  await cmd('cancel', '', '#ld-options');
  await cmd('fit', '', '#ld-status');
  await click([29, 22]);
  await right('patrol', fish.id);
  await p.click(dialog + '[value=independent]');
  assert.notEqual((await job(fish)).routeId, r.id);
  assert.equal((await job(second)).routeId, r.id);
  await p.click('#btn-undo');
  assert.equal((await job(fish)).routeId, r.id);
  await p.keyboard.press('Control+k');
  await p.fill(dialog + '[type=search]', '水下折返');
  await p.press(dialog + '[type=search]', 'Enter');
  assert.equal(await p.evaluate(() => editor.ui.routeId), r.id);
  await cmd('nav', '', '#level-tools');
  await cmd('quick', 'routes', 'dialog[open]');
  await cmd('routeEdit', r.id, '#ld-bottom');
  await cmd('insert', '1', 'dialog[open]');
  await ok();
  assert.equal((await design()).routes.at(-1).points.length, 4);
  const prev = await state();
  await reload(p);
  await p.click('[data-area=level]');
  assert.deepEqual(await state(), prev);
  await done();
  console.log(
    'PASS create and drag route, per-point waits, signals and heading, sharing, fork, undo, search and persistence'
  );
}
suite(edit).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
