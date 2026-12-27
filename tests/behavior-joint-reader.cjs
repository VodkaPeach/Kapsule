'use strict';
const { open, assert, upload, suite } = require('./support/behavior.cjs');
const { X, blank } = require('./support/level-model.cjs');
const B = window.SB;
const fs = require('node:fs/promises'),
  os = require('node:os'),
  path = require('node:path'),
  { pathToFileURL } = require('node:url');
suite(async (browser) => {
  const { p, done, state } = await open(browser);
  const scene = X.preview(X.preview(blank(), B.jointLevel()).result, B.jointSample()).result;
  const privateName = '不随引擎室传递的私有资料X';
  B.plan(scene.behavior, privateName);
  scene.behavior.behaviorPlans[0].notes = privateName;
  scene.behavior.behaviorInputs[0].notes = privateName;
  const sentry = '</script><script>document.title="not safe"</script>';
  scene.behavior.behaviorPlans[0].name = sentry;
  await upload(p, scene);
  await p.getByText(/已打开工程文件/).waitFor();
  await p.click('[data-area=level]');
  const before = await state();
  const [full, part] = await p.evaluate(async () => {
    const s = editor.sc.s,
      sc = LD.scene(s);
    const opt = LD.deliveryOptions(sc, { include: { notes: false, checks: false } });
    const partial = LD.deliveryOptions(sc, { floorIds: [sc.floor.id], include: { notes: false, checks: false } });
    const html = async (settings) => (await LD.deliveryFile(s, settings, 'html')).blob.text();
    return [await html(opt), await html(partial)];
  });
  assert(!full.includes(privateName));
  assert(!full.includes('res://'));
  assert(!part.includes(sentry) && !part.includes('class JointWalk') && !part.includes(privateName));
  assert(full.includes('class JointWalk') && !full.includes(sentry));
  assert(part.includes('局部地图省略了联合推演'));
  assert.deepEqual(await state(), before);
  await done();
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'joint-reader-'));
  const ctx = await browser.newContext({ hasTouch: true, viewport: { width: 1280, height: 800 } });
  try {
    const q = await ctx.newPage();
    q.setDefaultTimeout(5000);
    const errors = [];
    q.on('pageerror', (e) => {
      console.error(e.message, e.stack);
      errors.push(e.message);
    });
    q.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await ctx.route(/^https?:/, (route) => {
      errors.push(route.request().url());
      return route.abort();
    });
    const show = async (name, document) => {
      const file = path.join(dir, name + '.html');
      await fs.writeFile(file, document);
      if (!process.env.LD_WEBKIT) await ctx.setOffline(true);
      else await ctx.setOffline(false);
      await q.goto(pathToFileURL(file).href);
      await ctx.setOffline(true);
      await q.locator('#content h2').waitFor();
    };
    await show('complete', full);
    assert.notEqual(await q.title(), 'not safe');
    await q.selectOption('#mode', 'walk');
    await q.selectOption('#journey', scene.levelDesign.journeys[0].id);
    const read = () => q.innerText('#status');
    assert.match(await read(), /巡游鱼 02 · 巡逻/);
    await q.click('#next');
    assert.match(await read(), /巡游鱼 02 · 追踪/);
    await q.click('#back');
    assert.match(await read(), /巡游鱼 02 · 巡逻/);
    await q.click('#next');
    await q.click('#next');
    await q.click('#next');
    assert.match(await read(), /已走完.*巡游鱼 02 · 巡逻/);
    if (process.env.LD_SHOTS) await q.screenshot({ path: path.join(process.env.LD_SHOTS, 'joint-reader.png') });
    await q.setViewportSize({ width: 390, height: 825 });
    await q.tap('#theme');
    await q.tap('#restart');
    await q.tap('#next');
    assert.match(await read(), /巡游鱼 02 · 追踪/);
    if (process.env.LD_SHOTS)
      await q.screenshot({ path: path.join(process.env.LD_SHOTS, 'joint-reader-touch.png') });
    await show('slice', part);
    assert.equal(await q.locator('#mode option[value=walk]').count(), 0);
    assert.deepEqual(errors, []);
    console.log(
      'PASS self-contained walk on desktop and touch, rewind, inert text and no disclosure to partial map'
    );
  } finally {
    await ctx.close();
    await fs.rm(dir, { recursive: true, force: true });
  }
});
