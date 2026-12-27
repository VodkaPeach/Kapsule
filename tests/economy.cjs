'use strict';
const { assert, old, blank, P } = require('./support/level-model.cjs');
const E = window.EC;
function ship() {
  const file = E.ship(),
    s = blank();
  s.items = file.items;
  for (const k of E.collections) s.economy[k] = file[k];
  return P.normalize(s);
}
const simulate = (s, options) => E.simulate(E.scene(P.normalize(s)), options);
const get = (s, k, id) => s.economy[k].find((r) => r.id === id);
const parameter = (s, id, value) => (get(s, 'ecDefinitions', id).value = value);
const event = (r, id) => r.events.find((e) => e.id === id);
const change = (s, id, obj) => Object.assign(get(s, 'ecRules', id), obj);
for (const v of [2, 3, 4, 5, 6, 7]) {
  const raw = v === 7 ? blank() : old(v);
  delete raw.economy;
  raw.version = v;
  raw.items = [
    {
      id: 'legacy',
      title: '可乐',
      ...(v < 4 ? { placed: false, x: 0, y: 0 } : {}),
      attrs: [{ key: '价格', value: '尚未确认' }]
    }
  ];
  raw.snapshots = [{ id: 'draft', name: '草稿', data: structuredClone(raw) }];
  const before = structuredClone(raw),
    s = P.normalize(raw);
  assert.deepEqual(raw, before);
  for (const copy of [s, s.snapshots[0].data]) {
    assert.equal(copy.version, 12);
    assert.deepEqual(copy.economy, E.empty());
    assert.deepEqual(copy.items[0].attrs, raw.items[0].attrs);
  }
}
const complete = ship();
const missing = structuredClone(complete);
delete missing.behavior;
assert.deepEqual(P.normalize(missing), complete);
const invalid = { ...complete, behavior: { unknown: [] } };
assert.throws(() => P.normalize(invalid), /行为/);
assert.throws(() => P.normalize({ ...complete, snapshots: [{ id: 's', name: '快照', data: invalid }] }), /行为/);
assert.throws(() => P.normalize({ ...ship(), economy: null }), /不兼容/);
const s = ship(),
  before = structuredClone(s),
  r = simulate(s);
assert.deepEqual(before, s);
assert.deepEqual(
  r.events.map((e) => e.wallet),
  [500, 400, 400, 400, 400, 400, 655]
);
assert.deepEqual(
  r.events.map((e) => e.assets),
  [0, 0, 0, 0, 300, 300, 0]
);
assert.deepEqual(
  r.events.map((e) => e.estimated),
  [0, -100, -100, -100, 200, 200, 155]
);
assert.deepEqual(Object.fromEntries(r.balances), { base: 460, tank: 85, wallet: 655, bag: 0 });
assert.equal(r.last.income, 255);
assert.equal(r.last.expense, 100);
assert.equal(r.last.net, 155);
assert.equal(r.last.time, 35);
assert.deepEqual(r.issues, []);
assert.equal(r.frame(5).balances.get('bag'), 1);
assert.deepEqual(r.frame(6).balances, r.balances);
assert.deepEqual(simulate(s).events, r.events);
console.log('PASS detached v2–v7 migration, snapshot protection, Q104 balances, valuation, repeat, rewind');

