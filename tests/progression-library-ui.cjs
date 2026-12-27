const { open, suite, assert, reload } = require('./support/progression.cjs');
const fs = require('node:fs/promises');
async function run(b, width) {
  const touch = width < 800;
  const {
    page: p,
    cmd,
    at,
    form,
    ok,
    node,
    state,
    activate,
    sample,
    close
  } = await open(b, { viewport: { width, height: touch ? 640 : 912 }, hasTouch: touch });
  await sample();
  const manage = async () => {
    if (touch) {
      await at('more').tap();
      await at('manage', undefined, '.pg-more').tap();
    } else await cmd('manage');
    await cmd('shelf', undefined, '.pg-manager');
  };
  const shelf = p.locator('.pg-shelf[open]');
  const action = (k, v) => cmd(k, v, '.pg-shelf');
  const tab = (k) => action('shelfTab', k);
  await manage();
  await tab('growthVersions');
  await action('capture');
  await form().locator('[name=name]').fill('首次强化前');
  await form().locator('[name=description]').fill('记录初始成本与排布');
  await ok();
  assert.match(await shelf.innerText(), /首次强化前/);
  assert.match(await shelf.innerText(), /当前图和快照一致/);
  const saved = (await state()).progression;
  await action('close');
  await node('获得切割器').click();
  if (touch) await cmd('right');
  await p.fill('[data-field=price]', '14');
  await p.press('[data-field=price]', 'Tab');
  await p.waitForFunction(() => K.projectView.get().progression.growthCosts[0].amount === 14);
  if (touch) await cmd('dismiss', undefined, '#pg-right');
  await reload(p);
  await activate();
  await manage();
  await tab('growthVersions');
  assert.match(await shelf.innerText(), /资源成本.*数量/);
  await shelf.locator('.pg-saved-diff summary').first().click();
  assert.match(await shelf.innerText(), /10[\s\S]*14/);
  await action('restoreArchive');
  await ok();
  assert.equal((await state()).progression.growthCosts[0].amount, 10);
  assert.equal((await state()).progression.growthVersions.length, 2);
  await p.click('#btn-undo');
  assert.equal((await state()).progression.growthVersions.length, 1);
  assert.equal((await state()).progression.growthCosts[0].amount, 14);
  await p.click('#btn-redo');
  await manage();
  await tab('growthVersions');
  await shelf.locator('[data-pg=pickArchive]').filter({ hasText: '首次强化前' }).first().click();
  await action('useArchive');
  await form().locator('[name=name]').fill('新装备成长');
  await ok();
  assert.equal((await state()).progression.growthGraphs.at(-1).name, '新装备成长');
  await p.click('#btn-undo');
  await manage();
  await action('capture');
  await form().locator('[name=scope]').selectOption('growthGraphs');
  await form().locator('[name=name]').fill('工程科技树');
  await ok();
  assert.equal((await state()).progression.growthTemplates[0].name, '工程科技树');
  await action('keepPersonal');
  await shelf.locator('[data-pg=pickArchive]').first().waitFor();
  await shelf.locator('[data-pg=shelfTab][data-value=personal][aria-pressed=true]').waitFor();
  assert.equal((await state()).progression.growthTemplates.length, 1);
  await tab('growthTemplates');
  await action('exportArchive');
  const io = p.locator('#exchange[open]');
  const getJSON = async () => JSON.parse(await io.locator('textarea').inputValue());
  assert.equal((await getJSON()).growthTemplates[0].name, '工程科技树');
  const down = p.waitForEvent('download');
  await io.locator('[data-io=download]').click();
  const file = await down;
  assert.match(file.suggestedFilename(), /\.progression\.json$/);
  assert.deepEqual(JSON.parse(await fs.readFile(await file.path(), 'utf8')), await getJSON());
  await io.locator('[name=scope]').selectOption('growthRange');
  await io.locator('[name=rangeKind]').selectOption('growthTracks');
  await io.locator('[name=ids]').first().check();
  for (const [key, v] of [
    ['to', 50],
    ['from', 20]
  ]) {
    const field = io.locator('[name=' + key + ']');
    await field.fill(String(v));
    await field.press('Tab');
  }
  const fragment = await getJSON();
  assert.equal(fragment.growthScope.from, 20);
  assert.equal(fragment.growthScope.to, 50);
  await io.locator('[name=scope]').selectOption('growthItems');
  await io
    .locator('[name=ids][value="' + saved.growthItems.find((n) => n.name === '打捞专精').id + '"]')
    .check();
  assert.equal((await getJSON()).growthItems.length, 5);
  await io.locator('[name=dependencies]').selectOption('references');
  assert.equal((await getJSON()).growthItems.length, 1);
  assert.match(await io.innerText(), /仅保留引用/);
  await io.locator('[data-io=close]').click();
  if (touch) await cmd('more');
  await cmd('new');
  await form().locator('[name=name]').fill('模板创建');
  await form().locator('[name=template]').selectOption({ label: '工程模板 · 工程科技树' });
  await ok();
  const created = await state();
  assert.equal(created.progression.growthGraphs.at(-1).name, '模板创建');
  assert.equal(created.progression.growthItems.length, saved.growthItems.length + 5);
  await p.click('#btn-undo');
  await reload(p);
  await activate();
  await manage();
  await tab('personal');
  await shelf.locator('[data-pg=pickArchive]').first().waitFor();
  await action('eraseArchive');
  await ok();
  await shelf.locator('[data-pg=pickArchive]').waitFor({ state: 'detached' });
  await action('close');
  await close();
  console.log(
    'PASS',
    width,
    'save, diff, restore, duplicate, undo, durable personal templates and local JSON scopes'
  );
}
suite(async (b) => {
  for (const w of [1440, 320]) await run(b, w);
});
