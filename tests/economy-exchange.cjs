'use strict';
const { X, blank, P, assert } = require('./support/level-model.cjs');
const E = window.EC,
  copy = structuredClone;
const file = E.ship(),
  delta = E.deltaSample();
const run = (s, id) => E.simulate(E.scene(s, id));
const def = (s, name) => s.economy.ecDefinitions.find((a) => a.name === name);
const ok = (s, d, opt) => {
  const base = copy(s);
  const c = X.preview(s, d, opt);
  assert.deepEqual(c.problems, []);
  assert.deepEqual(s, base, '预览或取消时修改了原工程');
  return c;
};
for (const [name, fn] of [
  ['full', 'ship'],
  ['minimal', 'minimal'],
  ['delta', 'deltaSample']
])
  assert.deepEqual(require('../docs/ai/examples/' + name + '.economy.json'), E[fn]());
const start = blank();
const first = ok(start, file),
  s = X.commitData(start, first);
assert.deepEqual(first.warnings, []);
assert.equal(run(s).last.net, 155);
assert.equal(s.snapshots[0].data.economy.ecModels.length, 0);
assert.deepEqual(P.normalize(s).economy, s.economy);
assert.equal(X.commitData(s, ok(s, file)), s);
assert.equal(ok(s, file).counts['新增'], 0);
const edited = X.commitData(s, ok(s, delta));
assert.equal(run(edited).last.net, 142);
assert.equal(run(edited.snapshots[0].data).last.net, 155);
assert.equal(ok(edited, delta).changed, false);
assert.equal(X.commitData(edited, ok(edited, delta)), edited);
const full = X.exportData(s, 'economy');
assert.equal(full.items.length, 4);
assert.equal(ok(s, full).changed, false);
const target = ok(blank(), full).result;
assert.equal(run(target).last.net, 155);
assert.equal(ok(target, full).changed, false);
const original = s.economy.ecModels[0].id;
const multi = copy(s),
  second = E.copyModel(multi.economy, original, X.uid);
assert.equal(run(P.normalize(multi), second).last.net, 155);
assert.equal(multi.items.length, 4);
assert.equal(multi.economy.ecResources.length, 3);
assert.equal(multi.economy.ecStocks.length, 8);
const price = multi.economy.ecBindings.find((b) => b.key === '基础价值');
multi.economy.ecOverrides.push({ id: 'local', modelId: second, bindingId: price.id, value: 400 });
assert.equal(run(multi, second).last.net, 240);
assert.equal(run(multi, original).last.net, 155);
const part = X.exportData(multi, 'economy', { scope: 'ecModels', ids: [second] });
assert.equal(part.ecModels.length, 1);
assert.equal(part.ecStocks.length, 4);
assert.equal(part.ecRules.length, 6);
assert.equal(part.ecResources.length, 3);
assert.equal(run(ok(blank(), part).result).last.net, 240);
const partial = X.exportData(s, 'economy', { scope: 'ecDefinitions', ids: [def(s, '耗氧需求').id] });
assert.deepEqual(
  partial.ecDefinitions.map((r) => r.name).sort(),
  ['耗氧需求', '潜水时间', '基础耗氧'].sort()
);
assert.equal(partial.items.length, 0);
assert.equal(ok(blank(), partial).result.economy.ecModels.length, 0);
assert.throws(() => X.preview(s, partial, { mode: 'replace' }), /不支持替换/);
console.log('PASS economy JSON examples, preview isolation, repeat, history, copy and scoped dependencies');

