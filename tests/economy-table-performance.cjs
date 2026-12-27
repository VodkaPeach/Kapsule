'use strict';
const { chromium } = require('playwright');
const { open, errors } = require('./foundation.cjs');
const assert = require('node:assert/strict');

async function measure(n) {
  const s = K.projectView.get(),
    d = (s.economy = EC.empty()),
    tableId = 'depths';
  d.ecTables.push({ id: tableId, name: '水深与耗氧', mode: 'config' });
  d.ecColumns.push(
    { id: 'meters', name: '水深', tableId, unit: '米', order: 1 },
    { id: 'twice', name: '折返距离', tableId, unit: '米', order: 2, formula: '[col:meters] * 2' }
  );
  for (let i = 0; i < n; i++) {
    d.ecRows.push({ id: 'r' + i, tableId, order: i + 1 });
    d.ecCells.push({ id: 'a' + i, rowId: 'r' + i, columnId: 'meters', value: i });
  }
  const $ = (sel) => document.querySelector(sel),
    now = () => performance.now(),
    round = (a) => Math.round(a * 10) / 10;
  const sample = () => performance.memory?.usedJSHeapSize || 0;
  let t = now(),
    peak = sample();
  const o = { rows: n },
    normalized = KapsuleProjects.normalize(s);
  o.normalizeMs = round(now() - t);
  o.jsonBytes = new Blob([JSON.stringify(normalized)]).size;
  const db = await KapsuleProjects.openStore();
  t = now();
  await db.commit({ id: 'depths' + n, revision: 0, data: normalized, lastOpenedAt: Date.now() });
  o.idbCommitMs = round(now() - t);
  peak = Math.max(peak, sample());
  t = now();
  $('[data-area=graph]').click();
  $('[data-area=economy]').click();
  const desk = $('[name=ecDesk]');
  desk.value = 'ecTables';
  desk.dispatchEvent(new Event('change', { bubbles: true }));
  const flush = () => {
    const el = $('[data-cell][data-r="0"][data-c="1"]');
    el.getBoundingClientRect();
    return el.textContent;
  };
  flush();
  o.openMs = round(now() - t);
  const edits = [],
    m = n > 10000 ? 2 : 30;
  for (let i = 1; i <= m; i++) {
    await new Promise(requestAnimationFrame);
    const field = $('[data-ec-formula]');
    t = now();
    field.value = String(i);
    field.dispatchEvent(new Event('input', { bubbles: true }));
    $('[data-lab=cell-save]').click();
    const text = flush();
    edits.push(now() - t);
    if (s.economy.ecCells[0].value !== i || !text.includes(String(i * 2)))
      throw Error('Incorrect dependent column ' + i + ' ' + text);
    peak = Math.max(peak, sample());
  }
  o.samples = m;
  o.editP95ms = round(edits.sort((a, b) => a - b)[Math.ceil(m * 0.95) - 1]);
  o.peakHeapMiB = round(peak / 1048576);
  $('#btn-undo').click();
  if (s.economy === K.projectView.get().economy && s.economy.ecCells[0].value !== m - 1)
    throw Error('stale undo');
  if (K.projectView.get().economy.ecCells[0].value !== m - 1) throw Error('undo did not restore source');
  return o;
}
async function main() {
  const b = await chromium.launch({ channel: 'chrome', args: ['--enable-precise-memory-info'] });
  try {
    console.log('Chrome', b.version());
    for (const n of [100, 10000, 100000]) {
      const p = await open(b);
      await p.bringToFront();
      console.log(JSON.stringify(await p.evaluate(measure, n)));
      await p.context().close();
    }
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
}
if (process.env.KAPSULE_ECONOMY_PERF)
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
else console.log('SKIP set KAPSULE_ECONOMY_PERF=1 to measure grid latency');
