'use strict';
const { assert, X, P, blank } = require('./support/level-model.cjs');
const G = window.GW,
  fmt = (n, o, upper) => G.formatValue(n, o, upper).text;
assert.equal(fmt(90, { format: 'duration' }), '1 分 30 秒');
assert.equal(fmt(90, { format: 'clock' }), '00:01:30');
assert.equal(fmt(0.15, { format: 'countdown', round: 'ceil' }), '00:01');
assert.equal(fmt(2.345, { digits: 2 }), '2.35');
assert.equal(fmt(-2.345, { digits: 2 }), '-2.35');
assert.equal(fmt(2.98, { digits: 1, round: 'floor', signed: true }), '+2.9');
assert.equal(fmt(10000, { group: true, unit: ' 金币' }), '10,000 金币');
assert.equal(fmt(12000, { format: 'compact', digits: 1 }), '1.2万');
assert.equal(fmt(1000, { format: 'range', factor: 0.001, unit: ' 千米' }, 2300), '1–2 千米');
assert.equal(fmt(100, { format: 'lower' }), '≥ 100');
assert.equal(fmt(20, { format: 'upper' }), '≤ 20');
console.log('PASS number, duration, scale, rounded display, signs and ranges');
let p = X.preview(blank(), require('../docs/ai/examples/full.ui.json')).result;
p = X.preview(p, require('../docs/ai/examples/full.economy.json')).result;
const save = (fn) => (p.writing = G.change(p, fn));
const E = window.EC,
  sc = E.scene(p),
  field = [...sc.entries.keys()][0];
const U = window.UID,
  ctx = U.context(p),
  sheet = ctx.sheet.id;
const capsule = p.items[0];
capsule.attrs.push({ key: '深度', value: '95' });
let r, test, fee, phone;
save((t) => {
  t.entry({ id: 'hud', title: '氧气条' });
  fee = G.variable(t, {
    entryId: 'hud',
    name: '费用',
    type: 'number',
    timing: 'economy',
    modelId: sc.model.id,
    field
  });
  G.variable(t, {
    entryId: 'hud',
    name: '深度',
    type: 'number',
    timing: 'attribute',
    object: capsule.id,
    field: '深度',
    unit: ' 米'
  });
  G.variable(t, {
    entryId: 'hud',
    name: '名字',
    type: 'input',
    timing: 'runtime',
    field: 'player.nickname',
    example: '{费用}甲',
    limit: 4
  });
  r = t.revise('hud', '{名字}，{深度} · {费用}');
  G.expression(t, { entryId: 'hud', key: 'short', name: '手机', device: '手机', limit: 4, required: true });
  phone = t.revise('hud', '手机窄屏装不下', { variant: 'short' });
  test = G.previewCase(t, {
    name: '氧气条',
    entryId: 'hud',
    settings: { sheet, node: 'gauge' },
    expected: '{费用}，95 米 · 100',
    checkText: true
  });
});
assert.equal(G.renderCopy(p, r).text, '{费用}，95 米 · 100');
assert.ok(G.issues(p, phone).some((a) => a.level === 'block'));
assert.ok(G.issues(p, r).every((a) => a.level !== 'block'));
const a = G.evaluateCase(p, test);
assert.equal(a.layout.source, 'design');
assert.equal(a.layout.width, 258);
assert.equal(a.layout.height, 46);
assert.equal(a.layout.font, 16);
assert.equal(a.text, test.expected);
assert.equal(a.passed, null);
const measured = G.evaluateCase(p, test, () => ({
  notes: [],
  lines: 1,
  width: 120,
  height: 22,
  environment: '本机字体'
}));
assert.equal(measured.passed, true);
save((t) => G.recordCase(t, test.id, measured));
assert.equal(G.caseState(p, test), '通过');
capsule.attrs.at(-1).value = '115';
assert.equal(G.caseState(p, test), '需重跑');
assert.equal(G.evaluateCase(p, test, () => ({ notes: [] })).passed, false);
assert.throws(() => save((t) => G.recordCase(t, test.id, measured)), /已变化/);
capsule.attrs.at(-1).value = '95';
const node = U.nodes(ctx).find((n) => n.id === 'gauge');
node.w = 130;
assert.equal(G.caseState(p, test), '需重跑');
node.hidden = true;
assert.ok(G.evaluateCase(p, test).notes.some((n) => /隐藏/.test(n)));
node.hidden = false;
const snapped = P.normalize({ ...p, snapshots: [{ id: 'a', name: '开始', data: p }] });
assert.equal(snapped.snapshots[0].data.writing.caseRuns.length, 1);
const d = G.exportFile(p, { scope: 'selection', ids: ['hud'] });
assert.ok(d.materials.some((x) => x.kind === 'previewCases'));
assert.ok(!d.materials.some((x) => x.kind === 'caseRuns'));
const clean = { ...p, writing: G.empty() };
const imported = X.preview(clean, d);
assert.equal(imported.result.writing.variables.length, 3);
assert.equal(G.caseState(imported.result, imported.result.writing.previewCases[0]), '未运行');
assert.equal(X.preview(imported.result, d).changed, false);
const base = structuredClone(p);
save((t) => G.variable(t, { ...fee, unit: ' 币' }));
const delta = G.deltaFile(
  { ...p, snapshots: [{ id: 'before', data: base }] },
  { snapshot: 'before', scope: 'selection', ids: ['hud'] }
);
assert.equal(delta.materials.length, 1);
const altered = X.preview(base, delta);
assert.ok(altered.rows.some((v) => v.conflict && !v.selected));
console.log('PASS real component projection, attributes and economy, case evidence and shared data exchange');

