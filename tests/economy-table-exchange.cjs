'use strict';
const { X, blank, P, assert } = require('./support/level-model.cjs'),
  E = window.EC;
const full = E.labSample(),
  delta = E.labDelta(),
  minimal = E.tableMinimal();
const ok = (s, d, o) => {
  const before = structuredClone(s),
    c = X.preview(s, d, o);
  assert.deepEqual(c.problems, []);
  assert.deepEqual(s, before);
  return c;
};
for (const [type, data] of Object.entries({ full, delta, minimal }))
  assert.deepEqual(data, require('../docs/ai/examples/tables-' + type + '.economy.json'));
const base = blank();
for (const data of [minimal, full]) {
  const first = ok(base, data);
  assert.deepEqual(first.warnings, []);
  const s = X.commitData(base, first);
  assert.deepEqual(P.normalize(s).economy, s.economy);
  assert.equal(ok(s, data).changed, false);
  const out = X.exportData(s, 'economy'),
    target = ok(blank(), out).result;
  assert.equal(ok(target, out).changed, false);
  for (const k of E.collections) assert.equal(s.economy[k].length, target.economy[k].length, k);
}
const s = X.commitData(base, ok(base, full)),
  d = s.economy;
const source = X.commitData(s, ok(s, delta));
assert.equal(ok(source, delta).changed, false);
const gridValue = (s) => {
  const sc = E.scene(s);
  return E.context(sc).grid().read(sc.d.ecRows[2].id, sc.d.ecColumns[1].id).value;
};
assert.equal(gridValue(source), 1.4);
assert.equal(gridValue(source.snapshots[0].data), 1.3);
const old = X.commitData(base, ok(base, E.ship()));
for (const t of [old, old.snapshots[0].data])
  for (const k of E.collections) if (E.schema[k].extended) delete t.economy[k];
const updated = P.normalize(old);
for (const t of [updated, updated.snapshots[0].data]) assert.deepEqual(t.economy.ecTables, []);
assert.equal(old.economy.ecTables, undefined);
assert.equal(old.snapshots[0].data.economy.ecTables, undefined);
console.log('PASS full, minimal, delta, idempotent reimport, pre-table v8 projects and nested snapshots');
const scoped = (k, index = 0) => X.exportData(s, 'economy', { scope: k, ids: [d[k][index].id] });
for (const k of ['ecTables', 'ecCurves', 'ecPlans', 'ecTemplates', 'ecQueries', 'ecSubjects', 'ecModels']) {
  const out = scoped(k),
    preview = ok(blank(), out);
  assert.deepEqual(preview.warnings, [], k);
  assert.equal(ok(preview.result, out).changed, false, k);
}
const curve = scoped('ecCurves');
assert.equal(curve.ecTables.length, 1);
assert.equal(curve.ecCells.length, 15);
assert.equal(curve.ecModels.length, 0);
const gear = scoped('ecTables', 1);
assert.equal(gear.ecBindings.length, 4);
assert.equal(gear.items.length, 2);
assert.equal(gear.ecCells.length, 0);
assert.equal(scoped('ecModels').ecAssignments.length, 1);
const linked = E.scene(ok(blank(), gear).result);
assert.equal(E.context(linked).grid().read(linked.d.ecRows[0].id, linked.d.ecColumns[0].id).value, 150);
const noLast = scoped('ecTables');
const last = noLast.ecRows.pop().id;
noLast.ecCells = noLast.ecCells.filter((r) => r.rowId !== last);
const fewer = ok(s, noLast, { mode: 'replace' });
assert.equal(fewer.result.economy.ecRows.length, d.ecRows.length - 1);
assert.equal(fewer.result.economy.ecCells.length, d.ecCells.length - 3);
assert.equal(fewer.result.economy.ecCurves.length, d.ecCurves.length);
assert.equal(ok(fewer.result, noLast, { mode: 'replace' }).changed, false);
assert.throws(() => X.preview(s, { ...delta, delete: { ecTables: ['depths'] } }));
const missing = structuredClone(full);
missing.ecCells[0].columnId = 'priceColumn';
assert.throws(() => X.preview(blank(), missing), /配置表/);
const duplicate = structuredClone(full);
duplicate.ecCells.push({ ...duplicate.ecCells[1], id: 'doppel' });
assert.throws(() => X.preview(blank(), duplicate), /重复/);
console.log(
  'PASS table replacement, child removal, shared capsule and curve dependency inclusion, invalid source protection'
);
const mine = structuredClone(s);
const value = mine.economy.ecCells.find(
  (r) => r.rowId === d.ecRows[2].id && r.columnId === d.ecColumns[1].id
);
value.value = 1.35;
mine.economy.ecPoints[2].at = 21;
const diff = X.preview(mine, delta);
assert.equal(diff.conflicts.length, 1);
assert(diff.problems.length);
for (const choice of ['local', 'remote']) {
  const merged = ok(mine, delta, { decisions: { [diff.conflicts[0].t]: choice } }).result;
  assert.equal(gridValue(merged), choice === 'local' ? 1.35 : 1.4);
  assert.equal(merged.economy.ecPoints[2].amount, 1.25);
  assert.equal(merged.economy.ecPoints[2].at, 21);
  assert.equal(ok(merged, delta).changed, false);
}
const changed = structuredClone(s);
changed.snapshots = [{ id: 'first', data: s }];
const cell = changed.economy.ecCells[1];
delete cell.value;
cell.formula = '1.07';
for (const opt of [{ snapshot: 'first' }, { origin: full.source }]) {
  const patch = X.delta(changed, 'economy', opt);
  assert.deepEqual(patch.ecCells[0].unset, ['value']);
  const target = ok(s, patch).result;
  assert.equal(target.economy.ecCells[1].formula, '1.07');
  assert.equal(ok(target, patch).changed, false);
}
console.log(
  'PASS same-cell conflict, independent control coordinates, replay choices, formula replacement with unset'
);
const a = d.ecSubjects[0],
  key = 'def:' + d.ecDefinitions.find((r) => r.name === '换装费用').id,
  sc = E.scene(s);
