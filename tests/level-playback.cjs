const { suite, open, assert } = require('./support/level.cjs');
async function snap(p, key) {
  if (process.env.LD_SHOTS) {
    await p.waitForTimeout(70);
    await p.screenshot({ path: process.env.LD_SHOTS + '/' + key + '.png' });
  }
}
const ready = (p) => p.waitForFunction(() => editor.ui.preview?.computing === false);
const seek = (p, t) => p.locator('[name=scrub]').fill(String(t));
const sampleTime = (p) =>
  p.evaluate(() => {
    const s = editor.ui.preview;
    const positions = [...s.poses.values()].map((o) => ({ x: o.x, y: o.y, angle: o.angle, wait: o.waiting }));
    const first = [...s.poses.values()][0],
      v = first.ranges[0];
    return {
      positions,
      ideal: LD.inRange(null, first, v, [33, 32]),
      actual: LD.inRange(s.world, first, v, [33, 32]),
      groups: s.groups.map((o) => [o.time, o.p, o.slot]),
      n: s.summoned.length,
      warnings: s.warnings.map((w) => w.message)
    };
  });
async function playback(b) {
  const { page: p, sample, cmd, point, drag, done, state, field, selected } = await open(b);
  await sample();
  const start = await state(),
    before = start.levelDesign;
  const dock = (cmdName, v) => cmd(cmdName, v, '#ld-bottom');
  const play = async () => {
    await cmd('preview', null, '#level-tools');
    await ready(p);
  };
  await play();
  await seek(p, 1);
  await snap(p, 'patrol');
  const once = await sampleTime(p);
  assert(once.positions[0].wait && !once.positions[1].wait);
  assert.equal(once.positions[0].angle, 68);
  assert(once.ideal && !once.actual);
  assert.equal(once.n, 4);
  assert.deepEqual(once.warnings, []);
  assert.match(await p.innerText('.ld-generated-total'), /4 组/);
  await seek(p, 5);
  const opposite = await sampleTime(p);
  assert(!opposite.positions[0].wait && opposite.positions[1].wait);
  await seek(p, 1);
  assert.deepEqual(await sampleTime(p), once);
  await p.selectOption('[name=previewRate]', '4');
  await dock('previewPlay');
  await p.waitForFunction(() => editor.ui.preview.t > 1.2);
  await dock('previewPlay');
  assert.equal(await p.evaluate(() => editor.ui.preview.playing), false);
  await dock('seek', 0);
  assert.equal(await p.evaluate(() => editor.ui.preview.t), 0);
  await field('[name=previewSeed]', '1024');
  await ready(p);
  const changed = await sampleTime(p);
  assert.notDeepEqual(changed.groups, once.groups);
  await field('[name=previewSeed]', '1962');
  await ready(p);
  assert.deepEqual((await sampleTime(p)).groups, once.groups);
  await p.selectOption('[name=previewRange]', 'ideal');
  await p.selectOption('[name=previewRange]', 'both');
  await drag(await point([29, 22]), await point([33, 24]));
  await p.keyboard.press('Delete');
  await dock('closeDock');
  assert.deepEqual(await state(), start);
  await cmd('fit', null, '#ld-status');
  await drag(await point([31, 27]), await point([25, 28]));
  await play();
  await seek(p, 1);
  const moved = await sampleTime(p);
  assert(moved.ideal && moved.actual);
  await snap(p, 'no-rock');
  await dock('closeDock');
  await p.click('#btn-undo');
  assert.deepEqual((await state()).levelDesign.objects, before.objects);
  console.log(
    'PASS parallel patrols, reversible clock, rates, captions, deterministic seeds, blocked and unobstructed sight, preview isolation'
  );
  await play();
  p.once('dialog', (d) => d.dismiss());
  await dock('fixSpawn');
  assert.deepEqual((await state()).levelDesign.objects, before.objects);
  p.once('dialog', (d) => d.accept());
  await dock('fixSpawn');
  const fixed = (await state()).levelDesign;
  assert.equal(fixed.objects.length, before.objects.length + 4);
  assert.deepEqual(fixed.generators, before.generators);
  assert.equal((await selected()).length, 4);
  await p.click('#btn-undo');
  assert.deepEqual((await state()).levelDesign.objects, before.objects);
  console.log('PASS cancel and confirm materialization, rule retained, one whole undo');
  const rid = before.routes[0].id;
  await cmd('checks', null, '#level-tools');
  await p
    .getByText(/未发现问题/)
    .first()
    .waitFor();
  await dock('openDock', 'routes');
  await dock('routeEdit', rid);
  await p.fill('dialog[open] [name=x1]', '44');
  await p.click('dialog[open] [type=submit]');
  await play();
  assert((await sampleTime(p)).warnings.length > 0);
  await cmd('previewProblem', 0, '#ld-options');
  assert.equal(await p.evaluate(() => editor.ui.problem.code), 'blocked-route');
  assert(Math.abs((await p.evaluate(() => editor.camera().x)) - 41) < 1);
  await snap(p, 'route-check');
  await dock('checkNow');
  await p.waitForFunction(() => editor.ui.report?.running === false);
  assert.match(await p.innerText('#ld-bottom'), /阻挡敌人/);
  await dock('issue', 0);
  await dock('closeDock');
  await p.click('#btn-undo');
  assert.deepEqual((await state()).levelDesign.routes, before.routes);
  await done();
  console.log('PASS locate exact wall from preview, rerun spatial checks, return to drawing and undo');
}
async function generators(b) {
  const { page: p, cmd, state, sample, done, click } = await open(b);
  await sample();
  const base = (await state()).levelDesign;
  const dock = (key, val) => cmd(key, val, '#ld-bottom');
  await cmd('nav', null, '#level-tools');
  await cmd('quick', 'generators', 'dialog[open]');
  await dock('spawnNew');
  await click([20, 20]);
  const dialog = 'dialog[open] ',
    el = (k) => dialog + '[name="' + k + '"]';
  await p.fill(el('name'), '稀有补给');
  await p.selectOption(el('source'), 'candidates');
  await p.fill(el('points'), '24,21\n23,24\n28,19');
  await p.selectOption(el('draw'), 'weighted');
  await p.selectOption(el('target'), 'k' + base.kits[0].id);
  await cmd('addSlot', null, 'dialog[open]');
  await p.locator(el('weight')).last().fill('3');
  await p.selectOption(el('trigger'), 'event');
  await p.fill(el('event'), '开箱');
  await p.check(el('loop'));
  await p.fill(el('waves'), '2');
  await p.fill(el('min'), '2');
  await snap(p, 'generator');
  await p.click(dialog + '[value=save]');
  assert.match(await p.innerText(dialog + '[role=alert]'), /最少/);
  await p.fill(el('max'), '2');
  await p.fill(el('gap'), '2');
  await p.click(dialog + '[value=preview]');
  await ready(p);
  const saved = (await state()).levelDesign.generators.at(-1);
  assert.equal(saved.pool[0].type, 'kit');
  assert.equal(saved.pool[1].weight, 3);
  assert.equal(saved.waves, 2);
  assert.equal(saved.event, '开箱');
  assert.equal(saved.points.length, 3);
  assert.equal((await sampleTime(p)).groups.length, 2);
  await p.uncheck('[data-bind=previewTrigger]');
  await ready(p);
  assert.equal((await sampleTime(p)).n, 0);
  assert.match(await p.innerText('#ld-bottom'), /等待事件/);
  await dock('openDock', 'generators');
  await dock('generator', saved.id);
  await p.selectOption(el('trigger'), 'timer');
  await p.selectOption(el('source'), 'route');
  await p.fill(el('delay'), '6');
  await p.click(dialog + '[value=preview]');
  await ready(p);
  assert.equal((await sampleTime(p)).n, 0);
  await seek(p, 8);
  assert((await sampleTime(p)).n > 0);
  await dock('openDock', 'generators');
  p.once('dialog', (d) => d.accept());
  await dock('dropGenerator', saved.id);
  const after = (await state()).levelDesign;
  assert.deepEqual(after.generators, base.generators);
  assert.deepEqual(after.objects, base.objects);
  await done();
  console.log(
    'PASS author weighted kit and point pool, invalid bounds, event trigger, timer, route spawn and remove without placement'
  );
}
async function touch(b) {
  const {
    page: p,
    state,
    sample,
    done
  } = await open(b, {
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    colorScheme: 'dark'
  });
  await sample();
  await p.evaluate(() => {
    document.documentElement.dataset.theme = 'dark';
    editor.invalidate();
  });
  const base = await state();
  const tap = (root, key) =>
    p
      .locator(root + ' [data-ld=' + key + ']:visible')
      .first()
      .tap();
  await tap('#level-tools', 'preview');
  await ready(p);
  await snap(p, 'patrol-phone');
  await tap('#ld-bottom', 'previewPlay');
  await p.waitForFunction(() => editor.ui.preview.t > 0.1);
  await tap('#ld-touch', 'previewPlay');
  assert(!(await p.evaluate(() => editor.ui.preview.playing)));
  const r = await p.locator('[name=scrub]').boundingBox();
  await p.touchscreen.tap(r.x + r.width * 0.5, r.y + r.height / 2);
  assert(Math.abs((await p.evaluate(() => editor.ui.preview.t)) - 30) < 3);
  await tap('#ld-touch', 'right');
  await snap(p, 'patrol-phone-right');
  await tap('#ld-right', 'dismiss');
  await tap('#ld-touch', 'closeDock');
  assert.deepEqual(await state(), base);
  await done();
  console.log('PASS touch playback, slider, telemetry drawer, close, no design changes');
}
async function heavy(b) {
  const { page: p, sample, done, cmd, state } = await open(b);
  await sample();
  await p.evaluate(() =>
    editor.edit((d) => {
      const a = d.generators[0];
      Object.assign(a, { min: 50000, max: 50000, limit: 0, skipAreas: [a.areaId] });
    })
  );
  const base = await state();
  await cmd('preview', null, '#level-tools');
  await cmd('cancelSimulation', null, '#ld-bottom');
  await ready(p);
  assert.match(await p.innerText('#ld-bottom'), /已取消计算/);
  assert.equal((await sampleTime(p)).n, 0);
  assert(await p.locator('#ld-bottom [data-ld=fixSpawn]').isDisabled());
  await cmd('closeDock', null, '#ld-bottom');
  assert.deepEqual(await state(), base);
  await done();
  console.log('PASS interrupt constrained 50,000-group preview and discard every speculative result');
}
suite(async (b) => {
  await playback(b);
  await generators(b);
  await touch(b);
  await heavy(b);
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
