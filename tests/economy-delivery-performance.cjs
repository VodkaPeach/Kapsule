'use strict';
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { open, errors } = require('./foundation.cjs');

function measure(count) {
  const E = window.EC,
    s = K.projectView.get(),
    d = (s.economy = E.empty()),
    tableId = 'cost';
  d.ecTables.push({ id: tableId, name: '逐层补给成本', mode: 'config' });
  d.ecColumns.push(
    { id: 'cost', name: '单程', unit: '金币', tableId, order: 1 },
    { id: 'round', name: '往返', tableId, unit: '金币', order: 2, formula: '[col:cost] * 2' },
    { id: 'index', name: '层数', tableId, order: 3, formula: '[index]' }
  );
  for (let i = 1; i <= count; i++) {
    d.ecRows.push({ id: 'r' + i, tableId, order: i });
    d.ecCells.push({ id: 'c' + i, rowId: 'r' + i, columnId: 'cost', value: i });
  }
  const result = { rows: count };
  const start = performance.now();
  const pick = E.deliveryDesign(s, {
    scope: 'selection',
    picks: [{ kind: 'ecRows', id: 'r' + count, columnId: 'round' }]
  });
  result.regionMs = +(performance.now() - start).toFixed(1);
  result.cells = pick.ecCells.length;
  result.columns = pick.ecColumns.length;
  const begin = performance.now();
  const selected = E.deliveryDesign(s, { scope: 'selection', picks: [{ kind: 'ecTables', id: tableId }] });
  result.wholeMs = +(performance.now() - begin).toFixed(1);
  result.workspaceBytes = new Blob([JSON.stringify(selected)]).size;
  const before = performance.now();
  const file = E.engineDelivery(
    s,
    { format: 'engine', scope: 'selection', picks: [{ kind: 'ecTables', id: tableId }] },
    selected
  );
  result.engineMs = +(performance.now() - before).toFixed(1);
  result.engineBytes = new Blob([JSON.stringify(file)]).size;
  result.last = file.static.tables[0].rows.at(-1).values;
  result.unverified = file.unverified.length;
  result.heapMiB = +(performance.memory.usedJSHeapSize / 1048576).toFixed(1);
  return result;
}
async function main() {
  const b = await chromium.launch({ channel: 'chrome', args: ['--enable-precise-memory-info'] });
  try {
    for (const count of [100, 10000]) {
      const p = await open(b);
      const result = await p.evaluate(measure, count);
      console.log('Delivery', b.version(), JSON.stringify(result));
      assert.deepEqual(result.last, [count, 2 * count, count]);
      assert.equal(result.unverified, 0);
      assert.equal(result.cells, 1);
      assert.equal(result.columns, 2);
      await p.context().close();
    }
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
}
if (require.main === module && process.env.KAPSULE_ECONOMY_PERF)
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
