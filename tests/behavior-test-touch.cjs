'use strict';
const { assert, suite, open } = require('./support/behavior.cjs');
suite(async (browser) => {
  const { p, top, cmd, locator, apply, behavior, form, done } = await open(browser, {
    viewport: { width: 1280, height: 800 },
    hasTouch: true
  });
  await top('more');
  await cmd('testSample', null, '.sb-menu');
  await apply();
  await cmd('lab', null, '#sb-controls');
  const tap = (k, id) => locator(k, id, '.sb-lab').tap();
  const sel = (key, value) => p.selectOption('.sb-lab [name=' + key + ']', value);
  const d = await behavior();
  await p.setViewportSize({ width: 360, height: 780 });
  await p.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
  await tap('tab', 'verify');
  await sel('caseId', d.behaviorCases.find((a) => a.order === 2).id);
  await tap('runCase');
  await p.waitForSelector('.sb-first');
  assert(
    await p
      .locator('.sb-first')
      .evaluate((a) => a.getBoundingClientRect().bottom < innerHeight && a.getBoundingClientRect().top > 0)
  );
  await tap('inspectFailure');
  assert.equal(await p.evaluate(() => sb.lab.sim.q.time), 5);
  const active = await p.locator('.sb-live-title').filter({ hasText: '追踪' }).boundingBox();
  assert(active.x > 0 && active.x + active.width < 360);
  await tap('branches');
  await tap('fork');
  await form({ name: '第 5 秒' });
  assert.match(await p.innerText('.sb-lab-side'), /第 5 秒/);
  await tap('timeline');
  await p.locator('.sb-lab-sheet [data-ld=close]').tap();
  await p.setViewportSize({ width: 820, height: 1024 });
  await tap('tab', 'verify');
  await sel('verifyPage', 'batch');
  await sel('experimentId', d.behaviorExperiments.find((a) => a.plans).id);
  await tap('runExp');
  await p.waitForSelector('.sb-samples');
  await tap('coverage');
  await p.locator('.sb-lab-sheet [data-sb=map]').tap();
  assert((await p.locator('.sb-live-node.uncovered').count()) > 0);
  await tap('leaveCover');
  await tap('saveResult');
  await form({ name: '平板结果' });
  assert.equal((await behavior()).behaviorResults.length, 1);
  await done();
  console.log(
    'PASS phone and tablet touch controls, dark report, active state, time, branch, batch and coverage'
  );
});