{
  const patched = copy(multi);
  const revision = { ...delta, ecModels: [{ id: 'wreck' }] };
  const conflicts = X.preview(patched, revision);
  assert.equal(conflicts.problems.length, 2);
  assert(conflicts.conflicts.every((f) => f.override && f.label.includes('沉船打捞 副本')));
  const choices = (value) => ({
    decisions: Object.fromEntries(conflicts.conflicts.map((f) => [f.t, value]))
  });
  const local = ok(patched, revision, choices('local')).result;
  const scoped = ok(patched, revision, choices('override')).result;
  const every = ok(patched, revision, choices('remote')).result;
  assert.equal(run(local).last.net, 155);
  assert.equal(run(scoped).last.net, 142);
  assert.equal(run(scoped, second).last.net, 240);
  assert.equal(run(every, second).last.net, 226);
  assert.equal(run(every).last.net, 142);
  assert.equal(def(scoped, '回收率').value, 85);
  assert.equal(ok(scoped, revision).changed, false);
  const edit = copy(s);
  def(edit, '补给费用').value = 105;
  const simultaneous = X.preview(edit, delta);
  assert.equal(simultaneous.conflicts.length, 1);
  const keep = ok(edit, delta, { decisions: { [simultaneous.conflicts[0].t]: 'local' } }).result;
  assert.equal(run(keep).last.net, 147);
  assert.equal(ok(keep, delta).changed, false);
  const itemChange = {
    ...revision,
    ecDefinitions: [],
    items: [{ id: 'relic', attrs: [{ key: '基础价值', value: '500', type: 'number' }] }]
  };
  const c = X.preview(multi, itemChange);
  assert(c.conflicts[0].override);
  const alt = ok(multi, itemChange, { decisions: { [c.conflicts[0].t]: 'override' } }).result;
  assert.equal(run(alt, original).last.net, 325);
  assert.equal(run(alt, second).last.net, 240);
  assert.equal(alt.items.find((i) => i.title === '打捞遗物').attrs[0].value, '300');
}
console.log(
  'PASS field conflicts, shared definitions and shared capsule attributes kept, overridden or updated'
);

{
  const next = copy(s);
  next.snapshots = [{ id: 'start', data: s }];
  const tank = next.economy.ecStocks.find((r) => r.name === '随身氧气瓶');
  delete tank.capacity;
  const sale = next.economy.ecRules.find((r) => r.name === '出售遗物');
  sale.outputs[0].amount = '[def:' + def(next, '补给费用').id + ']';
  next.economy.ecNodes.pop();
  for (const opt of [{ snapshot: 'start' }, { origin: file.source }]) {
    const d = X.delta(next, 'economy', opt);
    assert.deepEqual(d.ecStocks[0].unset, ['capacity']);
    assert.equal(d.delete.ecNodes.length, 1);
    assert(!d.delete.items);
    const imported = ok(s, d).result;
    assert.equal(run(imported).last.net, 0);
    assert.equal(imported.economy.ecStocks.find((a) => a.id === tank.id).capacity, undefined);
    assert.equal(ok(imported, d).changed, false);
  }
  const replaced = copy(part);
  replaced.ecRules = replaced.ecRules.filter((r) => r.name !== '购买补给');
  replaced.ecNodes = replaced.ecNodes.filter(
    (n) => !n.ruleId || replaced.ecRules.some((r) => r.id === n.ruleId)
  );
  const preview = ok(multi, replaced, { mode: 'replace' });
  assert.equal(preview.counts['删除'], 2);
  assert.equal(run(preview.result, second).last.net, 340);
  assert.equal(run(preview.result, original).last.net, 155);
  const without = ok(multi, { ...delta, ecDefinitions: [], delete: { ecModels: ['wreck'] } });
  assert.equal(without.result.economy.ecModels.length, 1);
  assert.equal(without.result.economy.ecStocks.length, 4);
  assert.equal(without.result.economy.ecNodes.length, 10);
  assert.equal(run(without.result, second).last.net, 240);
  assert.throws(
    () => X.preview(s, { ...delta, ecDefinitions: [], delete: { ecDefinitions: ['cost'] } }),
    /仍引用/
  );
  assert.throws(() => X.preview(s, { ...delta, delete: { items: ['gold'] } }), /共享胶囊/);
  assert.throws(
    () =>
      X.preview(s, { ...delta, workspace: 'graph', ecDefinitions: undefined, delete: { items: ['gold'] } }),
    /不支持|共享|仍用于/
  );
  const remove = {
    type: file.type,
    version: 1,
    workspace: 'graph',
    mode: 'delta',
    source: file.source,
    delete: { items: ['gold'] }
  };
  assert.throws(() => X.preview(s, remove), /仍用于/);
  const conflict = copy(s);
  conflict.economy.ecNodes.at(-1).x += 15;
  const removal = X.preview(conflict, X.delta(next, 'economy', { snapshot: 'start' }));
  assert(removal.conflicts.some((f) => f.label.includes('已修改')));
}
console.log(
  'PASS snapshot and source deltas, unset, deletion conflicts, scoped replacement and protected references'
);