{
  const x = ship();
  parameter(x, 'cost', 501);
  const aborted = simulate(x);
  assert.deepEqual(aborted.balances, aborted.initial);
  assert.match(aborted.issues[0].reason, /还差 1/);
  assert(aborted.events.slice(2).every((e) => e.status === 'skipped'));
  parameter(x, 'cost', 100);
  parameter(x, 'fillQty', 41);
  const rejected = simulate(x);
  assert.equal(rejected.balances.get('base'), 500);
  assert.equal(rejected.frame(2).balances.get('tank'), 80);
  assert.match(rejected.issues[0].reason, /超出容量 1/);
  parameter(x, 'fillQty', 40);
  parameter(x, 'time', 130);
  const zero = simulate(x);
  assert.equal(zero.balances.get('tank'), 0);
  assert.equal(zero.last.net, -100);
  assert.equal(event(zero, 'dive').adjustments[0].amount, 10);
  assert.equal(event(zero, 'find').status, 'skipped');
  parameter(x, 'time', 120);
  assert.equal(simulate(x).last.net, 155);
  const lost = simulate(x, { outcome: 'failure' });
  assert.equal(lost.last.net, -100);
  assert.equal(lost.balances.get('bag'), 0);
  assert.equal(event(lost, 'exit').changes[0].out, 1);
  assert.equal(event(lost, 'sell').status, 'skipped');
  const purchase = get(x, 'ecRules', 'buy');
  x.economy.ecRules.push({ ...structuredClone(purchase), id: 'again', order: 1.5 });
  x.economy.ecNodes.push({ modelId: 'wreck', id: 'display', x: 400, y: 700, ruleId: 'buy' });
  assert.equal(simulate(x).last.net, 155);
  assert.match(event(simulate(x), 'again').reason, /已.*处理/);
  const sell = get(x, 'ecRules', 'sell');
  sell.outputs[0].amount = 200;
  get(x, 'ecStocks', 'wallet').capacity = 500;
  const noRoom = simulate(x);
  assert.equal(noRoom.balances.get('bag'), 1);
  assert.equal(noRoom.last.wallet, 400);
  assert.equal(event(noRoom, 'sell').status, 'failed');
}
{
  const x = ship();
  get(x, 'ecStocks', 'tank').initial = 115;
  parameter(x, 'fillQty', 30);
  const test = (how) => {
    change(x, 'fill', { overflow: how });
    return simulate(x);
  };
  for (const mode of ['leave', 'partial']) {
    const a = test(mode);
    assert.equal(a.balances.get('base'), 495);
    assert.equal(a.frame(2).balances.get('tank'), 120);
    assert.equal(a.events[2].adjustments[0].amount, 25);
  }
  const loss = test('loss');
  assert.equal(loss.balances.get('base'), 470);
  assert.equal(loss.events[2].adjustments[0].amount, 25);
  const aux = { id: 'aux', name: '备用瓶', modelId: 'wreck', resourceId: 'air', initial: 0, capacity: 24 };
  x.economy.ecStocks.push(aux);
  change(x, 'fill', { overflowId: 'aux' });
  assert.equal(test('redirect').balances.get('base'), 500);
  aux.capacity = 25;
  assert.equal(test('redirect').balances.get('aux'), 25);
  const costs = [
    { stockId: 'base', amount: 500 },
    { stockId: 'tank', amount: 120 },
    { stockId: 'wallet', amount: 400 },
    { stockId: 'wallet', amount: 101 }
  ];
  change(x, 'buy', { inputs: costs });
  const a = simulate(x);
  assert.match(a.issues[0].reason, /随身氧气瓶.*5 点.*钱包.*1 金币/);
  assert.deepEqual(a.initial, a.balances);
  get(x, 'ecStocks', 'wallet').minimum = -1;
  change(x, 'buy', { inputs: costs.slice(2) });
  assert.equal(simulate(x).events[1].wallet, -1);
}
console.log(
  'PASS rejection, loss, transfer policies, multi-leg preflight, overdraft, exit and event idempotence'
);
{
  const x = ship();
  const d = x.economy;
  d.ecUnits.push({ id: 'b', name: '瓶', base: '点', factor: 60 });
  const def = (id, unit, formula) => d.ecDefinitions.push({ id, name: id, unit, formula });
  def('remaining', '分钟', '[stock:tank]/[def:speed]');
  def('bottles', '瓶', '[stock:tank]');
  def('cycle', '', '[def:cycle2]');
  def('cycle2', '', '[def:cycle]');
  def('mixed', '点', '[stock:wallet]+[stock:tank]');
  def('missing', '点', '[stock:absent]');
  def('bad', '点', '[stock:tank]/0');
  def('safe', '点', 'if(false,[def:bad],[stock:tank])');
  d.ecDefinitions.push({ id: 'mystery', name: '特殊输入', value: 3, unit: '待确认单位' });
  d.ecDefinitions.push({
    id: 'phase',
    name: '当前水深',
    type: 'integer',
    role: 'variable',
    unit: '米',
    value: 3
  });
  d.ecRules.push({
    modelId: 'wreck',
    id: 'set',
    name: '下潜',
    order: 2.1,
    kind: 'assign',
    variableId: 'phase',
    amount: 14
  });
  const sc = E.scene(x);
  const out = simulate(x);
  assert.equal(out.variables.get('phase'), 14);
  assert.equal(get(x, 'ecDefinitions', 'phase').value, 3);
  const vals = E.inspect(sc, out.frame(2).balances);
  assert.equal(vals.get('def:remaining').value, 2);
  assert.equal(vals.get('def:bottles').value, 2);
  assert.equal(vals.get('def:safe').value, 120);
  for (const [id, err] of [
    ['cycle', /循环引用/],
    ['mixed', /单位不兼容/],
    ['missing', /找不到/],
    ['bad', /除以零/],
    ['mystery', /未识别单位/]
  ])
    assert.match(vals.get('def:' + id).error, err);
  assert.equal(out.last.net, 155);
  assert.throws(() => sc.bind('[不存在]'), /找不到/);
  const raw = sc.bind('补给费用 * 回收率');
  assert.equal(raw, '[def:cost] * [def:rate]');
  get(x, 'ecDefinitions', 'cost').name = '费用';
  assert.equal(E.scene(x).readable(raw), '[费用] * [回收率]');
  get(x, 'ecDefinitions', 'qty').name = '费用';
  assert.throws(() => E.scene(x).bind('费用'), /多项/);
  for (const str of ['window.alert(1)', '[def:cost] = 2', '2 ** 3', 'sqrt(2)', '2 & 3'])
    assert.throws(() => E.compile(str));
  assert.equal(E.context(sc).number('min(10,2^3) + clamp(1, 3, 5)'), 11);
  const local = { id: 'local', bindingId: 'relicPrice', modelId: 'wreck', value: 11 };
  d.ecOverrides.push(local);
  parameter(x, 'qty', 3);
  assert.equal(simulate(x).last.income, 28);
  assert.equal(x.items.find((i) => i.id === 'relic').attrs[0].value, '300');
  d.ecOverrides.pop();
  assert.equal(simulate(x).last.income, 765);
}
console.log(
  'PASS stable references, source overrides, safe expressions, constraints, unit dimensions, range and variable scope'
);