// Changes to literal constraints require review even if the string contains no placeholders.
let threshold, raw;
save((t) => {
  t.entry({ id: 'locked', title: '固定阈值' });
  t.usage({ id: 'u', entryId: 'locked', name: '提示' });
  capsule.attrs.push({ key: '阈值', value: '0.15' });
  raw = G.variable(t, {
    entryId: 'locked',
    name: '阈值',
    type: 'number',
    format: 'percent',
    timing: 'attribute',
    object: capsule.id,
    field: '阈值',
    literal: '15%'
  });
  threshold = t.revise('locked', '氧气低于 15% 时立即撤离');
  t.review(threshold.id, 'approve', {
    by: '沈',
    seen: G.seen(t.project, threshold.id, t.idx),
    positions: ['u']
  });
});
const u = G.index(p.writing).usages.get('u');
assert.equal(G.gap(p, u), '');
capsule.attrs.at(-1).value = '0.20';
assert.ok(G.issues(p, threshold).some((v) => v.level === 'warn' && v.message.includes('20%')));
assert.match(G.gap(p, u), /复核/);
save((t) => G.variable(t, { ...raw, literal: '', required: true }));
assert.match(G.gap(p, u), /必需变量/);
assert.ok(G.issues(p, threshold).some((v) => v.level === 'block'));
let negative;
save((t) => {
  const q = t.entry({ title: '数值风险' });
  G.variable(t, {
    entryId: q.id,
    name: '提升',
    type: 'number',
    timing: 'simulation',
    example: '-0.001',
    format: 'percent',
    once: true
  });
  G.variable(t, {
    entryId: q.id,
    name: '剩余',
    type: 'time',
    timing: 'simulation',
    example: '0.1',
    format: 'countdown'
  });
  negative = t.revise(q.id, '永久提升 {提升} · {剩余}');
});
const warnings = G.issues(p, negative)
  .filter((v) => v.level === 'warn')
  .map((v) => v.message)
  .join(' ');
for (const pattern of [/方向/, /非零/, /倒计时/, /一次性/]) assert.match(warnings, pattern);
console.log('PASS mandatory variables, literal thresholds and numeric risk checks');