{
  const bad = copy(file);
  bad.ecRules[0].inputs[0].amount = '[def:noSuchParameter]';
  assert.throws(() => X.preview(start, bad), /找不到数值定义/);
  bad.ecRules[0].inputs[0].amount = '[def:cost] / 0';
  const c = ok(start, bad);
  assert(c.warnings.length && c.economyRuns[0].run.issues.length);
  assert.equal(c.economyRuns[0].run.last.wallet, 500);
  assert.throws(() => X.parse({ ...delta, ecDefinitions: [{ id: 'rate', type: 'function' }] }), /type/);
  assert.throws(
    () => X.parse({ ...delta, ecDefinitions: [{ id: 'rate', value: 10, unset: ['value'] }] }),
    /unset/
  );
  assert.throws(() => X.parse({ ...delta, ecStocks: [{ id: 'tank', unknown: 'bad' }] }), /未知字段/);
  assert.throws(
    () => X.preview(s, { ...delta, ecRules: [{ id: 'fill', outputs: [{ stockId: 'wallet', amount: 10 }] }] }),
    /同一种资源/
  );
  const alt = copy(file);
  alt.ecDefinitions.push({ id: 'owner', name: '回收对象', type: 'capsule', value: 'gold' });
  alt.ecOverrides.push({ id: 'local', modelId: 'wreck', definitionId: 'owner', value: 'relic' });
  alt.ecUnits.push({ id: 'minute', name: '脑波周期', base: '秒', factor: 2 });
  alt.ecUnits.push({ id: 'tick', name: '节拍', base: '脑波周期', factor: 10 });
  alt.ecDefinitions.push({ id: 'wait', name: '等待', unit: '节拍', value: 2 });
  const result = ok(start, alt).result;
  assert.equal(def(result, '回收对象').value, result.items.find((i) => i.title === '金币').id);
  assert.equal(result.economy.ecOverrides.at(-1).value, result.items.find((i) => i.title === '打捞遗物').id);
  const slice = X.exportData(result, 'economy', { scope: 'ecDefinitions', ids: [def(result, '等待').id] });
  assert.equal(slice.ecUnits.length, 2);
  const r = ok(start, slice).result;
  assert.equal(E.context(E.scene(r)).number('[def:' + def(r, '等待').id + ']', '秒'), 40);
  const next = copy(result);
  def(next, '回收对象').value = next.items.find((i) => i.title === '氧气').id;
  next.economy.ecOverrides.at(-1).value = next.items.find((i) => i.title === '标准氧气瓶').id;
  const d = X.delta(next, 'economy', { origin: file.source });
  assert.equal(d.ecDefinitions[0].value, 'oxygen');
  assert.equal(d.ecOverrides[0].value, 'bottle');
  assert.equal(ok(result, d).result.economy.ecOverrides.at(-1).value, next.economy.ecOverrides.at(-1).value);
}
console.log(
  'PASS structural rejection, editable calculation errors, capsule references and chained custom units'
);

