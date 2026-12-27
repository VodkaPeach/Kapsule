'use strict';
const { splitProject, suite, assert, activate, edit } = require('./support/split.cjs');
suite(async (browser) => {
  const { ship, X, P } = require('./support/level-model.cjs');
  const project = P.normalize(X.preview(ship(), window.EC.voyage()).result);
  const { p, ld, beside, state, done } = await splitProject(
    browser,
    { viewport: { width: 2420, height: 1080 } },
    project
  );
  await activate(p, 'economy');
  await p.selectOption('[name=ecDesk]', 'simulation');
  const launch = p.locator('#economy-tools [data-lab=sim-run]');
  await launch.click();
  await p.locator('.ec-sim-tick').waitFor();
  await beside('level');
  await ld.cmd('walk');
  await ld.cmd('walkPlay', null, '#ld-bottom');
  await p.waitForFunction(() => editor.ui.walk.w.q.t > 0.1);
  await p.click('[data-lab=sim-play]');
  assert.equal(await p.evaluate(() => editor.ui.walk.playing), false);
  await ld.cmd('walkPlay', null, '#ld-bottom');
  const tick = await p.innerText('.ec-sim-tick');
  await p.waitForTimeout(750);
  assert.equal(await p.innerText('.ec-sim-tick'), tick);
  await activate(p, 'graph');
  const cap = (await state()).items.find((r) => r.title === '打捞遗物' && r.attrs[0]?.key === '基础价值');
  await p.click(`.pool-capsule[data-item-id="${cap.id}"]`);
  await edit(p, '.attr-val-input', '400');
  assert.match(await launch.innerText(), /最新设计重跑/);
  assert.equal(await p.innerText('.ec-sim-tick'), tick);
  await p.click('#btn-undo');
  assert.doesNotMatch(await launch.innerText(), /最新设计重跑/);
  await p.click('#btn-redo');
  assert.match(await launch.innerText(), /最新设计重跑/);
  await launch.click();
  await p.locator('.ec-sim-tick').waitFor();
  assert.doesNotMatch(await launch.innerText(), /最新设计重跑/);
  await done();
  console.log('PASS 多局推演与关卡互斥播放，保留原局数与时间，撤销还原后可用新设计重跑');
});