{
  const x = ship(),
    d = x.economy;
  const def = (id, type, unit, value, other = {}) =>
    d.ecDefinitions.push({ id, name: id, type, unit, value, ...other });
  def('cells', 'number', '格', 5);
  def('toggle', 'boolean', '', false, { role: 'variable' });
  const start = E.scene(x);
  assert.throws(() => E.context(start).number('[def:cells]', '米'), /单位不兼容/);
  x.levelDesign.levels.push({ id: 'pier', grid: 2, meters: 1.5 });
  d.ecModels[0].scaleLevelId = 'pier';
  assert.equal(E.context(E.scene(x)).number('[def:cells]', '米'), 15);
  d.ecModels[0].scaleLevelId = 'removed';
  assert.throws(() => E.context(E.scene(x)).number('[def:cells]', '米'), /比例已失效/);
  delete d.ecModels[0].scaleLevelId;
  x.levelDesign.levels = [];
  d.ecRules.push(
    {
      modelId: 'wreck',
      id: 'toggle1',
      name: '发现甲板',
      kind: 'assign',
      order: 1.1,
      variableId: 'toggle',
      amount: 'true'
    },
    {
      modelId: 'wreck',
      id: 'toggle2',
      name: '条件变更',
      kind: 'assign',
      order: 1.2,
      variableId: 'toggle',
      amount: '![def:toggle]'
    }
  );
  const state = simulate(x, { temporary: [['def:toggle', false]] });
  assert.equal(state.frame(2).variables.get('toggle'), true);
  assert.equal(state.frame(3).variables.get('toggle'), false);
  d.ecRules.push({
    modelId: 'wreck',
    id: 'later',
    name: '待配置的转移',
    kind: 'transfer',
    order: 8,
    draft: true
  });
  const unfinished = simulate(x);
  assert.equal(unfinished.last.status, 'invalid');
  assert.match(unfinished.last.reason, /草稿/);
  assert.equal(unfinished.last.wallet, 655);
  delete d.ecRules.at(-1).draft;
  assert.throws(() => P.normalize(x), /转移需要两个不同库存/);
}
{
  const x = ship(),
    d = x.economy;
  d.ecDefinitions.push({
    id: 'quote',
    name: '市价',
    type: 'number',
    unit: '金币/件',
    value: 100,
    role: 'variable'
  });
  d.ecRules.push(
    ...[4.5, 5.5].map((order, i) => ({
      modelId: 'wreck',
      id: 'q' + i,
      name: '调整市价',
      kind: 'assign',
      order,
      variableId: 'quote',
      amount: 150 + 50 * i
    }))
  );
  const bag = get(x, 'ecStocks', 'bag');
  bag.price = '[def:quote]';
  for (const [priceAt, expected] of [
    ['live', 200],
    ['receive', 100],
    ['exit', 150]
  ]) {
    bag.priceAt = priceAt;
    const r = simulate(x);
    assert.equal(event(r, 'find').assets, 100);
    assert.equal(event(r, 'q1').assets, expected);
    assert.equal(r.last.assets, 0);
    assert.equal(r.last.wallet, 655);
  }
}
console.log('PASS explicit grid conversion, local boolean assignment, unfinished draft and valuation timing');
{
  const c = E.context(E.scene(ship()));
  assert.equal(c.number('-2^2'), -4);
  assert.equal(c.number('2 ^ 3 ^ 2'), 512);
  assert.equal(c.number('1 + 0.5%'), 1.005);
  assert.equal(c.number('floor(0.58 * 100)'), 58);
  assert.equal(c.number('if(0.1+0.2 == 0.3,1,0)'), 1);
  assert.equal(c.number('if(false && 1/0>0,0,1)'), 1);
  for (const invalid of [
    'log(-1)',
    'log(8,0)',
    'log(4,1)',
    'if(log(-1) == 0,1,2)',
    'pow(1e308,2)',
    'if(1e308*10 > 0,1,0)'
  ])
    assert.throws(() => c.number(invalid), /有限数值|超出范围/);
  assert.equal(c.readTyped({ type: 'integer', rounding: 'round' }, '2.7'), 3);
  assert.equal(c.readTyped({ type: 'number', rounding: 'floor', precision: 2 }, '2.8899'), 2.88);
}
console.log(
  'PASS decimal boundaries, finite intermediate values, numeric text rounding and short circuiting'
);

