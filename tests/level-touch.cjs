const { suite, open, assert } = require('./support/level.cjs');
async function main(b) {
  const {
    page: p,
    context,
    cmd,
    selected,
    state,
    sample,
    point,
    done
  } = await open(b, { viewport: { width: 390, height: 844 }, hasTouch: true });
  await sample();
  const tap = (key, root = '') =>
    p
      .locator(root + ' [data-ld=' + key + ']:visible')
      .first()
      .tap();
  const world = async (p0) => p.touchscreen.tap(...(await point(p0)));
  const info = () =>
    p.evaluate(() => {
      const c = editor.camera();
      return [c.x, c.y, c.z];
    });
  const total = async () => (await state()).levelDesign.objects.length;
  const n = await total();
  await tap('left', '#ld-touch');
  assert(await p.isVisible('#ld-left'));
  await p.locator('#ld-left button[title=巡游鱼]').tap();
  assert(await p.isHidden('#ld-left'));
  await world([29, 3]);
  await world([39, 4]);
  assert.equal(await total(), n + 2);
  await tap('finish', '#ld-touch');
  await tap('right', '#ld-touch');
  assert(await p.isVisible('#ld-right'));
  assert(await p.isHidden('#ld-left'));
  await p.setViewportSize({ width: 390, height: 520 });
  assert(await p.isVisible('#ld-right'));
  await tap('dismiss', '#ld-right');
  await p.setViewportSize({ width: 390, height: 844 });
  assert(await p.isHidden('#ld-right'));
  if (!process.env.LD_WEBKIT) {
    const dev = await context.newCDPSession(p);
    const touch = async (type, ...pts) =>
      dev.send('Input.dispatchTouchEvent', {
        type: 'touch' + type,
        touchPoints: pts.map(([x, y], i) => ({ x, y, id: i + 1, radiusX: 4, radiusY: 4 }))
      });
    const swipe = async (a, b, end = 'End') => {
      await touch('Start', a);
      for (let i = 1; i <= 6; i++)
        await touch(
          'Move',
          a.map((v, j) => v + ((b[j] - v) * i) / 6)
        );
      await touch(end);
    };
    const handle = (i) =>
      p.evaluate((i) => {
        const box = editor.board.getBoundingClientRect(),
          q = editor.handles(editor.picked()[0], editor.camera())[i].point;
        return [q[0] + box.left, q[1] + box.top];
      }, i);
    const center = async () => {
      const o = (await selected())[0];
      return point([o.x, o.y]);
    };
    const a = await center();
    await swipe(a, [a[0] + 35, a[1] - 45], 'Cancel');
    assert.equal((await selected())[0].x, 39);
    await swipe(a, [a[0] + 35, a[1] - 45]);
    assert((await selected())[0].x > 39);
    const h = await handle(2);
    await swipe(h, [h[0] + 21, h[1] + 11]);
    assert((await selected())[0].w > 3.6);
    const r = await handle(4);
    await swipe(r, [r[0] + 32, r[1] + 12]);
    assert((await selected())[0].angle > 0);
    const before = await state(),
      view = await info(),
      picked = await selected();
    await touch('Start', [102, 436], [228, 436]);
    await touch('Move', [90, 400], [275, 402]);
    await touch('End');
    const after = await info();
    assert(after[2] > view[2]);
    assert.notEqual(after[0], view[0]);
    assert.deepEqual(await state(), before);
    assert.deepEqual(await selected(), picked);
    await tap('fit', '#ld-status');
    await touch('Start', await center());
    await p.locator('dialog[open] [data-val=fork]').waitFor();
    await touch('End');
    await tap('close', 'dialog[open]');
    await p.locator('#ld-touch [data-val=multi]').tap();
    const other = await center();
    await p.touchscreen.tap(...other);
    assert.equal((await selected()).length, 0);
    await p.touchscreen.tap(...other);
    assert.equal((await selected()).length, 1);
    await p.locator('#ld-touch [data-val=multi]').tap();
    await tap('tools', '#ld-touch');
    await p.locator('dialog[open] [data-val=room]').tap();
    await swipe([165, 420], [240, 505]);
    assert.equal((await selected())[0].kind, 'room');
    console.log('PASS CDP touch move and cancel, scale, rotate, pinch/pan, long press and room drawing');
  }
  for (const [width, height] of [
    [320, 640],
    [375, 812],
    [390, 844],
    [640, 360],
    [768, 1024],
    [844, 390],
    [1024, 768],
    [1280, 800],
    [1440, 900],
    [1920, 1080]
  ]) {
    await p.setViewportSize({ width, height });
    await p.evaluate((dark) => {
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    }, width % 3);
    const metrics = await p.evaluate(() =>
      ['.topbar', '.subbar', '#ld-stage', '#ld-main', '#ld-right', '#ld-left', '#ld-touch'].map((s) => {
        const el = document.querySelector(s);
        return [s, el.clientWidth, el.clientHeight, el.scrollWidth - el.clientWidth];
      })
    );
    assert(metrics.find((a) => a[0] === '#ld-stage')[2] >= 130, JSON.stringify(metrics));
    assert(
      metrics.every((r) => r[3] <= 1),
      JSON.stringify(metrics)
    );
  }
  await done();
  console.log('PASS mobile drawer, tap/repeat, keyboard resize, deep/light theme layout in ten viewports');
}
suite(main).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
