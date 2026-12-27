'use strict';
const { chromium, webkit } = require('playwright'),
  { open, errors } = require('./foundation.cjs'),
  assert = require('node:assert/strict');
const { sample, act, form, save, tab, design, run, text } = require('./economy-study-editor.cjs');
const { inspect, taskData, waitTask, trial } = require('./economy-request-editor.cjs');
async function check(p) {
  await sample(p);
  const d = await design(p);
  const study = (k) => form('studySave') + ' [name=' + k + ']';
  await act(p, 'study-copy');
  const next = await design(p);
  assert.equal(next.ecStudies.length, 3);
  const clone = next.ecStudies.at(-1).id;
  assert.equal(next.ecGoals.filter((g) => g.studyId === clone).length, 3);
  assert.equal(next.ecAxes.at(-1).studyId, clone);
  await p.click('#ec-content .ec-study-setup [data-lab=study-edit]');
  await p.fill(study('name'), '航运公司 · 离线公式检查');
  await p.selectOption(study('mode'), 'sample');
  await p.fill(study('limit'), '6');
  await p.fill(study('seed'), 'refinery');
  await save(p);
  await p.click('[data-lab=study-edit][data-id="' + next.ecAxes.at(-1).id + '"]');
  await p.check(study('locked'));
  await save(p);
  await run(p);
  assert.equal(await p.locator('.ec-study-rows tbody tr').count(), 6);
  assert.match(await text(p, '.ec-study-proof'), /有限搜索/);
  console.log(
    'PASS copy study, set a repeatable six-draw search and lock the axis, no false infeasibility claim'
  );
  await tab(p, 'setup');
  await p.click('.ec-study-setup [data-lab=study-request]');
  const input = (k) => form('requestSave') + ' [name=' + k + ']';
  await p.selectOption(input('kind'), 'review');
  await p.fill(input('brief'), '检查下一个航段是否缺氧');
  await save(p, 'requestSave');
  await waitTask(p);
  const review = await taskData(p);
  assert.equal(review.response, undefined);
  await p.fill('[name=reply]', '<img src=x> 仅作参考。');
  await act(p, 'request-note');
  await p.waitForSelector('.ec-request-packet details:has-text("外部分析")');
  assert.equal(await p.locator('.ec-request-packet img').count(), 0);
  await act(p, 'study-request');
  await p.selectOption(input('scope'), '');
  await p.selectOption(input('kind'), 'table');
  await p.fill(input('brief'), '新增港口回收表格。');
  for (const k of ['ecTables', 'ecColumns', 'ecRows', 'ecCells']) {
    const ctl = p.locator(form('requestSave') + ' summary');
    if (!(await p.isVisible(input('action')))) await ctl.click();
    await p.selectOption(input('action'), 'add');
    await p.selectOption(input('class'), k);
    await act(p, 'request-add-rule');
  }
  await save(p, 'requestSave');
  const a = await taskData(p);
  assert.equal(a.kind, 'table');
  assert.equal(a.design.ecDefinitions, undefined);
  assert.deepEqual(a.permissions.add, ['ecTables', 'ecColumns', 'ecRows', 'ecCells']);
  const source = {
    type: 'kapsule-economy-reply',
    taskId: a.id,
    version: 1,
    patch: {
      ...a.response,
      ecTables: [{ id: 'sale', name: '回收表', mode: 'config' }],
      ecColumns: [{ id: 'net', name: '收入', tableId: 'sale', type: 'number', unit: '金币' }]
    },
    generate: [
      { kind: 'rows', prefix: 'n', tableId: 'sale', count: 12 },
      { kind: 'series', tableId: 'sale', columnId: 'net', start: 50, growth: 1.08, digits: 2 }
    ]
  };
  await inspect(p, source);
  assert.equal(await p.locator('.ec-request-op').count(), 26);
  await p.click('[data-lab=request-group][data-id=ecRows][data-mode=reject]');
  assert.match(await text(p, '.ec-request-errors'), /未选入|不可读/);
  await p.click('[data-lab=request-group][data-id=ecRows][data-mode=select]');
  await trial(p, 'measured');
  await act(p, 'request-apply');
  await p.waitForFunction(() => K.projectView.get().economy.ecTables.at(-1).name === '回收表');
  const built = await design(p);
  assert.equal(built.ecRows.length, d.ecRows.length + 12);
  assert.equal(built.ecCells.at(-1).value, Number((50 * 1.08 ** 11).toFixed(2)));
  assert.equal(built.ecColumns.at(-1).tableId, built.ecTables.at(-1).id);
  await p.click('#btn-undo');
  assert.equal((await design(p)).ecRows.length, d.ecRows.length);
  console.log(
    'PASS private text-only reply, four explicit add permissions, generated table diff, orphan rejection, apply, undo'
  );
}
(async () => {
  const b = await (process.env.LD_WEBKIT ? webkit : chromium).launch(
    process.env.LD_WEBKIT ? {} : { channel: 'chrome' }
  );
  try {
    const p = await open(b);
    p.setDefaultTimeout(4200);
    p.on('pageerror', (e) => console.log(e.message));
    await check(p);
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
