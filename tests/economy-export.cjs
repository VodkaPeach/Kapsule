'use strict';
const { chromium, webkit } = require('playwright'),
  { open, errors } = require('./foundation.cjs'),
  assert = require('node:assert/strict');
async function check(p) {
  const result = await p.evaluate(async () => {
    const E = window.EC,
      X = window.WorkspaceIO,
      b = K.projectView.get(),
      s = X.commitData(b, X.preview(b, E.deliverySample()));
    const d = s.economy,
      config = d.ecDeliveries[0],
      first = d.ecTables[0];
    const spec = { ...d.ecBatches[0], runs: 10, rounds: 3 };
    const records = [
      {
        meta: { engine: 'experiments', name: '十组原始数据', state: 'done' },
        payload: { engine: 'experiments', design: s, spec },
        rows: E.experiments(s, spec).rows
      }
    ];
    const files = {},
      content = {};
    const before = JSON.stringify(s);
    for (const format of Object.keys(E.deliveryFormats)) {
      const full = ['tsv', 'csv', 'xlsx', 'svg', 'analysis', 'archive'].includes(format);
      const opt = {
        ...(full ? {} : config),
        format,
        name: '回收 / 补给',
        figure: format === 'svg' ? 'curve' : 'model',
        ...(['tsv', 'csv', 'xlsx'].includes(format) ? { tableIdForReport: first.id } : {})
      };
      const file = await E.deliveryFile(s, opt, format === 'analysis' ? records : []);
      const { name, blob } = file;
      files[format] = [name, blob.type, blob.size];
      const data = new Uint8Array(await blob.arrayBuffer());
      if (format === 'archive')
        content[format] = (await K.archive.unpack(blob)).economy.ecDeliveries.map((r) => r.name);
      else if (format === 'pdf') content.pdf = new TextDecoder().decode(data.slice(0, 8));
      else if (format === 'png') {
        const url = URL.createObjectURL(blob),
          img = new Image();
        img.src = url;
        await img.decode();
        content.png = [img.width, img.height];
        URL.revokeObjectURL(url);
      } else if (format === 'xlsx') content.xlsx = Array.from(K.archive.unzip(data.buffer).keys());
      else if (['csv', 'tsv'].includes(format))
        content[format] = [
          ...data.slice(0, 3),
          ...E.parseDelimited(await blob.text(), format === 'csv' ? ',' : '\t')[3]
        ];
      else if (format === 'workspace') {
        const raw = JSON.parse(await blob.text());
        content[format] = [
          raw.ecModels.length,
          raw.ecScope.external.length,
          X.commitData(b, X.preview(b, raw)).economy.ecModels.length
        ];
      } else if (format === 'engine')
        content[format] = JSON.parse(await blob.text()).verification.cases.map(
          (c) => c.readings.find((r) => r.key === 'net').expected
        );
      else if (format === 'analysis') {
        const a = JSON.parse(await blob.text());
        content[format] = [
          a.results[0].summary.valid,
          a.results[0].samples,
          /snapshots|交换草稿|engineRefs|"design"|"events"/.test(JSON.stringify(a))
        ];
      } else content[format] = await blob.text();
    }
    const zipped = await E.deliveryFile(s, { format: 'png', modelIdForReport: d.ecModels[0].id });
    const pngs = Array.from(K.archive.unzip(await zipped.blob.arrayBuffer()).keys());
    let alive = true;
    const stopped = await E.deliveryFile(
      s,
      { ...config, format: 'pdf' },
      [],
      (status) => {
        if (status.count > 0) alive = false;
      },
      () => alive
    );
    const fail = [];
    for (const opt of [
      { format: 'analysis' },
      { format: 'svg', figure: 'stat' },
      { ...config, dependencies: 'picked', format: 'pdf' }
    ]) {
      try {
        await E.deliveryFile(s, opt);
        fail.push('accepted');
      } catch (e) {
        fail.push(e.message);
      }
    }
    return { files, content, unchanged: before === JSON.stringify(s), pngs, stopped: !stopped, fail };
  });
  const { files, content, pngs } = result;
  assert.equal(Object.keys(files).length, 12);
  for (const [format, [name, mime, size]] of Object.entries(files)) {
    assert(!name.includes('/') && size > 32 && mime, format + ' ' + name);
    assert(
      name.endsWith(
        '.' +
          ({
            workspace: 'economy.json',
            engine: 'economy.engine.json',
            archive: 'kapsule',
            analysis: 'economy.analysis.json'
          }[format] || format)
      ),
      name
    );
  }
  assert.match(content.pdf, /^%PDF/);
  assert.deepEqual(content.png, [2400, 1600]);
  assert(pngs.length === 4 && pngs.every((n) => n.endsWith('.png')));
  assert.deepEqual(content.workspace, [2, 0, 2]);
  assert.deepEqual(content.engine, [27, 28]);
  assert.deepEqual(content.analysis, [10, undefined, false]);
  assert.equal(content.archive.length, 2);
  assert.match(content.svg, /水深耗氧/);
  assert.match(content.md, /28金币/);
  assert.match(content.html, /逐件取整/);
  assert.deepEqual(content.csv, content.tsv);
  assert.deepEqual(content.csv.slice(0, 3), [239, 187, 191]);
  assert.equal(content.csv[6], '45.5');
  assert(content.xlsx.includes('xl/worksheets/sheet1.xml'));
  assert(result.stopped && result.unchanged);
  assert.match(result.fail[0], /记录/);
  assert.match(result.fail[1], /统计指标/);
  assert.match(result.fail[2], /依赖/);
  console.log(
    'PASS 12 formats, book and archive read-back, PNG size and pages, PDF header, CSV/TSV, scoped JSON, cancellation and privacy'
  );
}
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
