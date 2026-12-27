'use strict';
const { assert, suite, open, reload, upload } = require('./support/behavior.cjs');
suite(async (browser) => {
  const { p, ld, cmd, top, form, input, fill, apply, done, state, behavior, locator, node } = await open(
    browser,
    { hasTouch: true }
  );
  const shot = async (name) => {
    if (process.env.LD_SHOTS) {
      await p.waitForTimeout(160);
      await p.screenshot({ path: process.env.LD_SHOTS + '/' + name + '.png' });
    }
  };
  const choose = async (button) => {
    await require('./foundation.cjs').activate(p, 'behavior');
    await top('more');
    await cmd('jointSample', null, '.sb-menu');
    await form({}, button);
    await apply();
  };
  await choose('scene');
  await choose('ok');
  const src = await state();
  assert.equal(src.behavior.behaviorLinks.length, 7);
  await p.click('[data-area=level]');
  await ld.click([52, 32]);
  const target = (await ld.selected())[0],
    pose = () =>
      p.evaluate(() => {
        const { x, y, z } = editor.camera();
        return { x, y, z };
      });
  assert.equal(target.name, '巡游鱼 02');
  const camera = await pose();
  await ld.cmd('behavior', target.id);
  await shot('joint-editor');
  const entry = () => input('joinWalk');
  assert(await entry().isChecked());
  await entry().uncheck();
  assert.equal((await behavior()).behaviorOverrides[0].walk, false);
  await p.click('#btn-undo');
  assert(await entry().isChecked());
  await fill('instanceValue', 4);
  const point = src.behavior.behaviorLinks.find((a) => a.kind === 'point');
  await cmd('jointLink', point.id, '#sb-right');
  await form({ px: 55.25 });
  const links = async () => (await behavior()).behaviorLinks;
  assert.equal((await links()).find((a) => a.kind === 'point').px, 55.25);
  await p.click('#btn-undo');
  assert.equal((await links()).find((a) => a.kind === 'point').px, 54);
  await cmd('jointLink', '', '#sb-right');
  await form({ kind: 'set', key: '试投', inputId: { label: '声源距离（米）' }, value: 9 });
  const made = (await links()).at(-1);
  assert.equal(made.kind, 'set');
  assert.equal(made.value, 9);
  await cmd('jointRemove', made.id, '#sb-right');
  assert.deepEqual(await links(), src.behavior.behaviorLinks);
  await top('return');
  assert.deepEqual(await pose(), camera);
  assert.equal((await ld.selected())[0].id, target.id);
  const after = await state();
  assert.equal(after.behavior.behaviorOverrides.length, 1);
  assert.deepEqual(after.levelDesign, src.levelDesign);
  assert.equal(after.behavior.behaviorOverrides[0].objectId, target.id);
  await reload(p);
  assert(await p.isVisible('#level-area'));
  assert.deepEqual((await state()).behavior, after.behavior);
  const run = (k, v = '') => ld.cmd('walk' + k, v, '#ld-bottom');
  await ld.cmd('walk');
  const observe = () =>
    p.evaluate(() => {
      const w = editor.ui.walk.w,
        q = w.q,
        who = w.joint.status()[0];
      return {
        state: who.rows[0].state,
        t: q.t,
        wait: q.queue.length,
        alarm: q.states.get('警报'),
        door: q.doors.get(w.d.passages.find((p) => p.name === '引擎室门').doorId),
        x: who.x,
        blocked: q.block
      };
    });
  assert.equal((await observe()).state, '巡逻');
  await run('Next');
  const at = await observe();
  assert.equal(at.state, '追踪');
  assert(at.alarm && at.door === 'open' && at.wait === 2);
  assert.match(await p.innerText('.ld-live-info'), /跟随目标/);
  await shot('joint-tracking');
  await run('Save');
  await run('Next');
  await run('Next');
  assert.equal((await observe()).state, '巡逻');
  assert(!(await observe()).alarm);
  const close = await p.evaluate(() => editor.ui.walk.w.frames.findIndex((a) => a.q.t === 6));
  await p.locator('[name=walkScrub]').fill(String(close));
  assert.equal((await observe()).door, 'closed');
  await shot('joint-door');
  await p.selectOption('[name=walkRestore]', '0');
  assert.deepEqual(await observe(), at);
  await run('Restart');
  assert.equal((await observe()).t, 0);
  await ld.cmd('closeDock', null, '#level-tools');
  assert.deepEqual((await state()).behavior, after.behavior);
  assert.deepEqual((await state()).levelDesign, after.levelDesign);
  console.log(
    'PASS built-in paired examples, instance bindings and parameters, camera return, reload, trigger, door, seek, checkpoint and immutable joint walk'
  );
  await ld.click([52, 32]);
  await ld.cmd('behavior', target.id);
  await cmd('jointLink', point.id, '#sb-right');
  await p.setViewportSize({ width: 360, height: 780 });
  await p.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
  const dialog = 'dialog[open]';
  await input('kind', dialog).selectOption('player');
  await shot('joint-link-narrow');
  assert(
    await p
      .locator(dialog)
      .last()
      .evaluate((el) => el.scrollWidth <= el.clientWidth + 1)
  );
  await p
    .locator(dialog + ' button[value=ok]')
    .last()
    .tap();
  assert((await links()).some((a) => a.id === point.id && a.kind === 'player' && a.px === undefined));
  await p.setViewportSize({ width: 1280, height: 800 });

  // Restoring desktop columns and measuring the backing canvas happen on different frames.
  await p.waitForFunction(() => {
    const rect = sb.board.getBoundingClientRect();
    const [x,y] = sb.screen([sb.pose().x,sb.pose().y]);
    return !document.querySelector('#behavior-area .sidebar.is-collapsed') &&
      Math.abs(rect.width - 2*x) < 1 && Math.abs(rect.height - 2*y) < 1;
  });
  const pt = await node('调查');
  await p.mouse.click(...pt);
  assert.deepEqual(await p.evaluate(()=>[...sb.ui.ids].map(id=>sb.sc.stateMap.get(id).name)),['调查']);
  await cmd('stepAdd', 'during');
  await form({
    kind: 'move',
    travel: 'return',
    backTo: 'next',
    speed: 3,
    replan: 0.4,
    turnSpeed: 90,
    tolerance: 0.2,
    onFailure: 'retry'
  });
  const step = (await behavior()).behaviorSteps.at(-1);
  assert.equal(step.travel, 'return');
  assert.equal(step.backTo, 'next');
  assert.equal(step.turnSpeed, 90);
  await upload(p, require('./support/behavior-profiles.cjs').fishProfiles());
  await p.getByText(/已打开工程文件/).waitFor();
  await p.click('[data-area=behavior]');
  await cmd('lab', null, '#sb-controls');
  const lab = (k, v) => cmd(k, v, '.sb-lab');
  const batch = () => p.selectOption('.sb-lab [name=verifyPage]', 'batch');
  await lab('tab', 'verify');
  await batch();
  await lab('expNew');
  await p.setViewportSize({ width: 390, height: 844 });
  await input('profile0', dialog).scrollIntoViewIfNeeded();
  await shot('joint-profile');
  await form({ name: '主舱对照', profile0: true, profile1: true });
  await p.setViewportSize({ width: 1280, height: 800 });
  assert.equal((await behavior()).behaviorExperiments.at(-1).profiles.length, 2);
  await lab('expEdit');
  assert(await input('profile0', dialog).isChecked());
  assert.equal(await p.locator(dialog + ' [name^=profile]').count(), 3);
  await form();
  await lab('runExp');
  await p.waitForSelector('.sb-samples');
  assert.equal(await p.locator('.sb-sample').count(), 2);
  assert.match(await p.innerText('.sb-samples'), /巡游鱼 01/);
  await shot('joint-results');
  console.log('PASS two captured level configurations, retained selections and batch run');
  await done();
  console.log('PASS narrow touch edit and movement settings, return point, tolerance, retry and turn speed');
});