assert.equal(E.context(sc).resolve(key).value, 80);
assert.equal(E.context(E.scene(s, null, null, true)).resolve(key).value, 150);
assert.equal(
  E.context(sc, undefined, undefined, new Map([['subject:' + a.id, a.bindingId]])).resolve(key).value,
  150
);
assert.equal(E.context(sc).resolve(key).value, 80);
const broken = structuredClone(s);
broken.economy.ecAssignments[0].bindingId = d.ecBindings[0].id;
assert.throws(() => E.validate(broken), /共用/);
assert(E.dependencyTree(sc, 'ecCells', d.ecCells[1].id, 'users').some((r) => r.name === '水深耗氧倍率'));
assert(E.dependencyTree(sc, 'ecPoints', d.ecPoints[0].id, 'users').some((r) => r.name === '耗氧需求'));
const unsafe = structuredClone(s);
unsafe.economy.ecCells.push({
  id: 'external',
  rowId: d.ecRows[0].id,
  columnId: d.ecColumns[3].id,
  original: '=EXTERNAL()'
});
assert.match(E.context(E.scene(unsafe)).grid().safe(d.ecRows[0].id, d.ecColumns[3].id).error, /原文/);
console.log(
  'PASS default, model and temporary subject, typed ownership, reverse lookup and untrusted formula preserved as text'
);

{
  const next = structuredClone(s),
    d = next.economy;
  const stock = d.ecStocks[0],
    tableId = d.ecTables[0].id,
    modelId = stock.modelId;
  d.ecDefinitions.push({ id: 'lim', name: '动态容量', role: 'variable', unit: '点', value: 600 });
  d.ecColumns.push({ id: 'slot', tableId, name: '可用容量', unit: '点', formula: '[def:lim]' });
  stock.capacity = 'at([col:slot],[row:' + d.ecRows[0].id + '])';
  d.ecRules = [{ id: 'cap', modelId, kind: 'assign', name: '收缩', variableId: 'lim', amount: 10 }];
  d.ecNodes = [];
  E.validate(next);
  let run = E.simulate(E.scene(next));
  assert.equal(run.last.status, 'failed');
  assert.match(run.last.reason, /超出新容量 490/);
  assert.equal(run.variables.has('lim'), false);
  assert.equal(run.balances.get(stock.id), 500);
  d.ecRules[0].amount = 500;
  run = E.simulate(E.scene(next));
  assert.equal(run.last.status, 'done');
  assert.equal(run.variables.get('lim'), 500);
}
console.log('PASS indirect capacity reduction rejected atomically and exact capacity allowed');

{
  const dup = structuredClone(s);
  for (const [i, name] of ['x', 'index', 'first', '水深耗氧', 'subject:equipped'].entries())
    dup.economy.ecDefinitions.push({ id: 'same' + i, name, role: 'parameter', value: 1 });
  const named = E.scene(dup);
  for (let i = 0; i < 5; i++)
    assert.equal(named.bind(named.readable('[def:same' + i + ']')), '[def:same' + i + ']');
  assert.equal(scoped('ecTemplates').ecBindings.length, 4);
  const save = structuredClone(s);
  save.economy.ecCells[1].value = 1.12;
  for (const edit of [{ formula: '1.09', unset: ['value'] }, { formula: '1.09' }]) {
    const patch = { ...delta, ecCells: [{ id: 'mult0', ...edit }] };
    const review = X.preview(save, patch);
    assert.equal(review.conflicts.length, 1);
    for (const which of ['local', 'remote']) {
      const result = ok(save, patch, { decisions: { [review.conflicts[0].t]: which } }).result;
      const cell = result.economy.ecCells[1];
      assert.equal(cell.value, which === 'local' ? 1.12 : undefined);
      assert.equal(cell.formula, which === 'remote' ? '1.09' : undefined);
      assert.equal(ok(result, patch).changed, false);
    }
  }
  E.adjust(save, d.ecPlans[0].id, { cellId: d.ecCells[1].id, field: 'value', value: 1.13 }, X.uid);
  const entry = E.planDiff(save, d.ecPlans[0].id).find((a) => a.r.cellId);
  assert(entry.users.some(([kind, row]) => kind === 'ecCurves' && row.name === '水深耗氧'));
}
console.log(
  'PASS single choice for formula/value conflicts, repeat protection, linked template and plan impact'
);