{
  const origin = blank(),
    d = origin.levelDesign,
    L = window.LD;
  const pier = L.addLevel(d, { name: '码头', grid: 2, meters: 1.5 });
  const deck = L.addLevel(d, { name: '甲板', grid: 1, meters: 0.5 });
  origin.items = [
    { id: 'bottle', title: '标准氧气瓶', attrs: [{ key: '最大容量', type: 'number', value: '120' }] }
  ];
  d.objects.push({
    id: 'spare',
    kind: 'instance',
    capsuleId: 'bottle',
    floorId: d.floors[0].id,
    layerId: d.layers[0].id,
    x: 15,
    y: 20,
    attrs: { 最大容量: '150' }
  });
  const level = { ...X.exportData(P.normalize(origin), 'level'), source: file.source };
  const numeric = copy(file);
  numeric.ecModels[0].scaleLevelId = pier.id;
  numeric.ecBindings[0].objectId = 'spare';
  numeric.ecDefinitions.push({ id: 'depth', name: '下潜距离', unit: '格', value: 3 });
  const missing = ok(blank(), numeric);
  assert(missing.warnings.some((a) => a.includes('比例')));
  assert(missing.warnings.some((a) => a.includes('关卡实例')));
  const collision = copy(origin);
  assert.throws(() => X.preview(collision, numeric), /来源未匹配/);
  const withLevel = ok(blank(), level).result;
  const target = ok(withLevel, numeric).result;
  const linked = target.levelDesign.objects.find((r) => r.kind === 'instance');
  const model = target.economy.ecModels[0];
  assert.notEqual(linked.id, 'spare');
  assert.equal(target.economy.ecBindings[0].objectId, linked.id);
  assert.equal(model.scaleLevelId, target.levelDesign.levels[0].id);
  const c = E.context(E.scene(target)),
    key = 'attr:' + target.economy.ecBindings[0].id;
  assert.equal(c.resolve(key).source, '关卡实例覆盖');
  assert.equal(c.resolve(key).value, 150);
  assert.equal(c.number('[def:' + def(target, '下潜距离').id + ']', '米'), 9);
  assert.equal(ok(target, numeric).changed, false);
  model.scaleLevelId = target.levelDesign.levels[1].id;
  const patch = X.delta(target, 'economy', { origin: file.source });
  assert.equal(patch.ecModels[0].scaleLevelId, deck.id);
  const inherited = copy(target);
  inherited.levelDesign.objects[0].attrs = {};
  assert.equal(E.context(E.scene(inherited)).resolve(key).value, 120);
}
console.log(
  'PASS instance inheritance, linked level scale, external IDs, missing links and source collisions'
);

{
  const library = require('../docs/ai/workspace.schema.json');
  const economy = require('../docs/ai/economy.schema.json');
  for (const k of E.collections) {
    const definition = economy.$defs[k];
    assert.deepEqual(definition, library.$defs[k], k);
    assert.deepEqual(
      Object.keys(definition.properties).sort(),
      ['id', ...E.schema[k].fields, 'unset'].sort(),
      k
    );
    if (E.schema[k].optional.length)
      assert.deepEqual(definition.properties.unset.items.enum, E.schema[k].optional);
    else assert.equal(definition.properties.unset, false, k);
    for (const f of E.schema[k].fields) {
      const declared = E.schema[k].spec?.[f];
      const choices = Array.isArray(declared)
        ? declared
        : !declared && E.enums[f]
          ? Object.keys(E.enums[f])
          : undefined;
      assert.deepEqual(definition.properties[f].enum, choices, k + '.' + f);
    }
  }
  const raw = copy(file);
  raw.ecDefinitions.push({ id: 'otherCost', name: '未绑定名称', unit: '金币', formula: '[补给费用]' });
  const proposal = ok(blank(), raw);
  assert(proposal.warnings.some((a) => a.includes('稳定引用')));
  assert.equal(proposal.economyRuns[0].run.last.net, 155);
}
console.log(
  'PASS shared and standalone schema fields, optional clearing, enums, unresolved human-readable reference'
);
