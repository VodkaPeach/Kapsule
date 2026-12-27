const { open, suite, assert, upload, reload } = require('./support/progression.cjs');
const { X, ship } = require('./support/level-model.cjs');
const fs = require('node:fs/promises');
const sample = require('../docs/ai/examples/full.progression.json');
async function levels(browser) {
  const { page: p, state, activate, node, form, ok, cancel, close } = await open(browser);
  const raw = X.preview(ship(), sample, { matches: { [X.token('items', 'oxygen')]: '@new' } }).result;
  const id = raw.progression.growthEffects.find((r) => r.kind === 'area').targetId;
  const other = raw.levelDesign.objects.find((o) => o.kind === 'area' && o.id !== id);
  const target = async () => (await state()).progression.growthEffects.find((r) => r.kind === 'area');
  await upload(p, raw);
  await p.getByText(/已打开工程文件/).waitFor();
  const area = async () => {
    await require('./foundation.cjs').activate(p, 'level');
    await p.selectOption('#level-tools [name=view]', 'topology');
    const select = p.locator('#ld-right [data-ld="node"][data-val="' + id + '"]');
    if (await select.isVisible()) await select.click();
    await p
      .locator('[data-ld="editArea"][data-val="' + id + '"]:visible')
      .first()
      .click();
  };
  const view = async () => {
    await activate();
    await p.selectOption('[data-field=graph]', { label: '沉船区域解锁' });
    await node('开放货舱探索').click();
  };
  await area();
  await form().locator('[name=name]').fill('深层货舱');
  await ok();
  await view();
  assert.match(await p.innerText('#pg-right'), /深层货舱/);
  assert.equal((await target()).targetId, id);
  async function remove() {
    await area();
    p.once('dialog', (d) => d.accept());
    await form().locator('[value=remove]').click();
    await p.locator('.pg-dialog[open]').waitFor();
    assert.match(await form().innerText(), /开放货舱探索/);
    assert.match(await form().innerText(), /深层货舱/);
  }
  await remove();
  await cancel();
  const before = await state();
  assert(before.levelDesign.objects.some((o) => o.id === id));
  assert.equal((await target()).targetId, id);
  await remove();
  await form().locator('[name=pick0]').selectOption(other.id);
  await ok();
  assert.equal((await target()).targetId, other.id);
  assert(!(await state()).levelDesign.objects.some((o) => o.id === id));
  await p.click('#btn-undo');
  for (const key of ['levelDesign', 'progression', 'items'])
    assert.deepEqual((await state())[key], before[key]);
  await remove();
  await ok();
  assert.match((await target()).pending.name, /深层货舱/);
  await reload(p);
  await view();
  await p.getByRole('button', { name: '重新指定目标' }).click();
  await form().locator('[name=target]').selectOption(other.id);
  await ok();
  assert.equal((await target()).targetId, other.id);
  assert(!(await target()).pending);
  await p.click('#btn-undo');
  assert((await target()).pending);
  await p.click('#btn-redo');
  assert.equal((await target()).targetId, other.id);
  const original = await state();
  const file = p.waitForEvent('download');
  await p.click('#btn-io-menu');
  await p.click('[data-action=archive-save]');
  const bytes = await fs.readFile(await (await file).path());
  await p.setInputFiles('#archive-file', {
    name: '设计.kapsule',
    mimeType: 'application/zip',
    buffer: bytes
  });
  await p.getByText(/已打开工程文件：设计/).waitFor();
  assert.deepEqual((await state()).progression, original.progression);
  assert.deepEqual((await state()).levelDesign, original.levelDesign);
  await close();
  console.log(
    'PASS live area rename, deletion cancellation, redirect, unresolved recovery, atomic undo, redo and archive'
  );
}
suite(levels).catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
