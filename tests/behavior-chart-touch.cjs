'use strict';
const { assert, suite, open } = require('./support/behavior.cjs');
suite(async (browser) => {
  const { p, cmd, top, locator, form, apply, input, done, behavior } = await open(browser, {
    viewport: { width: 390, height: 844 },
    hasTouch: true
  });
  await top('more');
  await cmd('combination', null, '.sb-menu');
  await apply();
  const base = await behavior(),
    status = '#sb-status',
    pane = '#sb-chart';
  const tap = (k, v, root) => locator(k, v, root).tap();
  const chart = async (label) => {
    if (await p.isHidden('#sb-left')) await tap('left', null, status);
    await tap('machine', base.machines.find((m) => m.name === label).id, '#sb-left');
  };
  await chart('警报与关门');
  await tap('chartZoom', 'fit');
  await tap('chartPick', base.behaviorMessages[1].id, pane);
  await tap('details', null, status);
  await tap('itemMove', '1');
  assert.equal((await behavior()).behaviorMessages[1].order, 3);
  await tap('dismiss', null, '#sb-right');
  await p.locator('#btn-undo').tap();
  assert.deepEqual(await behavior(), base);
  await chart('搜索附近');
  await tap('chartZoom', 'fit');
  assert(
    await p.evaluate(
      () => document.querySelector('.sb-sheet-wrap').getBoundingClientRect().right <= innerWidth + 1
    )
  );
  await tap('bottom', 'run', status);
  await tap('treeStep');
  assert.match(await p.innerText('#sb-bottom'), /成功搜索/);
  await tap('closeBottom');
  await chart('水密门通行');
  await tap('bottom', 'run', status);
  await tap('ruleTry');
  assert.match(await p.innerText('#sb-bottom'), /保持锁定/);
  await input('ruleInput', '#sb-bottom').selectOption('否');
  await tap('ruleTry');
  assert.match(await p.innerText('#sb-bottom'), /保持关闭/);
  await tap('closeBottom');
  await p.setViewportSize({ width: 820, height: 1024 });
  await chart('搜索附近');
  await tap('splitMenu');
  await form({ direction: 'down', chart: base.machines.find((m) => m.name === '水密门通行').id });
  assert.equal(await p.locator('#sb-reference tbody tr').count(), 3);
  assert(
    await p.evaluate(
      () =>
        document.querySelector('#sb-primary').getBoundingClientRect().bottom <=
        document.querySelector('#sb-reference').getBoundingClientRect().top
    )
  );
  await tap('closeSplit');
  for (const [width, height] of [
    [320, 640],
    [640, 360],
    [768, 1024],
    [960, 768],
    [1024, 768],
    [1280, 800],
    [1920, 1080]
  ]) {
    await p.setViewportSize({ width, height });
    await p.evaluate(() => new Promise(requestAnimationFrame));
    assert(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          document.querySelector('#sb-chart').clientHeight > 0
      )
    );
  }
  assert.deepEqual(await behavior(), base);
  await done();
  console.log(
    'PASS touch sequence edit, undo, tree fit and step, table trial, stacked split and screen widths 320–1920'
  );
});
