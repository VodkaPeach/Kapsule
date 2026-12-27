'use strict';
const { chromium, webkit } = require('playwright'),
  assert = require('node:assert/strict');
const { open, errors, reload } = require('./foundation.cjs');
const {
  sample,
  tab,
  act,
  download,
  text,
  control,
  design,
  format,
  pick
} = require('./economy-delivery-editor.cjs');
const batch = require('./economy-batch-editor.cjs');
const desk = (p, k) => p.selectOption('[name=ecDesk]', k);
async function selection(p) {
  await sample(p);
  const old = await design(p);
  await desk(p, 'ecTables');
  await p.click('[data-position="0"] [data-cell][data-r="2"][data-c="3"]');
  await desk(p, 'delivery');
  await p.click('#economy-tools [data-lab=delivery-new]');
  await format(p, 'workspace');
  await p.selectOption(control('scope'), 'selection');
  await act(p, 'delivery-previous');
  assert.match(await text(p), /预计耗氧/);
  let selected = JSON.parse((await download(p)).data);
  assert.equal(selected.ecRows.length, 1);
  assert.equal(selected.ecColumns.length, 2);
  assert.equal(selected.ecCells[0].value, 1.3);
  await act(p, 'delivery-picker');
  await p.selectOption('[data-lab-field=deliveryKind]', 'ecRecipes');
  await p.fill('[data-lab-field=deliveryFilter]', old.ecRecipes[1].name);
  await act(p, 'delivery-add');
  await act(p, 'delivery-picker');
  await act(p, 'delivery-list');
  await p.selectOption('[data-lab-field=deliveryList]', 'ecResources');
  await act(p, 'delivery-exclude');
  const incomplete = JSON.parse((await download(p)).data);
  assert.equal(incomplete.ecScope.external.length, 1);
  assert.equal(incomplete.ecScope.external[0].kind, 'ecResources');
  assert.equal(incomplete.ecRecipes.length, 1);
  assert.equal(incomplete.ecParts.length, 4);
  await act(p, 'delivery-json');
  const src = JSON.parse(await p.inputValue('#exchange textarea'));
  assert.deepEqual(src.ecScope, incomplete.ecScope);
  await p.click('[data-io=close]');
  await format(p, 'html');
  await tab(p, 'preview');
  assert.match(await text(p), /缺少依赖/);
  await tab(p, 'scope');
  await act(p, 'delivery-restore');
  await tab(p, 'preview');
  const q = p.locator('.ec-delivery-reader');
  await q.locator('[data-view=table]').click();
  assert.match(await q.locator('main').innerText(), /45\.5/);
  await tab(p, 'scope');
  await p.selectOption(control('dependencies'), 'picked');
  await format(p, 'workspace');
  selected = JSON.parse((await download(p)).data);
  assert.equal(selected.ecParts.length, 4);
  assert.equal(selected.ecScope.external.filter((a) => a.kind === 'ecResources').length, 4);
  await act(p, 'delivery-save');
  const cur = await design(p);
  assert.equal(cur.ecDeliveries.length, 3);
  assert.equal(cur.ecDeliveries.at(-1).picks[0].columnId, cur.ecColumns[3].id);
  await reload(p);
  assert(await p.isVisible('#economy-area'));
  await desk(p, 'delivery');
  await pick(p, cur.ecDeliveries.at(-1).id);
  assert.match(await text(p), /预计耗氧/);
  assert.deepEqual(JSON.parse((await download(p)).data).ecScope, selected.ecScope);
  console.log(
    'PASS table region → mixed recipe selection → explicit exclude and restore → compact references → save and reopen'
  );
}
async function histories(p) {
  const d = await design(p);
  await desk(p, 'experiments');
  await act(p, 'batch-edit', d.ecBatches[0].id);
  await p.fill(batch.form + ' [name=runs]', '20');
  await batch.save(p);
  await p.click('#economy-tools [data-lab=batch-start]');
  await p.waitForSelector('[data-task-state=done]', { timeout: 30000 });
  await desk(p, 'delivery');
  await pick(p, d.ecDeliveries[1].id);
  await p.waitForSelector('[data-lab=delivery-attach]');
  await format(p, 'analysis');
  await act(p, 'delivery-download');
  await p.waitForSelector('.ec-delivery-status .ec-warn');
  assert.match(await text(p), /请选择/);
  await act(p, 'delivery-attach');
  const read = async () => JSON.parse((await download(p)).data).results[0];
  const a = await read();
  assert.equal(a.summary.valid, 20);
  assert.equal(a.samples, undefined);
  assert.equal(a.metrics.interrupted.mean, 0.05);
  assert.equal(a.terms.seed, 'wreck-17');
  await p.fill(control('samples'), '2,13');
  await p.press(control('samples'), 'Tab');
  await p.check(control('detail'));
  const extra = await read();
  assert.equal(extra.samples.length, 2);
  assert(extra.samples.every((s) => s.events.length && s.events.at(-1).wallet === s.wallet));
  await format(p, 'html');
  await tab(p, 'preview');
  const q = p.locator('.ec-delivery-reader');
  await q.locator('[data-view=analysis]').click();
  assert.match(await q.locator('main').innerText(), /20 \/ 20/);
  await q.locator('[data-view=replay]').click();
  assert.match(await q.locator('#replay option').last().textContent(), /样本 13/);
  await tab(p, 'scope');
  await format(p, 'svg');
  await p.selectOption(control('figure'), 'stat');
  await act(p, 'delivery-attach');
  const svg = (await download(p)).data.toString();
  assert.match(svg, /累计净收益/);
  assert(!/NaN|Infinity|undefined/.test(svg));
  await pick(p, d.ecDeliveries[1].id);
  await format(p, 'analysis');
  assert.match(await text(p), /已选 0/);
  console.log(
    'PASS real local experiment, explicit record, selected samples and replay, new delivery does not reuse previous attachments'
  );
}
if (require.main === module)
  (async () => {
    const b = await (process.env.LD_WEBKIT ? webkit : chromium).launch(
      process.env.LD_WEBKIT ? {} : { channel: 'chrome' }
    );
    try {
      const p = await open(b);
      await selection(p);
      await histories(p);
      assert.deepEqual(errors, []);
    } finally {
      await b.close();
    }
  })().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
