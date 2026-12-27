'use strict';
const { assert, X, P, blank } = require('./support/level-model.cjs');
const G = window.GW;
const fs = require('node:fs'),
  vm = require('node:vm');
global.K = vm.runInNewContext(
  ['mapping', 'rules', 'controller'].map((s) => fs.readFileSync('assets/' + s + '.js', 'utf8')).join('\n') +
    '\nK',
  { window }
);
let p = X.preview(blank(), require('../docs/ai/examples/full.mapping.json')).result;
const save = (fn) => {
  p.writing = G.change(p, fn);
};
const item = p.items[0].id;
function add(t, id, text, approve = true, position = false, variant = 'default') {
  if (!t.idx.entries.has(id)) t.entry({ id, title: id + ' 内部资料' });
  if (position) t.usage({ id: 'u' + id, entryId: id, name: 'HUD ' + id });
  const r = t.revise(id, text, { variant });
  if (approve) accept(t, r, position);
  return r;
}
function accept(t, r, position) {
  t.review(r.id, 'approve', {
    by: '程',
    seen: G.seen(t.project, r.id, t.idx),
    note: '核对过依赖和取整',
    positions: position ? ['u' + r.entryId] : []
  });
}
const render = (r, env = {}) => G.renderCopy(p, r, env),
  gap = (r) => G.gap(p, G.index(p.writing).usages.get('u' + r.entryId));
