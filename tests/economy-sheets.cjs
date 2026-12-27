'use strict';
const { chromium, webkit } = require('playwright'),
  assert = require('node:assert/strict');
const { open, errors } = require('./foundation.cjs');
const engine = process.env.LD_WEBKIT ? webkit : chromium;
const begin = async (p) => {
  await p.click('[data-area=economy]');
  await p.selectOption('[name=ecDesk]', 'ecTables');
  await p.click('#ec-content [data-lab=sample]');
  await p.click('[data-io=apply]');
  await p.waitForSelector('.ec-grid');
};
const form = '[data-lab-form=sheet]';
const preview = (p) => p.click(form + ' [type=submit]');
const files = async (p, doc) => {
  await p.click('#ec-content [data-lab=files]');
  await p.setInputFiles('[data-lab-field=file]', doc);
  await p.waitForSelector(form);
};
const data = (p) => p.evaluate(() => K.projectView.get().economy);
const cell = (p, r, c) => p.textContent('[data-cell][data-r="' + r + '"][data-c="' + c + '"] .ec-cell-value');
async function verify(p) {
  await begin(p);
  const original = await data(p);
  const download = async (ext) => {
    await p.click('#ec-content [data-lab=files]');
    const [d] = await Promise.all([
      p.waitForEvent('download'),
      p.click('[data-lab=download-sheet][data-id=' + ext + ']')
    ]);
    if (process.env.KAPSULE_ECONOMY_SHOTS)
      await d.saveAs(process.env.KAPSULE_ECONOMY_SHOTS + '/depths.' + ext);
    const content = require('node:fs').readFileSync(await d.path());
    assert(d.suggestedFilename().endsWith('.' + ext));
    return { name: 'depth.' + ext, mimeType: 'application/octet-stream', buffer: content };
  };
  for (const ext of ['xlsx', 'csv', 'tsv']) {
    const f = await download(ext);
    await p.setInputFiles('[data-lab-field=file]', f);
    await p.waitForSelector(form);
    assert.equal(await p.inputValue('[name=unit0]'), '米');
    assert.equal(await p.inputValue('[name=col2]'), original.ecColumns[2].id);
    await preview(p);
    assert.match(await p.innerText('#ec-right'), /跳过 15 个相同值/);
    assert.deepEqual(await data(p), original);
    await p.click('#ec-right [data-lab=close]');
  }
  const csv = (text, name = '表.csv') => ({ name, mimeType: 'text/csv', buffer: Buffer.from(text) });
  await files(p, csv('\uFEFF水深 (厘米),耗氧倍率,能见度 (米)\r\n2000,1.5,28\r\n5000,2.4,\r\n'));
  await p.selectOption('[name=mode]', 'key');
  await p.selectOption('[name=keyId]', original.ecColumns[0].id);
  await preview(p);
  assert.match(await p.innerText('#ec-right'), /4 处修改，新增 1 行/);
  assert.match(await p.innerText('#ec-right'), /跳过 1 个空值/);
  await p.click('[data-lab=apply-grid]');
  assert.equal(await cell(p, 2, 1), '1.5');
  assert.equal(await cell(p, 5, 0), '50');
  await p.click('#btn-undo');
  assert.deepEqual(await data(p), original);
  await files(p, csv('水深,耗氧倍率\n20,1.7\n20,1.9'));
  await p.selectOption('[name=mode]', 'key');
  await p.selectOption('[name=keyId]', original.ecColumns[0].id);
  await preview(p);
  assert(await p.isDisabled('[data-lab=apply-grid]'));
  assert.match(await p.innerText('#ec-right'), /重复匹配/);
  await p.click('#ec-right [data-lab=close]');
  await files(p, csv('水深\t能见度\n12\t=A2*2\n20\t=$A$2*3', '水深.tsv'));
  await p.selectOption('[name=formulas]', 'convert');
  await preview(p);
  await p.click('[data-lab=apply-grid]');
  assert.equal(await cell(p, 0, 2), '24');
  assert.equal(await cell(p, 1, 2), '36');
  await p.click('#btn-undo');
  assert.deepEqual(await data(p), original);
  await files(p, csv('水深,预计耗氧\n12,=A2*2'));
  await p.selectOption('[name=formulas]', 'convert');
  await preview(p);
  assert(await p.isDisabled('[data-lab=apply-grid]'));
  assert.match(await p.innerText('#ec-right'), /单位不兼容/);
  await p.click('#ec-right [data-lab=close]');
  await files(p, csv('预计耗氧\n=UNSUPPORTED()'));
  await preview(p);
  await p.click('[data-lab=apply-grid]');
  assert.match(await cell(p, 0, 3), /保留原文/);
  assert.equal((await data(p)).ecCells.at(-1).original, '=UNSUPPORTED()');
  await p.click('#btn-undo');
  assert.deepEqual(await data(p), original);
  console.log(
    'PASS XLSX/CSV/TSV file round trips, key mapping, unit conversion, conflicts, formula conversion and batch undo'
  );
  if (process.env.KAPSULE_ECONOMY_XLSX) {
    await files(p, process.env.KAPSULE_ECONOMY_XLSX);
    await p.selectOption('[data-lab-field=sheet-index]', { label: '水深与耗氧' });
    await p.waitForSelector('[name=col2]');
    assert.equal(await p.inputValue('[name=unit2]'), '米');
    await p.selectOption('[name=formulas]', 'convert');
    await preview(p);
    await p.click('[data-lab=apply-grid]');
    assert.equal(await cell(p, 0, 1), '1.15');
    assert.equal(await cell(p, 1, 2), '30');
    await p.click('#btn-undo');
    assert.deepEqual(await data(p), original);
    console.log('PASS external compressed workbook with two sheets and mapped A1 formulas');
  }
  const checks = await p.evaluate(async () => {
    const E = EC,
      sc = E.scene(K.projectView.get()),
      id = sc.d.ecTables[0].id;
    const rows = [
      ['水深', '耗氧倍率'],
      [5, { original: '=other()', result: '1.25' }]
    ];
    const result = E.sheetPreview(sc, id, rows, E.mapping(sc, id, rows), { formulas: 'result' });
    let failed = 0;
    for (const input of ['=A201*3', '=A2+Ext!B4', '=NOW()', '=A2[B]', '=A2+Unknown()']) {
      try {
        E.convertFormula(input, E.mapping(sc, id, rows), new Map([[2, 'r']]), 2);
      } catch {
        failed++;
      }
    }
    const cols = Array.from({ length: 55 }, (_, i) => '列' + i);
    const workbook = await E.workbook(
      await K.output.xlsx([cols, [123, '=1+2', '中"文']], '设备').arrayBuffer()
    );
    const cells = await workbook[0].read();
    const text = E.delimited(
      [['A', '逗号,和引号"', 'x\ny', ' a ', '-1', ' =A1', '+cmd', '@open']],
      ',',
      true
    );
    const reverse = E.parseDelimited(text, ',');
    return {
      choice: result.changes.map((a) => a.next),
      failed,
      columns: cells[0].length,
      last: cells[0].at(-1),
      second: cells[1],
      reverse
    };
  });
  assert.deepEqual(checks, {
    choice: [5, 1.25],
    failed: 5,
    columns: 55,
    last: '列54',
    second: ['123', '=1+2', '中"文'],
    reverse: [['A', '逗号,和引号"', 'x\ny', ' a ', '-1', "' =A1", "'+cmd", "'@open"]]
  });
  console.log(
    'PASS wide sheets, cached results, inert raw formulas, external reference rejection and quoted multiline text'
  );
}
(async () => {
  const b = await engine.launch(process.env.LD_WEBKIT ? {} : { channel: 'chrome' });
  try {
    const p = await open(b);
    try {
      await verify(p);
      assert.deepEqual(errors, []);
    } catch (e) {
      console.error(await p.innerText('#ec-right'));
      throw e;
    }
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
