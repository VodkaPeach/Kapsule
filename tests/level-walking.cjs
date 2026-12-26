const { suite, open, assert } = require('./support/level.cjs');
const get = (p) =>
  p.evaluate(() => {
    const { w, playing, mode } = editor.ui.walk,
      q = w.q;
    return {
      mode,
      playing,
      t: q.t,
      pc: q.pc,
      queue: q.queue.length,
      items: q.items.size,
      resource: q.resources.get('氧气'),
      alarm: q.states.get('警报'),
      closed: q.paths.get(w.d.passages[0].id) === 'closed',
      area: q.areaId,
      exited: q.exited,
      pending: q.pending?.kind,
      cursor: w.cursor,
      end: w.atEnd,
      block: q.block,
      pos: q.pos,
      marks: w.checkpoints.length
    };
  });
const shot = async (p, name) => {
  if (!process.env.LD_SHOTS) return;
  await p.waitForTimeout(150);
  await p.screenshot({ path: process.env.LD_SHOTS + '/' + name + '.png' });
};
async function route(b) {
  const { page: p, sample, done, state, cmd } = await open(b);
  await sample();
  const initial = await state(),
    d = initial.levelDesign;
  const run = (k, v) => cmd('walk' + k, v, '#ld-bottom');
  await cmd('walk');
  await shot(p, 'walk-start');
  assert(await p.isDisabled('#btn-undo'));
  await p.keyboard.press('Control+z');
  await p.keyboard.press('Meta+Shift+z');
  assert.deepEqual((await state()).levelDesign, d);
  const before = await get(p);
  assert.equal(before.mode, 'route');
  assert.equal(before.t, 0);
  await p.selectOption('[name=walkRate]', '8');
  await run('Play');
  await p.waitForFunction(() => editor.ui.walk.w.q.t > 1);
  await run('Play');
  const paused = await get(p);
  assert(paused.t > 0 && paused.t < 34 && !paused.playing);
  await p.waitForTimeout(150);
  assert.equal((await get(p)).t, paused.t);
  await p.keyboard.press('Space');
  await p.waitForFunction(() => editor.ui.walk.w.q.exited, null, { timeout: 14000 });
  const after = await get(p);
  assert(after.items === 1 && after.alarm && after.closed && after.pc === 15);
  assert(Math.abs(after.resource - 84.8694) < 0.001);
  assert.match(await p.innerText('.ld-live-info'), /进舱门\s*关闭/);
  await shot(p, 'walk-escaped');
  const snap = await p.evaluate(() => editor.ui.walk.w.frames.findIndex((f) => f.q.pc === 6));
  const scrub = p.locator('[name=walkScrub]');
  await scrub.fill(String(snap));
  const checkpoint = await get(p);
  assert(!checkpoint.items && !checkpoint.closed && !checkpoint.alarm && !checkpoint.queue);
  await run('Save');
  await run('Next', '');
  const pickup = await get(p);
  assert(pickup.alarm && pickup.queue === 1 && !pickup.closed && pickup.items === 1);
  await run('Next', '');
  assert((await get(p)).closed);
  await run('Back', '');
  assert.deepEqual(await get(p), pickup);
  await run('Back', 'event');
  await run('Next', 'event');
  assert.deepEqual(await get(p), pickup);
  for (const mode of ['player', 'fog', 'dual']) {
    await p.selectOption('[name=walkView]', mode);
    await p.evaluate(() => editor.paint());
    await shot(p, 'walk-' + mode);
  }
  assert(
    await p.evaluate(() => {
      const p = editor.ui.walk,
        [x, y] = editor.camera().screen(p.w.q.pos),
        a = p.inset;
      return x < a.x || x > a.x + a.width || y < a.y || y > a.y + a.height;
    })
  );
  await p.selectOption('[name=walkView]', 'fog');
  await p.selectOption('[name=walkRestore]', '0');
  assert.deepEqual(await get(p), { ...checkpoint, marks: 1 });
  await p.evaluate(() => editor.paint());
  assert.equal(await p.evaluate(() => editor.ui.walk.fog.index), snap);
  await run('AllLogs');
  await p.locator('dialog[open] [data-ld=walkLog][data-val="0"]').click();
  assert.equal((await get(p)).t, 0);
  await p.selectOption('[name=walkRestore]', '0');
  await run('Wait');
  const alternate = await get(p);
  assert(alternate.end && !alternate.items && !alternate.queue && alternate.resource < checkpoint.resource);
  await run('Restart');
  assert.deepEqual(await get(p), before);
  await p.selectOption('[name=walkPlayer]', d.players[1].id);
  assert.equal((await get(p)).resource, 60);
  await cmd('walkSettings');
  await p.fill('dialog[open] [name=seed]', '重试样本');
  await p.click('dialog[open] [type=submit]');
  assert.equal(await p.evaluate(() => editor.ui.walk.w.q.seed), '重试样本');
  await cmd('closeDock');
  assert(await p.isEnabled('#btn-undo'));
  assert.deepEqual((await state()).levelDesign, d);
  console.log(
    'PASS walk playback, four views, exact rollback before and after delayed alarm, time scrub, marks, branch, seed, model and restart'
  );
  await done();
}
async function free(b) {
  const { page: p, sample, done, state, cmd, click } = await open(b);
  await sample();
  const d = (await state()).levelDesign;
  await cmd('walk');
  await p.selectOption('[name=walkMode]', 'free');
  await p.selectOption('[name=walkRate]', '4');
  for (const k of ['d', 'ArrowRight']) {
    const x = (await get(p)).pos[0];
    await p.keyboard.press(k);
    assert((await get(p)).pos[0] > x);
  }
  await click([13, 24]);
  await p.waitForFunction(() => !editor.ui.walk.playing);
  assert(Math.abs((await get(p)).pos[0] - 13) < 0.15);
  await click([14, 19]);
  await p.waitForFunction(() => !editor.ui.walk.playing);
  assert((await get(p)).pos[1] < 20);
  await click([22, 19]);
  await p.waitForFunction(() => !editor.ui.walk.playing);
  assert.match((await get(p)).block, /前方受阻/);
  await cmd('walkRestart');
  await p.selectOption('[name=walkMode]', 'topology');
  const take = (i) => cmd('walkPassage', d.passages[i].id, '#ld-bottom');
  await take(3);
  assert.equal((await get(p)).area, d.passages[3].to);
  await take(3);
  await take(0);
  await take(1);
  assert.equal((await get(p)).area, d.passages[1].to);
  await cmd('walkUse', d.triggers[0].event.objectId, '#ld-bottom');
  await cmd('walkWait', null, '#ld-bottom');
  await take(1);
  assert((await get(p)).closed);
  assert(await p.isDisabled('#ld-bottom [data-ld=walkPassage][data-val="' + d.passages[0].id + '"]'));
  await take(2);
  await cmd('walkUse', d.triggers[2].event.objectId, '#ld-bottom');
  assert((await get(p)).exited);
  await p.keyboard.press('Escape');
  assert.equal(await p.locator('.ld-walking').count(), 0);
  assert.deepEqual((await state()).levelDesign, d);
  console.log(
    'PASS WASD, arrows, pointer destination, blocked wall, three modes, cross-floor and alternate escape in the topology'
  );
  await done();
}
async function phone(b) {
  const {
    page: p,
    sample,
    done,
    point,
    cmd,
    state
  } = await open(b, { hasTouch: true, viewport: { width: 390, height: 844 } });
  await sample();
  await p.evaluate(() => {
    document.documentElement.dataset.theme = 'dark';
    editor.edit((d) => {
      d.triggers[0].condition = { op: 'text', text: '潜水手套能否打开锁扣？' };
    });
  });
  const d = (await state()).levelDesign;
  await p.tap('#level-tools [data-ld=walk]');
  await p.selectOption('[name=walkMode]', 'free');
  await p.selectOption('[name=walkRate]', '8');
  await p.touchscreen.tap(...(await point([13, 23])));
  await p.waitForFunction(() => !editor.ui.walk.playing);
  assert((await get(p)).pos[0] > 12.7);
  await p.tap('[data-ld=walkRestart]');
  await p.selectOption('[name=walkMode]', 'route');
  await p.tap('#ld-touch [data-ld=walkPlay]');
  await p.waitForFunction(() => editor.ui.walk.w.q.pending, null, { timeout: 12000 });
  assert.equal((await get(p)).pending, 'condition');
  await shot(p, 'walk-decision-mobile');
  await p.tap('#ld-bottom [data-ld=walkSave]');
  await p.tap('[data-ld=walkAnswer][data-val=no]');
  assert.equal((await get(p)).items, 0);
  assert.equal((await get(p)).pending, undefined);
  await p.selectOption('[name=walkRestore]', '0');
  await p.tap('[data-ld=walkAnswer][data-val=yes]');
  assert.equal((await get(p)).items, 1);
  await p.tap('#ld-touch [data-ld=right]');
  await shot(p, 'walk-phone-info');
  await p.tap('#ld-right [data-ld=dismiss]');
  await p.tap('#ld-touch [data-ld=closeDock]');
  assert.deepEqual((await state()).levelDesign, d);
  console.log('PASS 390px dark touch move, manual condition, alternate branch, live panel and exit');
  await done();
}
suite(async (b) => {
  await route(b);
  await free(b);
  await phone(b);
}).catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
