const { open, suite, assert } = require('./support/progression.cjs');
async function touch(b) {
  const {
    context,
    page: p,
    sample,
    state,
    at,
    cap,
    node,
    point,
    close
  } = await open(b, { viewport: { width: 390, height: 844 }, hasTouch: true });
  const tap = (k, v, root) => at(k, v, root).tap();
  await sample();
  const base = await state();
  await tap('left', undefined, '#pg-status');
  await cap('切割器').tap();
  assert(await p.isHidden('#pg-left'));
  const xy = await point('#pg-board', 0.28, 0.73);
  await p.touchscreen.tap(...xy);
  await node('切割器').waitFor();
  assert.equal((await state()).progression.growthItems.length, base.progression.growthItems.length + 1);
  await tap('tool', 'link', '#pg-actions');
  await node('基础工程学').tap();
  await node('切割器').tap();
  assert.equal(
    (await state()).progression.growthConditions.length,
    base.progression.growthConditions.length + 1
  );
  await tap('right', undefined, '#pg-status');
  assert.match(await p.innerText('#pg-right'), /基础工程学/);
  await tap('dismiss', undefined, '#pg-right');
  await p.setViewportSize({ width: 1024, height: 768 });
  await tap('fit', undefined, '#pg-status');
  assert(await p.isVisible('#pg-left'));
  assert(await p.isVisible('#pg-right'));
  if (!process.env.LD_WEBKIT) {
    const session = await context.newCDPSession(p);
    const send = (type, ...pts) =>
      session.send('Input.dispatchTouchEvent', {
        type: 'touch' + type,
        touchPoints: pts.map(([x, y], i) => ({ x, y, id: i + 1, radiusX: 4, radiusY: 4 }))
      });
    const n = node('切割器'),
      start = await point(n);
    const original = (await state()).progression.growthItems.at(-1);
    await send('Start', start);
    await send('Move', [start[0] + 40, start[1]]);
    await send('End');
    assert.notEqual((await state()).progression.growthItems.at(-1).x, original.x);
    const from = await point(n);
    await send('Start', from);
    await p.waitForSelector('.pg-context[open]');
    await send('End');
    await tap('close', undefined, '.pg-context');
    const pct = async () => parseInt(await p.innerText('#pg-status [data-pg=actual]'));
    const before = await pct(),
      a = await point('#pg-board', 0.45, 0.47),
      z = await point('#pg-board', 0.55, 0.53);
    await send('Start', a, z);
    await send('Move', [a[0] - 40, a[1]], [z[0] + 40, z[1]]);
    await send('End');
    await p.waitForFunction(
      (v) => parseInt(document.querySelector('#pg-status [data-pg=actual]').textContent) > v,
      before
    );
    assert((await pct()) > before);
  }
  await p.setViewportSize({ width: 320, height: 640 });
  await tap('more', undefined, '#progression-tools');
  await tap('manage', undefined, '.pg-more');
  await tap('view', undefined, '.pg-manager');
  assert.equal(await p.locator('.pg-manager .pg-mini').count(), 3);
  await p.setViewportSize({ width: 640, height: 360 });
  await tap('close', undefined, '.pg-manager');
  await close();
  console.log(
    'PASS touch placement, two-tap links, drawer, tablet, narrow and rotated layout' +
      (process.env.LD_WEBKIT ? '' : ', touch drag, long press and pinch')
  );
}
suite(touch).catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
