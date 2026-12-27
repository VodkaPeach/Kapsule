'use strict';
const {
  assert,
  browserTest,
  action,
  form,
  field,
  fromJson,
  book,
  view,
  snapshot
} = require('./support/writing-browser.cjs');
const fs = require('node:fs/promises');
const { sample } = require('./writing-batch.cjs');
browserTest(async (p) => {
  p.setDefaultTimeout(4600);
  const doc = sample(2);
  doc.texts[0].text = '=原文本\n"测试"';
  await fromJson(p, doc);
  await view(p, 'library');
  const show = async () => {
    await action(p, 'table-tools');
    await form(p, 'sheet');
  };
  await show();
  const get = async (ext) => {
    const save = p.waitForEvent('download');
    await form(p, 'get-sheet', ext);
    const d = await save;
    return fs.readFile(await (await d).path());
  };
  const csv = (await get('csv')).toString('utf8');
  assert.match(csv, /'=原文本/);
  const xlsx = await get('xlsx');
  assert.equal(xlsx.toString('ascii', 0, 2), 'PK');
  const table = await p.evaluate(
    async (bytes) => {
      const sheets = await EC.readSheets(new File([new Uint8Array(bytes)], 'writing.xlsx'));
      const rows = await sheets[0].read();
      const untouched = GW.readTable(K.projectView.get(), rows, { name: 'writing.xlsx' });
      return { rows, unchanged: untouched.texts.length };
    },
    [...xlsx]
  );
  assert.equal(table.unchanged, 0);
  assert(table.rows[0].includes('原文版本'));
  assert.equal(table.rows[1][5], doc.texts[0].text);
  await field(p, 'sheet-file').setInputFiles({
    name: 'translation.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(csv.replace("'+", '+').replace("'=原文本", '=新文本').replace('待审核', '已批准'))
  });
  await form(p, 'submit');
  await p.locator('#exchange [data-io=apply]').waitFor();
  await snapshot(p, 'sheet');
  await p.click('#exchange [data-io=apply]');
  await p.locator('#exchange').waitFor({ state: 'hidden' });
  const result = await book(p);
  assert.equal(result.revisions.length, 3);
  assert.equal(result.revisions.at(-1).text, '=新文本\n"测试"');
  assert.equal(result.decisions.length, 0);
  const ok = await p.evaluate(async (rows) => {
    rows[1][5] = { original: '=C2', result: '试图拼接' };
    try {
      GW.readTable(K.projectView.get(), rows, { name: 'sample.xlsx' });
      return false;
    } catch (e) {
      return /公式/.test(String(e));
    }
  }, table.rows);
  assert.equal(ok, true);
  console.log(
    'PASS read-only review columns, literal XLSX cells, safe CSV round-trip, external edits pending'
  );
});
