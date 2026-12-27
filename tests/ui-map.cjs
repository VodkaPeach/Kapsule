'use strict';
const assert = require('node:assert/strict');
const { chromium, webkit } = require('playwright');
const { open, errors, reload, upload } = require('./foundation.cjs');
const { enter, layer, tool, choose, state } = require('./ui-editor.cjs');
const { cmd, D, key, submit } = require('./ui-system.cjs');
const { L, ship } = require('./support/level-model.cjs');
const { offline } = require('./ui-reader.cjs');
async function run(p) {
  const project = ship();
  await upload(p, project);
  const w = new L.Walk(project, { playerId: project.levelDesign.players[0].id, vision: true });
  const watch = w.sc.rows.find((o) => o.ranges?.length && w.observe().visible.has(o.id));
  const fish = w.sc.rows.find((o) => o.ranges?.length && !w.observe().visible.has(o.id));
  const marker = (o) => '[data-map-id="' + o.id + '"]';
  await enter(p);
  await p.click('#ui-empty [data-id="地图"]');
  await cmd(p, 'worldEdit');
  await p.selectOption(key('mode'), 'map');
  await p.selectOption(key('levelId'), project.levelDesign.levels[0].id);
  await p.selectOption(key('playerId'), project.levelDesign.players[0].id);
  await p.selectOption(key('shape'), 'polygon');
  await p.fill(key('span'), '145');
  await submit(p);
  const map = p.locator(layer('地图'));
  await p.waitForSelector(layer('地图') + ' [data-terrain]');
  assert.equal(await map.locator(marker(fish)).count(), 0);
  assert.equal(await map.locator(marker(watch)).count(), 1);
  assert((await map.locator('[data-map-kind=goal],[data-map-kind=exit]').count()) > 0);
  assert.equal(await map.locator('clipPath polygon').count(), 1);
  const { html, references, engine } = await p.evaluate(async () => {
    const U = window.UID;
    const c = U.context(structuredClone(K.projectView.get()));
    const pkg = await U.buildDelivery(c, U.newDelivery(c, { layout: 'resolved' }));
    const reduced = await U.buildDelivery(c, { ...pkg.opt, embed: false });
    return { html: U.readerFile(pkg), references: U.readerFile(reduced), engine: U.engineData(pkg) };
  });
  assert(!html.includes(fish.id) && !references.includes(fish.id));
  assert(!JSON.stringify(engine).includes(fish.id));
  assert(engine.frames[0].worlds[0].markers.some((m) => m.id === watch.id));
  for (const file of [html, references]) {
    const page = await offline(p.context().browser(), file);
    const stage = page.locator('#stage');
    assert.equal(await stage.locator('[data-terrain]').count(), Number(file === html));
    assert.equal(await stage.locator(marker(fish)).count(), 0);
    assert.equal(await stage.locator(marker(watch)).count(), 1);
    await page.click('#rotate');
    assert.equal(await stage.locator(marker(watch)).count(), 1);
    assert.equal(await stage.locator(marker(fish)).count(), 0);
    await page.close();
  }
  console.log(
    'PASS offline map, referenced-only map and expanded engine data omit undiscovered enemy locations'
  );
  await cmd(p, 'expandMap');
  assert(+(await map.getAttribute('data-w')) > 750);
  assert.equal(await map.locator(marker(fish)).count(), 0);
  assert.equal(await map.locator(marker(watch)).count(), 1);
  await cmd(p, 'expandMap');
  await p.click('#ui-views [data-id=preview]');
  await cmd(p, 'worldPosition');
  await p.fill(key('angle'), '135');
  await submit(p);
  assert.match(await map.locator('[data-map-kind=player]').getAttribute('transform'), /135/);
  assert.deepEqual((await state(p)).levelDesign, project.levelDesign);
  await p.click('#ui-views [data-id=canvas]');
  await reload(p);
  await enter(p);
  await p.waitForSelector(layer('地图') + ' [data-terrain]');
  console.log(
    'PASS choose level and player, real fog, custom map mask, no leaked enemies, full map, player preview, reopen'
  );
}
(async () => {
  const b = await (process.env.LD_WEBKIT ? webkit.launch() : chromium.launch({ channel: 'chrome' }));
  try {
    await run(await open(b));
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
