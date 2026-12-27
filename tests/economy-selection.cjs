'use strict';
const { X, blank, P, assert } = require('./support/level-model.cjs'),
  E = window.EC,
  { token: t } = E;
const ok = (s, file, opt = {}) => {
  const saved = structuredClone(s),
    p = X.preview(s, file, opt);
  assert.deepEqual(p.problems, []);
  assert.deepEqual(s, saved);
  return p;
};
const b = blank(),
  original = E.searchSample(),
  s = X.commitData(b, ok(b, original)),
  d = s.economy;
const scope = (ids, options = {}, state = s) =>
  X.exportData(state, 'economy', { scope: 'selection', ids, ...options });
const key = (k, i = 0) => t(k, d[k][i].id);
const at = (i, j) => t('region', [d.ecRows[i].id, d.ecColumns[j].id]);
const node = d.ecNodes.find((r) => r.ruleId === d.ecRules[0].id);
const targets = [at(2, 3), t('ecNodes', node.id), key('ecRecipes', 1)];
const mixed = scope(targets);
assert.equal(mixed.scope, 'selection');
assert.deepEqual(mixed.ecScope.external, []);
assert.equal(mixed.ecRules.length, 1);
assert.equal(mixed.ecRecipes.length, 1);
assert.equal(mixed.ecParts.length, d.ecParts.filter((r) => r.recipeId === d.ecRecipes[1].id).length);
assert.equal(mixed.ecRows.length, 1);
assert.deepEqual(
  mixed.ecColumns.map((r) => r.name),
  ['耗氧倍率', '预计耗氧']
);
assert.deepEqual(
  mixed.ecCells.map((r) => r.value),
  [1.3]
);
assert.equal(mixed.ecQueries.length, 0);
assert.equal(mixed.ecTables.length, 1);
assert.equal(mixed.ecNodes.length, 1);
assert.equal(mixed.ecScope.focus.ecNodes[0], node.id);
assert(!X.canReplace(mixed));
for (const mode of ['replace', 'new']) assert.throws(() => X.preview(b, mixed, { mode }), /合并|替换/);
const p = ok(b, mixed),
  inProject = X.commitData(b, p),
  local = inProject.economy;
assert.deepEqual(P.normalize(inProject).economy, local);
assert.equal(
  E.context(E.scene(inProject)).grid().read(local.ecRows[0].id, local.ecColumns[1].id).value,
  45.5
);
assert.equal(ok(inProject, mixed).changed, false);
console.log(
  'PASS mixed graph, recipe and calculated table region with exact dependencies and merge-only identity'
);

const focused = [key('ecDefinitions', 10), key('ecDefinitions', 17)];
const lean = scope(focused, { dependencies: 'picked' });
assert.deepEqual(
  lean.ecDefinitions.map((r) => r.name),
  ['可售收入', '游速']
);
assert.deepEqual(lean.ecScope.external.map((r) => r.name).sort(), ['背包估值', '回收率'].sort());
assert.equal(ok(s, lean).changed, false);
const partial = ok(b, lean);
assert.equal(partial.external.held.length, 1);
assert.deepEqual(partial.external.missing.map((r) => r.name).sort(), ['背包估值', '回收率'].sort());
assert.deepEqual(
  partial.result.economy.ecDefinitions.map((r) => r.name),
  ['游速']
);
assert(partial.warnings.some((x) => /未验证/.test(x)));
const saved = P.normalize(X.commitData(b, partial));
assert.equal(ok(saved, lean).changed, false);
const hold = saved.exchange.economyPending[0];
assert.equal(hold.file.ecDefinitions.length, 1);
const deps = scope([key('ecDefinitions', 9), key('ecDefinitions', 4)]);
const withInput = X.commitData(saved, ok(saved, deps));
const resolved = ok(withInput, hold.file, { revisit: hold.id });
assert.equal(resolved.result.exchange.economyPending, undefined);
assert.equal(resolved.result.economy.ecDefinitions.length, 4);
assert.equal(ok(resolved.result, lean).changed, false);
const child = E.scene(resolved.result);
assert.equal(
  E.context(child).resolve('def:' + child.d.ecDefinitions.find((r) => r.name === '可售收入').id).value,
  0
);
const allIncluded = scope(focused, { exclude: [key('ecDefinitions', 9)] });
assert.equal(allIncluded.ecScope.external.length, 1);
assert.equal(allIncluded.ecDefinitions.length, 3);
const localIds = {};
const external = X.commitData(b, ok(b, { ...deps, source: 'unrelated' }));
let unbound = ok(external, lean);
assert.equal(unbound.external.missing.length, 2);
for (const r of unbound.external.missing)
  localIds[t(r.kind, r.id)] = external.economy[r.kind].find((x) => x.name === r.name).id;
const bound = ok(external, lean, { matches: localIds });
assert.equal(bound.external.resolved.length, 2);
assert.equal(bound.result.economy.ecDefinitions.length, 4);
assert.equal(ok(bound.result, lean).changed, false);
for (const bad of [
  { ...lean, scope: 'all' },
  { ...lean, ecScope: { focus: {}, external: [] } },
  { ...lean, ecScope: { ...lean.ecScope, external: [...lean.ecScope.external, lean.ecScope.external[0]] } }
])
  assert.throws(() => X.parse(bad), /组合选区|选区标识|引用重复/);
console.log(
  'PASS external reference mapping, unresolved storage, unaffected rows, re-open, resolve and repeat'
);

