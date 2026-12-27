'use strict';
const { open, suite, assert, upload } = require('./support/behavior.cjs');
const { activate } = require('./foundation.cjs');
const { mixed } = require('./support/workbench.cjs');
suite(async (browser) => {
  const { p, done } = await open(browser);
  const s = mixed();
  await upload(p, s);
  await p.getByText(/已打开工程文件/).waitFor();
  const start = async (area) => {
    await p.click('#ia-project');
    await p.click('[data-tool=exchange]');
    assert.equal(await p.locator('#ia-purposes section').count(), 6);
    await p.selectOption('#ia-transfer-area', area);
  };
  const io = (key) => p.click('#exchange [data-io=' + key + ']');
  const field = (name) => '#exchange [name=' + name + ']';
  await start('level');
  await p.selectOption('#ia-transfer-scope', 'levels');
  await p.click('[data-run=workspace-export]');
  assert.equal(await p.inputValue(field('workspace')), 'level');
  assert.equal(await p.inputValue(field('scope')), 'levels');
  const level = p.locator('#exchange [name=ids]').first();
  if (!(await level.isChecked())) await level.check();
  const out = JSON.parse(await p.inputValue('#exchange textarea[readonly]'));
  assert.equal(out.levels.length, 1);
  await io('close');
  await start('progression');
  await p.click('[data-run=workspace-import]');
  await p.fill('#io-input', JSON.stringify(out));
  await io('check');
  assert.match(await p.innerText('#exchange .io-report'), /关卡设计.*成长与解锁/);
  await io('close');
  await start('ui');
  assert.deepEqual(
    await p.locator('#ia-transfer-scope option').evaluateAll((items) => items.map((o) => o.value)),
    Object.keys(window.UID.exchangeScopes)
  );
  assert.equal(await p.locator('#ia-purposes [data-output]').count(), 0);
  await p.click('[data-run=workspace-ai]');
  assert.equal(await p.inputValue(field('workspace')), 'ui');
  await io('close');
  await activate(p, 'level');
  await p.click('#btn-workspace');
  assert.equal(await p.inputValue(field('scope')), 'levels');
  await io('close');
  await p.evaluate(() => {
    const o =
      editor.sc.d.objects.find((o) => o.levelId === editor.sc.level.id && o.floorId === editor.ui.floorId) ||
      editor.sc.d.objects[0];
    editor.ui.selected = new Set([o.id]);
  });
  await p.click('#btn-workspace');
  assert.equal(await p.inputValue(field('scope')), 'selection');
  const local = JSON.parse(await p.inputValue('#exchange textarea[readonly]'));
  assert.equal(local.scope, 'selection');
  await io('close');
  await start('level');
  await p.click('[data-output=engine]');
  assert.equal(await p.inputValue('.ld-delivery [name=format]'), 'engine');
  await p.keyboard.press('Escape');
  await start('behavior');
  await p.click('[data-output=json]');
  assert.equal(await p.inputValue('.sb-delivery [name=format]'), 'json');
  await p.keyboard.press('Escape');
  await start('progression');
  await p.click('[data-output=html]');
  assert.equal(await p.inputValue('dialog[open] [name=format]'), 'html');
  await p.keyboard.press('Escape');
  await start('economy');
  await p.click('[data-output=engine]');
  assert.equal(await p.inputValue('[name=ecDesk]'), 'delivery');
  assert.equal(await p.inputValue('[data-lab-field=deliverySetting][data-key=format]'), 'engine');
  console.log('PASS 六种用途，工程显式选区与跨区格式，文件不符拦截，局部优先本关和选区，四区交付');
  await done();
});
