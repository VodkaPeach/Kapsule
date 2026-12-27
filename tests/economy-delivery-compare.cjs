'use strict';
const { chromium, webkit } = require('playwright'),
  assert = require('node:assert/strict');
const { open, errors, reload } = require('./foundation.cjs'),
  cp = require('node:child_process');
const {
  sample,
  tab,
  act,
  download,
  text,
  control,
  design,
  format
} = require('./economy-delivery-editor.cjs');
const form = '[data-lab-form=deliveryMapping]';
const query = (key) => form + ' [name=' + key + ']';
const resultBox = '[data-lab-field=deliveryText]';
const actual = (source) =>
  JSON.parse(cp.execFileSync('python3', ['tests/support/economy-receipts.py'], { input: source }));
async function submit(p, data) {
  await p.fill(resultBox, JSON.stringify(data));
  await act(p, 'delivery-compare');
}
async function check(p) {
  await sample(p);
  const current = await design(p),
    gold = await p.evaluate(() => K.projectView.get().items.find((a) => a.title === '金币').id);
  await tab(p, 'preview');
  const old = (await download(p)).data;
  for (const [engine, key] of [
    ['Unity', 'Inventory/Money'],
    ['Godot', 'res://economy/coin.tres']
  ]) {
    await act(p, 'delivery-map', gold);
    await p.fill(query('engine'), engine);
    await p.fill(query('key'), key);
    await p.click(form + ' [type=submit]');
    assert.match(await p.innerText(form + ' .ec-error'), /共享/);
    await p.check(query('shared'));
    await p.click(form + ' [type=submit]');
    await p.waitForSelector(form, { state: 'detached' });
  }
  const mapping = () =>
    p.evaluate((id) => K.projectView.get().items.find((a) => a.id === id).engineRefs, gold);
  assert.deepEqual(
    (await mapping()).map((a) => a.engine),
    ['Unity', 'Godot']
  );
  await p.click('#btn-undo');
  assert.deepEqual(
    (await mapping()).map((a) => a.engine),
    ['Unity']
  );
  await p.click('#btn-redo');
  assert.deepEqual(
    (await mapping()).map((a) => a.engine),
    ['Unity', 'Godot']
  );
  await tab(p, 'preview');
  const file = (await download(p)).data;
  assert(!file.toString().includes('Inventory/Money'));
  assert(file.toString().includes('res://economy/coin.tres'));
  await tab(p, 'compare');
  const template = JSON.parse((await download(p, 'delivery-template')).data);
  assert.equal(template.cases.length, 2);
  await submit(p, actual(old));
  assert.match(await text(p), /批次不同/);
  await submit(p, template);
  assert.equal(await p.locator('[data-verdict=unverified]').count(), 12);
  const ext = actual(file);
  await p.setInputFiles('[data-lab-field=deliveryFile]', {
    name: 'external.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(ext))
  });
  await p.waitForSelector('[data-verdict=passed]');
  assert.equal(await p.locator('[data-verdict=passed]').count(), 12);
  ext.cases[0].values.net = 27.000000002;
  await submit(p, ext);
  const small = await p.innerText('[data-verdict=failed]');
  assert.match(small, /实际 27\.000000002金币/);
  assert.match(small, /差值 \+2e-9金币/);
  ext.cases[0].values.net = 27;
  ext.cases[0].values['step.1.amount.1'] = 28;
  await submit(p, ext);
  assert.equal(await p.locator('[data-verdict=failed]').count(), 1);
  const diff = await p.innerText('[data-verdict=failed]');
  assert.match(diff, /逐件取整/);
  assert.match(diff, /差值 \+1金币/);
  const comparison = JSON.parse((await download(p, 'delivery-verdict')).data);
  assert.equal(comparison.failed, 1);
  assert.equal(comparison.passed, 11);
  assert.equal(comparison.unverified, 0);
  assert.equal(comparison.rows.find((r) => r.status === 'failed').ruleId, current.ecRules.at(-2).id);
  assert.deepEqual(await design(p), current);
  await p.locator('[data-verdict=failed] [data-lab=locate]').click();
  assert.match(await p.innerText('#ec-right'), /回收普通遗物/);
  await reload(p);
  assert.deepEqual(
    (await mapping()).map((a) => a.engine),
    ['Unity', 'Godot']
  );
  assert(await p.isVisible('#economy-area'));
  await p.selectOption('[name=ecDesk]', 'delivery');
  await tab(p, 'scope');
  await p.selectOption(control('scope'), 'all');
  await tab(p, 'preview');
  await p.waitForSelector('.ec-delivery-engine');
  assert.match(await text(p), /统计标准/);
  assert.match(await text(p), /指定种子/);
  await tab(p, 'scope');
  await p.selectOption(control('scope'), 'selection');
  await act(p, 'delivery-picker');
  await p.selectOption('[data-lab-field=deliveryKind]', 'ecTables');
  await p.locator('[data-lab=delivery-add]').first().click();
  await tab(p, 'compare');
  const table = JSON.parse((await download(p, 'delivery-template')).data);
  const readings = table.cases[0].values,
    key = Object.keys(readings)
      .filter((k) => k.startsWith('cell.'))
      .at(-1);
  assert(key);
  readings[key] = 71;
  await submit(p, table);
  await p.locator('[data-verdict=failed] [data-lab=delivery-cell]').click({ timeout: 2500 });
  assert.equal(await p.inputValue('[name=ecDesk]'), 'ecTables');
  const focused = p.locator('[data-cell][data-r="4"][data-c="3"]');
  assert.equal(await focused.getAttribute('aria-selected'), 'true');
  assert.match(await focused.innerText(), /70/);
  console.log('PASS a mismatch on a calculated cell opens the original source row and column');
  console.log(
    'PASS shared engine mappings, undo and reload, Python decimal results, unknowns, stale results, mismatch, receipt jump and full seeded and statistical cases'
  );
}
module.exports = { actual, submit };
if (require.main === module)
  (async () => {
    const b = await (process.env.LD_WEBKIT ? webkit : chromium).launch(
      process.env.LD_WEBKIT ? {} : { channel: 'chrome' }
    );
    try {
      await check(await open(b));
      assert.deepEqual(errors, []);
    } finally {
      await b.close();
    }
  })().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
