'use strict';
const { splitProject, suite, assert, activate } = require('./support/split.cjs');
suite(async (browser) => {
  const { p, beside, pane, pair, focus, state, done } = await splitProject(browser, {
    viewport: { width: 1420, height: 920 },
    hasTouch: true
  });
  const ids = await p.locator('[data-area]').evaluateAll((bs) => bs.map((b) => b.dataset.area));
  assert(new Set(ids).size === ids.length && ids.length >= 9 && ids.includes('writing'));
  const before = await state();
  const size = async (width, height, visible) => {
    await p.setViewportSize({ width, height });
    await p.waitForFunction(
      (n) => document.querySelectorAll('#ia-split > .ia-pane:not([hidden])').length === n,
      visible
    );
    const result = await p.evaluate(async () => {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const panes = [...document.querySelectorAll('#ia-split > .ia-pane:not([hidden])')];
      return {
        overflow: document.documentElement.scrollWidth > innerWidth + 1,
        panes: panes.map((el) => {
          const area = el.querySelector('.workspace-body'),
            main = el.querySelector('main') || area;
          const title = el.querySelector('.ia-pane-title');
          return {
            id: el.dataset.pane,
            width: main.clientWidth,
            height: main.clientHeight,
            overflow: Math.max(el.scrollWidth - el.clientWidth, title.scrollWidth - title.clientWidth),
            tools: !!el.querySelector('#' + el.dataset.pane + '-tools')?.offsetHeight
          };
        })
      };
    });
    const message = JSON.stringify({ width, height, ...result });
    assert(!result.overflow && result.panes.length === visible, message);
    assert(
      result.panes.every((o) => o.width > 150 && o.height > 65 && o.overflow <= 1 && o.tools),
      message
    );
  };
  let count = 0;
  for (const [i, a] of ids.entries())
    for (const b of ids.slice(i + 1)) {
      await activate(p, a);
      await beside(b);
      assert.deepEqual(await pair(), [a, b]);
      await size(1420, 920, 2);
      await pane(a).locator('[data-panel=left]').tap();
      assert.equal(await focus(), a);
      await pane(a).locator('[data-panel=left]').tap();
      await p.tap('#ia-swap');
      assert.deepEqual(await pair(), [b, a]);
      await p.tap('#ia-orient');
      await size(1260, 944, 2);
      await p.tap('#ia-max');
      await size(1260, 944, 1);
      await p.tap('#ia-max');
      await size(390, 844, 1);
      await p.tap('#ia-flip');
      assert.equal(await focus(), b);
      await size(320, 568, 1);
      await p.tap('#ia-close-split');
      assert.equal(await focus(), b);
      assert.deepEqual(await pair(), []);
      await p.setViewportSize({ width: 1420, height: 920 });
      count++;
    }
  assert.equal(count, (ids.length * (ids.length - 1)) / 2);
  assert.deepEqual(await state(), before);
  await done();
  console.log('PASS ' + count + ' 种组合左右、交换、上下、最大化、触控折叠、互换与退出，工程数据不变');
});
