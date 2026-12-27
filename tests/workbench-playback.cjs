'use strict';
const { splitProject, suite, assert, activate } = require('./support/split.cjs');
suite(async (browser) => {
  const { p, ld, pane, beside, focus, done } = await splitProject(browser, {
    viewport: { width: 2320, height: 1050 }
  });
  await activate(p, 'level');
  await ld.cmd('walk');
  await beside('economy');
  const walk = () => p.evaluate(() => [editor.ui.walk.playing, editor.ui.walk.w.q.t, editor.ui.walk.w.cursor]);
  const ec = p.locator('#ec-playback [data-ec=play]');
  const at = () => p.locator('#ec-playback .ec-timeline [aria-pressed=true]').getAttribute('data-id');
  const run = () => ld.cmd('walkPlay', null, '#ld-bottom');
  await run();
  await p.waitForFunction(() => editor.ui.walk.w.q.t > 0.1);
  await pane('economy').locator('.ia-object').click();
  assert.equal(await focus(), 'economy');
  const start = await walk();
  assert(start[0]);
  await p.waitForFunction((t) => editor.ui.walk.w.q.t > t, start[1]);
  await ec.click();
  const paused = await walk();
  assert.equal(paused[0], false, '启动推演时，关卡走查应暂停');
  assert.match(await ec.innerText(), /暂停/);
  await p.waitForFunction(
    () => document.querySelector('#ec-playback .ec-timeline [aria-pressed=true]')?.dataset.id !== '0'
  );
  assert.deepEqual(await walk(), paused);
  await ld.cmd('walkNext', null, '#ld-bottom');
  assert((await walk())[1] >= paused[1]);
  assert.match(await ec.innerText(), /暂停/);
  await run();
  const index = await at();
  assert.match(await ec.innerText(), /播放/);
  await p.waitForFunction((t) => editor.ui.walk.w.q.t > t, (await walk())[1]);
  await pane('economy').locator('.ia-object').click();
  await p.click('#ia-max');
  const hidden = await walk();
  assert.equal(hidden[0], false);
  assert.equal(await at(), index);
  await p.click('#ia-max');
  assert.deepEqual(await walk(), hidden);
  await ec.click();
  await pane('level').locator('.ia-object').click();
  await p.setViewportSize({ width: 390, height: 844 });
  await p.locator('#economy-area').waitFor({ state: 'hidden' });
  await p.click('#ia-flip');
  assert.match(await ec.innerText(), /播放/);
  assert.equal(await at(), index);
  await done();
  console.log('PASS 走查与推演切换焦点继续运行，自动播放互斥，单步互不打断，折叠保留进度');
});