let action, key;
const mapping = {
  plan: p.controls.plans[0].id,
  scene: 's',
  action: item,
  platform: 'keyboard',
  templates: [
    { trigger: '单击', entryId: 'tap' },
    { trigger: '长按', entryId: 'hold' },
    { trigger: '点击', entryId: 'touch' }
  ],
  touch: 'button'
};
const [b, , touch] = p.controls.plans[0].bindings;
b.changes.s = { ...b.base, keys: ['F'] };
save((t) => {
  add(t, 'tap', '按 {按键}');
  add(t, 'hold', '长按 {按键} {时长} 秒');
  add(t, 'touch', '点击{按键}');
  add(t, 'button', '交互按钮');
  for (const id of ['action', 'key']) {
    t.entry({ id, title: id });
    G.variable(t, { entryId: id, name: '交互', type: id, ...mapping });
  }
  action = add(t, 'action', '{交互}打开舱门', true, true);
  key = add(t, 'key', '按 {交互} 打开舱门', true, true);
});
assert.equal(render(action).text, '按 F打开舱门');
assert.equal(render(key, { scene: '' }).text, '按 E 打开舱门');
assert.equal(render(action, { platform: 'gamepad', model: 'Xbox' }).text, '按 A打开舱门');
assert.equal(render(action, { platform: 'gamepad', model: 'PlayStation' }).text, '按 ×打开舱门');
assert.equal(render(action, { platform: 'touch' }).text, '按 交互按钮打开舱门');
const stamp = G.seen(p, key.id);
b.changes.s.keys = ['G'];
assert.equal(gap(action), '');
assert.equal(gap(key), '');
assert.notEqual(G.seen(p, key.id), stamp);
b.changes.s = { ...b.base, keys: ['F'], trigger: '长按', duration: 1 };
assert.equal(render(action).text, '长按 F 1 秒打开舱门');
assert.match(gap(action), /复核/);
assert.match(gap(key), /复核/);
save((t) =>
  t.confirm('uaction', action.id, { seen: G.seen(t.project, action.id, t.idx), by: '陈', note: '长按已核对' })
);
assert.equal(gap(action), '');
assert.match(gap(key), /复核/);
b.changes.s = null;
assert.match(gap(action), /有效映射/);
assert.doesNotMatch(render(action).text, /按 E/);
b.changes.s = { ...b.base, keys: ['Shift', 'E'], mode: '组合输入' };
assert.equal(render(key).text, '按 Shift + E 打开舱门');
b.changes.s.mode = '顺序输入';
assert.equal(render(key).text, '按 Shift → E 打开舱门');
p.controls.plans[0].bindings.push({ ...b, id: 'other', changes: { s: { ...b.base, keys: ['F'] } } });
const kv = p.writing.variables.find((v) => v.entryId === 'key');
save((t) => G.variable(t, { ...kv, strategy: 'all' }));
assert.equal(render(key).text, '按 Shift → E 或 F 打开舱门');
save((t) => G.variable(t, { ...kv, strategy: 'pick', binding: 'other' }));
assert.equal(render(key).text, '按 F 打开舱门');
console.log('PASS effective mapping changes, review scope, key-only, compound and alternate inputs');
let alert, pickup;
save((t) => {
  t.entry({ id: 'oxygen', title: '氧气告警' });
  const list = ['氧气已耗尽。', '氧气不足，请立即撤离。', '氧气储量偏低。', '氧气供应正常。'];
  list.forEach((v, i) => add(t, 'branch' + i, v));
  G.variable(t, {
    entryId: 'oxygen',
    name: '氧气量',
    type: 'stock',
    timing: 'runtime',
    field: 'portable.oxygen',
    example: '30'
  });
  G.variable(t, {
    entryId: 'oxygen',
    name: '容量',
    type: 'number',
    timing: 'runtime',
    field: 'portable.capacity',
    example: '120'
  });
  G.variable(t, {
    entryId: 'oxygen',
    name: '比例',
    type: 'ratio',
    from: '氧气量',
    over: '容量',
    format: 'percent'
  });
  const branches = [
    { min: 0, max: 0 },
    { min: 0, max: 0.15, openMin: true, openMax: true },
    { min: 0.15, max: 0.3 },
    { min: 0.3, openMin: true }
  ].map((a, i) => ({ ...a, entryId: 'branch' + i }));
  G.variable(t, { entryId: 'oxygen', name: '告警', type: 'switch', from: '比例', branches });
  alert = add(t, 'oxygen', '氧气剩余 {氧气量} / {容量}（{比例}）{告警}', true, true);
});
assert.equal(render(alert).text, '氧气剩余 30 / 120（25%）氧气储量偏低。');
for (const [raw, display, expected] of [
  [96, '80%', '正常'],
  [80, '67%', '正常'],
  [36, '30%', '偏低'],
  [18, '15%', '偏低'],
  [17.952, '15%', '立即撤离'],
  [0, '0%', '耗尽']
]) {
  const a = render(alert, { values: { 氧气量: raw }, external: { reserve: 80 } });
  assert.match(a.text, new RegExp('（' + display + '）.*' + expected));
  const ratio = a.trace.find((v) => v.name === '比例');
  assert.equal(ratio.raw, raw / 120);
  assert.ok(ratio.simulated);
  if (raw === 17.952) assert.match(a.signals.map((s) => s.message).join(' '), /14\.96%.*15%.*取整/);
}
assert.equal(gap(alert), '');
const data = G.outputWriting(p, { scope: '全工程' }, 'correction', { by: '陈' }).data;
const itemOut = data.rows.find((v) => v.entryId === 'oxygen');
assert.equal(itemOut.dependencies.length, 4);
assert.equal(itemOut.variables.find((v) => v.name === '氧气量').field, 'portable.oxygen');
assert.doesNotMatch(JSON.stringify(itemOut), /内部资料|example|simulated/);
console.log(
  'PASS 96, 80, 36, 18, 17.952 and 0 of 120 with separate rounding, dependencies and runtime sources'
);
save((t) => {
  t.entry({ id: 'loot', title: '遗物_稀有_测试03' });
  t.entry({ id: 'pickup', title: '拾取' });
  G.variable(t, { entryId: 'pickup', name: '物品名称', type: 'name', ref: 'loot' });
  G.variable(t, {
    entryId: 'pickup',
    name: '获得数量',
    type: 'number',
    timing: 'runtime',
    field: 'event.count',
    example: '5'
  });
  pickup = add(t, 'pickup', '获得 {物品名称} × {获得数量}', true, true);
});
assert.match(gap(pickup), /正式稿/);
assert.doesNotMatch(render(pickup).text, /稀有/);
save((t) => add(t, 'loot', '航海日志'));
assert.equal(render(pickup).text, '获得 航海日志 × 5');
assert.equal(gap(pickup), '');
save((t) => add(t, 'loot', '待审新名称', false));
assert.equal(render(pickup).text, '获得 航海日志 × 5');
assert.throws(() => save((t) => add(t, 'unknown', '还剩 {未知}')), /未声明/);
assert.throws(() => save((t) => add(t, 'malformed', '{{字面量}} }} {漏写')), /括号/);
assert.throws(
  () =>
    save((t) => {
      G.variable(t, { entryId: 'loot', name: '环', type: 'text', ref: 'pickup' });
      add(t, 'loot', '{环}');
    }),
  /循环/
);
const opt = {
  project: 'local',
  revision: 'r2',
  scope: 'all',
  usageIds: ['upickup'],
  requiredSources: ['script']
};
save((t) => G.checkProof(t, opt, { type: 'usage', by: '许', note: '举例核对新物品', usageId: 'upickup' }));
assert.ok(!G.assess(p, opt).blocks.some((b) => b.status === 'unverified'));
save((t) => add(t, 'loot', '旧航海图'));
assert.equal(gap(pickup), '');
assert.ok(G.assess(p, opt).blocks.some((b) => b.status === 'unverified'));
P.normalize(p);
console.log('PASS unapproved and cyclic dependencies cannot ship, internal names stay private');