{
  // Independent integer arithmetic for quantities, elapsed oxygen, costs and payouts.
  const x = ship();
  for (let i = 0; i < 160; i++) {
    const price = ((i * 13) % 377) + 2,
      qty = (i * 7) % 10,
      rate = (i * 11) % 101;
    const cost = (i * 17) % 510,
      fill = (i * 19) % 41,
      time = (i * 23) % 150;
    const exit = i % 5 === 0 ? 'failure' : 'success';
    for (const [id, v] of Object.entries({ cost, rate, time, fillQty: fill, qty })) parameter(x, id, v);
    x.items.find((a) => a.id === 'relic').attrs[0].value = String(price);
    const r = simulate(x, { outcome: exit }),
      purchased = cost <= 500;
    const success = purchased && exit === 'success' && time <= 80 + fill;
    const payout = success ? Number(BigInt(price * qty * rate) / 100n) : 0;
    const net = payout - (purchased ? cost : 0);
    assert.equal(r.last.net, net, 'trial ' + i);
    assert.equal(r.last.wallet, 500 + net);
    assert.equal(r.last.expense, purchased ? cost : 0);
    assert.equal(r.last.income, payout);
    assert.equal(r.balances.get('bag'), 0);
    assert.equal(r.balances.get('tank'), purchased ? Math.max(0, 80 + fill - time) : 80);
    assert.equal(r.balances.get('base'), 500 - (purchased ? fill : 0));
    for (const e of r.events) for (const t of e.changes) assert.equal(t.after, t.before - t.out + t.income);
  }
}
console.log(
  'PASS 160 deterministic settlements checked independently with integer payouts and inventory conservation'
);

{
  const x = ship(),
    d = x.economy;
  d.ecDefinitions.push({ id: 'limit', name: '装备容量', role: 'variable', value: 120, unit: '点' });
  d.ecDefinitions.push({ id: 'maxAir', name: '可用容量', formula: '[def:limit] * 1', unit: '点' });
  const bottle = get(x, 'ecStocks', 'tank');
  bottle.capacity = '[def:maxAir]';
  d.ecRules.push({
    id: 'swap',
    name: '换小瓶',
    modelId: 'wreck',
    kind: 'assign',
    order: 2.1,
    variableId: 'limit',
    amount: 90,
    duration: 10
  });
  const r = simulate(x),
    swap = event(r, 'swap');
  assert.equal(swap.status, 'failed');
  assert.match(swap.reason, /随身氧气瓶.*30 点/);
  assert.equal(r.variables.has('limit'), false);
  assert.equal(r.last.time, 35);
  assert.equal(r.last.net, 155);
  change(x, 'swap', { order: 3.1 });
  const legal = simulate(x);
  assert.equal(event(legal, 'swap').status, 'done');
  assert.equal(legal.variables.get('limit'), 90);
  assert.equal(legal.last.time, 45);
  bottle.capacity = '[stock:base]';
  change(x, 'fill', {
    inputs: [{ stockId: 'base', amount: 200 }],
    outputs: [{ stockId: 'tank', amount: 200 }]
  });
  assert.equal(event(simulate(x), 'fill').status, 'done');
  change(x, 'fill', {
    inputs: [{ stockId: 'base', amount: 220 }],
    outputs: [{ stockId: 'tank', amount: 220 }]
  });
  const over = simulate(x);
  assert.equal(event(over, 'fill').status, 'failed');
  assert.equal(over.frame(2).balances.get('tank'), 80);
  assert.equal(over.balances.get('base'), 500);
  const base = get(x, 'ecStocks', 'base');
  base.capacity = 100;
  bottle.initial = '[stock:base]';
  delete bottle.capacity;
  const missing = simulate(x);
  assert.equal(missing.initial.get('base'), undefined);
  assert.equal(missing.initial.get('tank'), undefined);
  assert.equal(missing.last.wallet, 400);
}
console.log(
  'PASS dynamic capacity preflight, variable and time rollback, simultaneous stock changes, invalid initial dependencies'
);
