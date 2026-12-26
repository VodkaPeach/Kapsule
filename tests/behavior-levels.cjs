const { open, suite, assert, upload, reload } = require('./support/behavior.cjs');
const { X, ship, P } = require('./support/level-model.cjs');
const { pool } = require('./foundation.cjs');
const fs = require('node:fs/promises');
const B = window.SB;
suite(async (browser) => {
  const { p, ld, cmd, top, state, input, fill, behavior, status, done } = await open(browser);
  const growth = X.preview(ship(), require('../docs/ai/examples/full.progression.json'), {
    matches: { [X.token('items', 'oxygen')]: '@new' }
  }).result;
  const raw = X.preview(growth, B.ship()).result;
  const fish = raw.items.find((c) => c.title === '巡游鱼');
  raw.progression.growthItems[0].capsuleId = fish.id;
  assert.deepEqual(P.normalize(raw), raw);
  await upload(p, raw);
  await p.getByText(/已打开工程文件/).waitFor();
  await p.click('[data-area=level]');
  await ld.click([52, 32]);
  const target = (await ld.selected())[0];
  assert.equal(target.name, '巡游鱼 02');
  const pose = () =>
    p.evaluate(() => {
      const { x, y, z } = editor.camera();
      return { x, y, z };
    });
  const camera = await pose();
  await ld.field('#ld-right [data-bind=attr]', '0.8');
  const baseline = await state();
  assert.equal(baseline.levelDesign.objects.find((a) => a.id === target.id).attrs.移动速度, '0.8');
  await ld.cmd('behavior', target.id);
  assert.equal((await status()).plan, '警戒巡逻');
  assert.match(await p.innerText('#sb-right'), /巡游鱼 02/);
  assert.match(await p.innerText('#sb-right'), /移动速度 · 0\.8.*本实例/);
  await input('instanceInitial').selectOption({ label: '调查' });
  await fill('instanceValue', 25);
  const scene = await state(),
    overrides = scene.behavior.behaviorOverrides;
  assert.equal(overrides.length, 1);
  assert.equal(overrides[0].objectId, target.id);
  assert.equal(overrides[0].values[0].value, 25);
  const other = scene.levelDesign.objects.find((o) => o.capsuleId === fish.id && o.id !== target.id);
  assert.equal(B.effective(scene, other).initialId, raw.behavior.machines[0].initialId);
  assert.equal(B.effective(scene, other).values.get(overrides[0].values[0].inputId), 6);
  for (const k of ['items', 'progression', 'levelDesign', 'instances']) assert.deepEqual(scene[k], baseline[k]);
  await cmd('bottom', 'run', '#sb-controls');
  assert.equal((await status()).live, '调查');
  await cmd('step');
  assert.equal((await status()).live, '追踪');
  await top('return');
  assert.equal((await ld.selected())[0].id, target.id);
  assert.deepEqual(await pose(), camera);
  await p.locator('#ld-board').focus();
  await p.keyboard.press('Control+d');
  const duplicate = (await ld.selected())[0];
  assert(duplicate.id !== target.id);
  const copies = (await behavior()).behaviorOverrides;
  assert.equal(copies.length, 2);
  assert.deepEqual(copies[1].values, copies[0].values);
  assert.equal(copies[1].objectId, duplicate.id);
  await p.keyboard.press('Delete');
  assert.deepEqual((await behavior()).behaviorOverrides, overrides);
  await p.click('#btn-undo');
  assert.deepEqual((await behavior()).behaviorOverrides, copies);
  await p.click('#btn-undo');
  assert.deepEqual((await state()).levelDesign, baseline.levelDesign);
  await ld.click([52, 32]);
  await ld.cmd('behavior', target.id);
  await cmd('inherit', overrides[0].values[0].inputId);
  assert.equal(await input('instanceValue').inputValue(), '6');
  await cmd('resetInstance');
  assert.deepEqual((await behavior()).behaviorOverrides, []);
  await p.click('#btn-undo');
  await p.click('#btn-undo');
  assert.deepEqual((await behavior()).behaviorOverrides, overrides);
  console.log(
    'PASS LD instance 02, same capsule and attrs, independent settings, effective start, return pose, duplicate, remove, inheritance and undo'
  );
  await p.click('[data-area=graph]');
  await p.click(pool(fish.id));
  await p.click('#to-behavior');
  assert.equal((await status()).plan, '警戒巡逻');
  await top('return');
  let warning;
  p.once('dialog', async (d) => {
    warning = d.message();
    await d.dismiss();
  });
  await p.click('#btn-cap-delete');
  assert.match(warning, /行为引用/);
  assert.match(warning, /成长/);
  const original = await state();
  p.once('dialog', (d) => d.accept());
  await p.click('#btn-cap-delete');
  const removed = await state();
  assert(!removed.items.some((a) => a.id === fish.id));
  assert.equal(removed.behavior.behaviorPlans.length, 1);
  assert.equal(removed.behavior.behaviorBindings.length, 0);
  assert.equal(removed.behavior.behaviorOverrides.length, 0);
  assert(!removed.progression.growthItems.some((a) => a.capsuleId === fish.id));
  await p.click('#btn-undo');
  await reload(p);
  const restored = await state();
  for (const k of ['behavior', 'levelDesign', 'progression', 'items']) assert.deepEqual(restored[k], original[k]);
  const download = p.waitForEvent('download');
  await p.click('#btn-io-menu');
  await p.click('[data-action=archive-save]');
  const bytes = await fs.readFile(await (await download).path());
  await p.setInputFiles('#archive-file', {
    name: '行为验收.kapsule',
    mimeType: 'application/zip',
    buffer: bytes
  });
  await p.getByText(/已打开工程文件：行为验收/).waitFor();
  const copy = await state();
  for (const k of ['behavior', 'levelDesign', 'progression', 'items']) assert.deepEqual(copy[k], original[k]);
  await done();
  console.log(
    'PASS graph capsule roundtrip, shared removal prompt, undo, persisted cross-workspace identities and archive'
  );
});
