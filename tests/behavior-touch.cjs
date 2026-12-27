const { open, suite, assert } = require('./support/behavior.cjs');
suite(async (browser) => {
  const { p, context, sample, form, locator, node, input, status, behavior, done } = await open(browser, {
    viewport: { width: 390, height: 844 },
    hasTouch: true
  });
  const tap = (k, v, root) => locator(k, v, root).tap();
  const at = async (x, y) => p.touchscreen.tap(x, y);
  const tools = '#behavior-tools',
    bar = '#sb-status',
    right = '#sb-right';
  await sample();
  const base = await behavior();
  await tap('more', null, tools);
  await tap('deliver', null, '.sb-menu');
  await p.waitForSelector('.sb-delivery[open]');
  assert(await p.isVisible('.sb-delivery [data-sb=download]'));
  await p.tap('.sb-delivery [data-ld=close]');
  assert(await p.isHidden('#sb-left'));
  assert(await p.isHidden(right));
  await tap('left', null, bar);
  await tap('tab', 'nodes');
  await tap('place', 'final');
  assert(await p.isHidden('#sb-left'));
  await at(180, 666);
  await form({ name: '脱离' });
  const end = (await behavior()).states.at(-1);
  assert(end.final);
  assert.equal(end.name, '脱离');
  await tap('tool', 'connect');
  await at(...(await node('巡逻')));
  await at(...(await node('脱离')));
  await form({ event: '离开水域', description: '已经离开水域吗？' });
  assert.equal((await behavior()).transitions.length, 7);
  await tap('details', null, bar);
  assert.equal(await input('edgeCondition').inputValue(), 'manual');
  await tap('dismiss', null, right);
  await tap('bottom', 'run', bar);
  await input('runEvent', '#sb-bottom').selectOption({ label: '离开水域' });
  await tap('step');
  assert.match(await p.innerText('#sb-bottom'), /已经离开水域/);
  await tap('skip');
  assert.equal((await status()).live, '巡逻');
  await tap('step');
  await tap('answer', 'yes');
  assert.equal((await status()).live, '脱离');
  await tap('closeBottom');
  await tap('view', 'list', tools);
  assert.equal(await p.locator('#sb-table tbody tr').count(), 7);
  await p.locator('#sb-table tbody tr').last().locator('[data-sb=quick]').tap();
  await form({ description: '离开了沉船吗？' });
  assert.equal((await behavior()).transitions.at(-1).description, '离开了沉船吗？');
  await tap('view', 'graph', tools);
  await tap('toggle', 'multi');
  await at(...(await node('巡逻')));
  await at(...(await node('脱离')));
  assert.equal((await status()).selected.length, 2);
  await tap('details', null, bar);
  assert.match(await p.innerText(right), /批量编辑/);
  await tap('dismiss', null, right);
  await tap('toggle', 'multi');
  await p.locator('#btn-undo').tap();
  await p.locator('#btn-redo').tap();
  assert.equal((await behavior()).transitions.at(-1).description, '离开了沉船吗？');
  assert.deepEqual((await behavior()).states.slice(0, 5), base.states);
  if (!process.env.LD_WEBKIT) {
    const session = await context.newCDPSession(p);
    const send = (type, ...points) =>
      session.send('Input.dispatchTouchEvent', {
        type: 'touch' + type,
        touchPoints: points.map(([x, y], i) => ({ id: i + 1, x, y, radiusX: 4, radiusY: 4 }))
      });
    await at(340, 572);
    const start = await node('巡逻');
    const swipe = async (end) => {
      await send('Start', start);
      await send('Move', [start[0] + 38, start[1] - 40]);
      await send(end);
    };
    await swipe('Cancel');
    assert.equal((await behavior()).states[0].x, base.states[0].x);
    await swipe('End');
    assert.notEqual((await behavior()).states[0].x, base.states[0].x);
    await send('Start', await node('巡逻'));
    await p.waitForSelector('.sb-menu[open]');
    await send('End');
    await tap('details', null, '.sb-menu');
    assert(await p.isVisible(right));
    await tap('dismiss', null, right);
    const prev = (await status()).pose;
    await send('Start', [115, 420], [255, 420]);
    await send('Move', [68, 410], [305, 455]);
    await send('End');
    const now = (await status()).pose;
    assert(now.z > prev.z);
    assert.notEqual(now.y, prev.y);
  }
  for (const [width, height] of [
    [320, 640],
    [375, 812],
    [768, 1024],
    [840, 768],
    [960, 768],
    [961, 768],
    [1024, 768],
    [1121, 800],
    [1201, 800],
    [1280, 800],
    [1920, 1080],
    [640, 360]
  ]) {
    await p.setViewportSize({ width, height });
    await p.waitForFunction(
      (narrow) => document.querySelector('#sb-left').getBoundingClientRect().width > 0 !== narrow,
      width <= 960
    );
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await p.waitForFunction(() => {
      const box = (q) => document.querySelector(q).getBoundingClientRect();
      const tab = box('[data-area=behavior]'),
        nav = box('.workspace-nav'),
        save = box('#save-indicator');
      return (
        tab.left >= nav.left - 1 &&
        tab.right <= nav.right + 1 &&
        (save.right <= nav.left || save.bottom <= nav.top)
      );
    });
    assert(await p.isVisible('#sb-board'));
    assert.equal(await p.isVisible('#sb-right'), width > 960);
    const overflow = await p.evaluate(() =>
      ['#behavior-tools', '#sb-controls', '#sb-status'].filter((q) => {
        const el = document.querySelector(q);
        return el.scrollWidth > el.clientWidth + 1;
      })
    );
    assert.deepEqual(overflow, [], String(width));
  }
  await tap('more', null, tools);
  await tap('search', null, '.sb-menu');
  await input('query', 'dialog').fill('巡逻');
  await tap('result', null, '.sb-results');
  await done();
  console.log(
    'PASS touch placement, two-tap link, manual decision, table, undo and drawers 320–1920' +
      (process.env.LD_WEBKIT ? '' : ', drag, pointer cancel, long-press and pinch')
  );
});