const edited = structuredClone(s);
edited.snapshots = [{ data: s, id: 'start' }];
const price = edited.economy.ecCells[7];
price.value = 1.47;
edited.economy.ecCells[13].value = 4;
edited.economy.ecCells.splice(12, 1);
for (const base of [{ snapshot: 'start' }, { origin: original.source }]) {
  const delta = X.delta(edited, 'economy', { scope: 'selection', ids: [at(2, 1)], ...base });
  assert.deepEqual(delta.ecCells, [{ id: base.origin ? 'mult20' : price.id, value: 1.47 }]);
  assert.deepEqual(delta.delete, {});
  assert.deepEqual(delta.ecScope.focus.ecCells, [delta.ecCells[0].id]);
  const shared = X.preview(s, delta);
  assert.equal(shared.conflicts.length, 1);
  assert.match(shared.conflicts[0].label, /水深耗氧/);
  const fresh = ok(s, delta, { decisions: { [shared.conflicts[0].t]: 'remote' } }).result;
  assert.equal(fresh.economy.ecCells[7].value, 1.47);
  assert.equal(fresh.economy.ecCells[13].value, d.ecCells[13].value);
  assert.equal(fresh.economy.ecCells.length, d.ecCells.length);
  assert.equal(ok(fresh, delta).changed, false);
}
const addition = structuredClone(edited);
addition.economy.ecDefinitions.push({ id: 'late', name: '新参数', value: 5 });
const justAdded = X.delta(addition, 'economy', {
  scope: 'selection',
  ids: [t('ecDefinitions', 'late')],
  snapshot: 'start'
});
assert.equal(ok(s, justAdded).result.economy.ecDefinitions.at(-1).value, 5);
const simple = scope([key('ecDefinitions', 29)], { dependencies: 'picked' });
assert.deepEqual(
  simple.ecScope.external.map((a) => a.name),
  ['一件遗物的回收收入', '补给费用']
);
assert(!JSON.stringify(simple).includes(d.ecBindings[0].id));
const drop = scope([key('ecDefinitions', 29)], { exclude: [key('ecDefinitions', 28)] });
assert.equal(drop.items.length, 0);
assert.deepEqual(
  drop.ecDefinitions.map((a) => a.name),
  ['补给费用', '成功打捞一件的净收益']
);
assert.equal(drop.ecScope.external.length, 1);
const task = scope([key('ecStudies', 0)]);
const plan = ok(b, task).result;
assert.equal(E.study(plan, plan.economy.ecStudies[0].id).passing, 7);
for (const [k, n, m] of [
  ['ecRows', 1, 3],
  ['ecColumns', 5, 5],
  ['ecTables', 5, 15]
]) {
  const table = scope([key(k, k === 'ecColumns' ? 1 : 0)]);
  assert.equal(table.ecRows.length, n);
  assert.equal(table.ecCells.length, m);
  ok(b, table);
}
console.log(
  'PASS compared selections, new focus, privacy of omitted dependencies, whole rows, columns and numeric experiments'
);

const selectedRecipe = scope([key('ecRecipes', 1)], { dependencies: 'picked' });
assert.equal(selectedRecipe.ecParts.length, mixed.ecParts.length);
assert.deepEqual(selectedRecipe.ecScope.focus, { ecRecipes: [d.ecRecipes[1].id] });
assert.deepEqual(
  selectedRecipe.ecScope.external.map((a) => a.name),
  ['机械零件', '钛合金', '高级工作台', '维修包']
);
const selectedTable = scope([key('ecTables')], { dependencies: 'picked' });
assert.equal(selectedTable.ecRows.length, 5);
assert.equal(selectedTable.ecCells.length, 15);
const selectedColumn = scope([key('ecColumns', 1)], { dependencies: 'picked' });
assert.equal(selectedColumn.ecColumns.length, 1);
assert.equal(selectedColumn.ecRows.length, 5);
assert.equal(selectedColumn.ecCells.length, 5);
const curve = scope([key('ecCurves', 1)], { dependencies: 'picked' });
assert.equal(curve.ecPoints.length, d.ecPoints.filter((p) => p.curveId === d.ecCurves[1].id).length);
console.log('PASS single-object exports include owned contents while dependencies remain external');

const erased = structuredClone(s);
erased.snapshots = [{ id: 'preErase', data: s }];
const single = erased.economy.ecCells[7];
erased.economy.ecCells.splice(7, 2);
for (const base of [{ origin: original.source }, { snapshot: 'preErase' }]) {
  const delta = X.delta(erased, 'economy', {
    scope: 'selection',
    ids: [t('region', [single.rowId, single.columnId])],
    ...base
  });
  assert.deepEqual(delta.delete, { ecCells: [base.origin ? 'mult20' : single.id] });
  const result = ok(s, delta).result.economy.ecCells;
  assert.equal(result.length, d.ecCells.length - 1);
  assert(result.every((r) => r.id !== single.id));
  assert(result.some((r) => r.id === d.ecCells[8].id));
}
const erasedParts = structuredClone(s),
  part = erasedParts.economy.ecParts.splice(0, 1)[0];
const deltaParts = X.delta(erasedParts, 'economy', {
  scope: 'selection',
  ids: [t('ecRecipes', part.recipeId)],
  origin: original.source
});
assert.deepEqual(deltaParts.delete, { ecParts: [original.ecParts[0].id] });
console.log(
  'PASS selection delta carries only the deleted cells in the selected region and owned recipe lines'
);
