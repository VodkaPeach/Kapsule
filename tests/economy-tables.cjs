'use strict';
const { assert, blank, P, X } = require('./support/level-model.cjs'),
  E = window.EC;
function lab() {
  const s = blank(),
    a = E.labSample();
  s.items = a.items;
  for (const k of E.collections) s.economy[k] = a[k];
  return P.normalize(s);
}
const scene = (s) => E.scene(s),
  ctx = (s) => E.context(scene(s)),
  table = (s) => ctx(s).grid(),
  sample = (s, id, x) => ctx(s).curve().value(id, x);
const change = (s, r, c, input, extra = {}) =>
  E.planEdits(scene(s), [{ rowId: r, columnId: c, input, ...extra }]);
function set(s, r, c, input, extra) {
  const p = change(s, r, c, input, extra);
  assert.deepEqual(p.issues, []);
  E.applyEdits(s, p);
  E.validate(s);
}
const near = (a, b) => assert(Math.abs(a - b) < 1e-9, a + ' ≠ ' + b);
{
  const s = lab(),
    a = scene(s),
    c = ctx(s);
  assert.equal(c.resolve('耗氧需求').value, 35);
  assert.equal(c.number(a.bind('采样([水深耗氧], 15)')), 1.2);
  assert.equal(c.number(a.bind('查表(水深能见度, 15)'), '米'), 28);
  assert.equal(c.number('at([col:sight],[row:depth10])', '米'), 32);
  assert.equal(c.number('[cell:mult30]'), 1.6);
  assert.throws(() => c.number('sample([curve:pressureCurve],[def:cost])'), /单位/);
  assert.throws(() => c.number('sample([curve:contrast],10)'), /只用于对照/);
  assert.equal(E.simulate(a).last.net, 155);
  set(s, 'depth20', 'mult', '1.5');
  assert.equal(sample(s, 'pressureCurve', 15), 1.3);
  E.moveControl(s, 'pressureCurve', 'depth20', 20, 1.4);
  assert.equal(table(s).read('depth20', 'mult').value, 1.4);
  assert.equal(table(s).read('depth20', 'airCost').value, 49);
  assert.equal(sample(s, 'pressureCurve', 15), 1.25);
  const fixed = E.freezeSamples(scene(s), 'pressureCurve', '固定样本', 0, 40, 4);
  set(s, 'depth20', 'mult', '1.3');
  assert.equal(fixed.ecCells[5].value, 1.4);
  assert.equal(table(s).read('depth20', 'airCost').value, 45.5);
  assert.throws(() => E.moveControl(s, 'contrast', 'contrast0', 0, 2), /只读/);
  assert.equal(sample(s, 'alternate', 20), 1.25);
  E.moveControl(s, 'alternate', null, 20, 1.7);
  assert.equal(sample(s, 'alternate', 20), 1.7);
  assert.equal(sample(s, 'alternate', 10), 1.0625);
  assert.match(scene(s).m.ecCurves.get('alternate').formula, /\[x\]/);
  assert.deepEqual(E.auditTables(scene(s)).issues, []);
  const cloned = E.duplicateObject(s.economy, 'ecTables', 'depths', '副本');
  const copy = E.tableIndex(scene(s)).columns.get(cloned);
  assert.equal(copy[3].formula, '[col:' + copy[1].id + '] * [def:time] * [def:speed]');
  E.validate(s);
  E.removeObject(s, 'ecTables', cloned);
  E.validate(s);
  assert.throws(() => E.removeObject(s, 'ecTables', 'depths'), /引用/);
  const dep = E.dependencyTree(scene(s), 'ecDefinitions', 'need');
  assert(dep.some((a) => a.id === 'mult20'));
  assert(E.dependencyTree(scene(s), 'ecDefinitions', 'speed', 'users').some((a) => a.id === 'dive'));
}
console.log(
  'PASS formula, table, curve and simulation use one source, independent sampling, protected dependencies'
);
{
  const s = lab(),
    d = s.economy;
  const requests = ['gearTablebottle', 'pricesbottle'].map((rowId, i) => ({
    rowId,
    columnId: i ? 'secondPrice' : 'priceColumn',
    operation: 'percent',
    input: 10
  }));
  let edited = E.planEdits(scene(s), requests);
  assert.equal(edited.duplicate, 1);
  assert.equal(edited.changes.length, 1);
  assert.equal(table(s).read('gearTablebottle', 'priceColumn').value, 150);
  E.applyEdits(s, edited);
  assert.equal(table(s).read('pricesbottle', 'secondPrice').value, 165);
  const wrong = E.planEdits(scene(s), [
    { ...requests[0], input: 20 },
    { ...requests[1], input: 40 }
  ]);
  assert.match(wrong.issues[0], /同一来源/);
  assert.throws(() => E.applyEdits(s, wrong));
  assert.equal(table(s).read('pricesbottle', 'secondPrice').value, 165);
  for (let i = 1; i <= 3; i++) {
    s.levelDesign.objects.push({
      id: 'fish' + i,
      capsuleId: 'bottle',
      attrs: i === 2 ? { 采购价: '110' } : {}
    });
    d.ecRows.push({
      id: 'local' + i,
      tableId: 'prices',
      order: i + 2,
      capsuleId: 'bottle',
      objectId: 'fish' + i
    });
  }
  const read = () => [1, 2, 3].map((i) => table(s).read('local' + i, 'secondPrice').value);
  const base = change(s, 'gearTablebottle', 'priceColumn', 140);
  assert.equal(base.affected, 2);
  E.applyEdits(s, base);
  assert.deepEqual(read(), [140, 110, 140]);
  set(s, 'local2', 'secondPrice', null);
  assert.deepEqual(read(), [140, 140, 140]);
  set(s, 'local1', 'secondPrice', 120);
  assert.deepEqual(read(), [120, 140, 140]);
  assert.equal(table(s).read('gearTablebottle', 'priceColumn').value, 140);
  const template = d.ecTemplates[0];
  assert.equal(E.bindTemplates(s, template, ['bottle', 'spare']), 0);
  assert.equal(E.bindTemplates(s, template, ['oxygen'], false), 2);
  assert(!template.capsuleIds.includes('oxygen'));
  d.ecDefinitions.push({ id: 'mass', name: '重量', role: 'attribute', unit: '千克', value: 1 });
  template.definitionIds.push('mass');
  assert.equal(E.bindTemplates(s, template, template.capsuleIds), 2);
  assert.equal(s.items.find((a) => a.id === 'oxygen').attrs.length, 2);
  assert.equal(s.items.find((a) => a.id === 'bottle').attrs.length, 3);
  assert.equal(table(s).read('gearTablebottle', 'priceColumn').value, 140);
  E.validate(s);
}
console.log(
  'PASS two tables edit each capsule once, duplicates conflict, inherited object values and template sync'
);
{
  const s = lab(),
    d = s.economy;
  d.ecColumns.push({
    id: 'sale',
    tableId: 'depths',
    name: '逐级售价',
    order: 6,
    formula: 'if([first], 100, floor([prev:sale]*1.15))'
  });
  const read = () =>
    E.filterRows(scene(s), 'depths', {
      sort: 'meters',
      desc: true,
      filters: [
        { id: 'meters', op: 'ge', value: 10 },
        { id: 'meters', op: 'lt', value: 40 }
      ]
    }).map((r) => table(s).read(r.id, 'sale').value);
  assert.deepEqual(read(), [151, 132, 115]);
  set(s, 'depth10', 'sale', 200);
  assert.deepEqual(read(), [264, 230, 200]);
  set(s, 'depth10', 'sale', null);
  assert.deepEqual(read(), [151, 132, 115]);
  set(s, 'depth10', 'sale', '=[next:mult] + [index]');
  assert.equal(table(s).read('depth10', 'sale').value, 3.3);
  set(s, 'depth10', 'sale', '=[col:sale]');
  assert.match(table(s).safe('depth10', 'sale').error, /循环/);
  assert.equal(ctx(s).resolve('耗氧需求').value, 35);
  for (const [operation, expected] of [
    ['series', [2, 5, 8]],
    ['powers', [2, 6, 18]]
  ]) {
    const preview = E.planEdits(
      scene(s),
      d.ecRows
        .slice(0, 3)
        .map((r, index) => ({ rowId: r.id, columnId: 'sale', input: 2, index, increment: 3, operation }))
    );
    assert.deepEqual(
      preview.changes.map((a) => a.next),
      expected
    );
  }
  assert.match(change(s, 'depth20', 'mult', 0, { operation: 'divide' }).issues[0], /零/);
  set(s, 'depth10', 'meters', '1000 厘米');
  assert.equal(table(s).read('depth10', 'meters').value, 10);
  set(s, 'depth10', 'meters', '1e1');
  assert.equal(table(s).read('depth10', 'meters').value, 10);
  set(s, 'depth10', 'meters', 20);
  assert(E.auditTables(scene(s)).duplicates.has(E.token('depth10', 'meters')));
  assert.throws(() => ctx(s).number('lookup([query:visible], 15)', '米'), /重复/);
}
console.log(
  'PASS ordered formulas survive sorting, filters, fill, local override, cycles and duplicate keys'
);
{
  const s = lab(),
    d = s.economy,
    q = d.ecQueries[0];
  const read = (n, second) =>
    ctx(s).number('lookup([query:visible],' + n + (second === undefined ? '' : ',' + second) + ')', '米');
  for (const [mode, expect] of [
    ['below', 32],
    ['above', 24],
    ['linear', 27.2],
    ['nearest', 24]
  ]) {
    q.match = mode;
    near(read(16), expect);
  }
  q.match = 'exact';
  assert.throws(() => read(16), /未命中/);
  q.fallback = 11;
  assert.equal(read(16), 11);
  delete q.fallback;
  q.match = 'pair';
  q.key2Id = 'mult';
  assert.equal(read(20, 1.3), 24);
  assert.throws(() => read(20, 1.4), /未命中/);
  d.ecColumns.push({ id: 'high', name: '上限', tableId: 'depths', unit: '米' });
  d.ecRows
    .slice(0, 5)
    .forEach((r, i) => d.ecCells.push({ id: 'end' + i, columnId: 'high', rowId: r.id, value: (i + 1) * 10 }));
  q.match = 'interval';
  q.endId = 'high';
  delete q.key2Id;
  assert.equal(read(10), 32);
  assert.equal(read(49.99), 8);
  assert.throws(() => read(50), /未命中/);
  q.leftOpen = true;
  q.rightClosed = true;
  assert.equal(read(10), 40);
  assert.equal(read(50), 8);
  q.match = 'band';
  q.key2Id = 'mult';
  assert.equal(read(30, 1.3), 24);
  q.match = 'interval';
  delete q.key2Id;
  set(s, 'depth10', 'high', 22);
  assert.throws(() => read(15), /重叠/);
  set(s, 'depth10', 'high', 19);
  assert.throws(() => read(20), /未命中/);
  assert(E.auditTables(scene(s)).issues.some((r) => r.message.includes('空缺')));
  assert.equal(ctx(s).resolve('补给费用').value, 100);
}
console.log(
  'PASS exact, two-key, range, classified bands, interval endpoints and gaps, nearest, lower, upper, interpolation'
);
{
  const s = lab(),
    a = s.economy.ecCurves.find((v) => v.id === 'cargo');
  const get = (x) => sample(s, 'cargo', x);
  a.interpolation = 'exact';
  assert.throws(() => get(15), /指定点/);
  a.interpolation = 'step';
  assert.equal(get(15), 1.05);
  a.interpolation = 'linear';
  assert.equal(get(15), 1.125);
  a.boundary = 'extend';
  assert.equal(get(40), 1.8);
  a.boundary = 'hold';
  assert.equal(get(-1), 1);
  a.boundary = 'default';
  a.fallback = 42;
  assert.equal(get(31), 42);
  a.boundary = 'error';
  assert.throws(() => get(-1), /超出/);
  a.interpolation = 'smooth';
  assert.equal(get(10), 1.05);
  near(get(15), 1.109375);
  a.interpolation = 'bezier';
  near(get(15), 1.125);
  Object.assign(
    s.economy.ecPoints.find((p) => p.id === 'cargo10'),
    { outX: 14, outY: 2 }
  );
  assert(
    ctx(s)
      .curve()
      .series('cargo')
      .warnings.some((w) => w.includes('过冲'))
  );
  a.increasing = true;
  assert(
    ctx(s)
      .curve()
      .series('cargo')
      .warnings.some((w) => w.includes('递增'))
  );
  for (const shape of Object.keys(E.shapes)) {
    const p = E.preset(shape, 10, 30, 1, 2, 6);
    assert.equal(p[0].amount, 1);
    assert.equal(p.at(-1).amount, 2);
    assert(p.every((r, i) => !i || r.amount >= p[i - 1].amount));
  }
  const compare = E.compareCurves(scene(s), ['pressureCurve', 'contrast', 'alternate'], 20, [1.2, 1.5]);
  near(compare[1].diff, 0.2);
  near(compare[1].percent, (100 * 0.2) / 1.3);
  assert(compare[0].outside.length);
  near(compare[0].thresholds[0].x, 15);
  assert(compare[1].crossings.includes(0));
  assert.equal(compare[2].y, 1.25);
  const circular = s.economy.ecCurves.find((r) => r.id === 'alternate');
  circular.formula = 'sample([curve:alternate], [x])';
  assert.throws(() => sample(s, 'alternate', 3), /循环/);
}
console.log('PASS curve presets, boundaries, interpolation, handles, warnings, intersections and thresholds');
{
  const s = lab(),
    d = s.economy,
    p = d.ecPins[0];
  const run = (id) => E.simulate(E.scene(s, 'wreck', id)).last.net;
  assert.equal(run('hard'), 125);
  assert.equal(run('relaxed'), 185);
  assert.equal(run(), 155);
  E.tune(s, p, 84);
  assert.equal(run('hard'), 152);
  assert.equal(run(), 155);
  const copy = E.duplicatePlan(d, 'hard', '困难副本');
  p.linkId = 'cost';
  p.ratio = 1.25;
  E.tune(s, p, 80);
  assert.equal(run('hard'), 140);
  assert.equal(run(copy), 152);
  const cost = d.ecPins.find((a) => a.planId === 'hard' && a.definitionId === 'cost');
  cost.locked = true;
  assert.throws(() => E.tune(s, p, 84), /锁定/);
  assert.equal(run('hard'), 140);
  const before = d.ecDefinitions.find((a) => a.id === 'rate');
  before.value = 86;
  assert(E.planDiff(s, 'hard').some((a) => a.conflict));
  const selected = new Set(['hardRate']);
  assert.throws(() => E.applyPlan(s, 'hard', selected), /已变化/);
  assert.equal(before.value, 86);
  before.value = 85;
  E.applyPlan(s, 'hard', selected);
  assert.equal(before.value, 80);
  assert.equal(d.ecAdjustments.filter((a) => a.planId === 'hard').length, 1);
  E.adjust(s, 'hard', { pointId: 'cargo20', field: 'amount', value: 1.5 });
  E.adjust(s, 'hard', { cellId: 'mult20', field: 'value', value: 1.4 });
  E.adjust(s, 'hard', { definitionId: 'need', field: 'formula', formula: '[def:time]*[def:speed]*2' });
  const alt = E.scene(s, 'wreck', 'hard');
  assert.equal(E.context(alt).curve().value('cargo', 20), 1.5);
  assert.equal(E.context(alt).curve().value('pressureCurve', 20), 1.4);
  assert.equal(E.context(alt).resolve('耗氧需求').value, 70);
  assert.equal(ctx(s).resolve('耗氧需求').value, 35);
  set(s, 'standard', 'saleColumn', 85);
  set(s, 'hardRow', 'saleColumn', 70);
  assert.equal(run('hard'), 110);
  assert.equal(run(), 155);
  set(s, 'hardRow', 'saleColumn', null);
  assert.equal(run('hard'), 155);
  E.validate(s);
}
console.log(
  'PASS named plans, linked sliders, lock, base conflict, selective adoption, formula and point overlays'
);
