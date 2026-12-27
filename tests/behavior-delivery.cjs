'use strict';
const { assert, blank, X, P } = require('./support/level-model.cjs');
const B = window.SB;

const s = X.preview(blank(), B.testSample()).result,
  d = s.behavior,
  p = d.behaviorPlans[0],
  shy = d.behaviorPlans.find((a) => a.baseId);
const privateText = '私有文本_不准导出',
  privateScene = '此场景需明确选择',
  privateCase = '隐藏的用例';
d.behaviorPlans[0].notes = privateText;
d.states[0].notes = privateText;
const cap = s.items.find((a) => a.title === '巡游鱼');
cap.notes = privateText;
cap.attrs.push({ key: '私有说明', type: 'text', value: privateText });
cap.engineRefs = [{ engine: 'Custom', key: 'enemy/fish-01' }];
s.meta.title = privateText;
const sim = B.runCase(s, d.behaviorCases[0].id).sim;
B.preserve(s, sim, '只读回看', privateText);
const exp = new B.Experiment(s, d.behaviorExperiments[0]);
while (exp.status === 'running') exp.step();
exp.save(s, '验证归档', privateText);
B.saveVersion(s, p.id, '原始方案', privateText);
B.plan(d, privateText);
d.behaviorScenes[1].name = privateScene;
d.behaviorCases[2].name = privateCase;
const original = structuredClone(s);
const data = B.deliverySlice(s, { ids: [p.id], format: 'json', history: true });
assert.equal(data.type, 'kapsule-behavior');
assert(!JSON.stringify(data).includes(privateText));
assert.equal(data.behavior.behaviorVersions.length, 0);
assert(
  data.items.some(
    (a) => a.id === cap.id && a.engineRefs[0].key === 'enemy/fish-01' && a.attrs.some((v) => v.key === '游速')
  )
);
assert(data.items.find((a) => a.id === cap.id).appearance.ranges.length > 0);
assert(data.behavior.behaviorPlans.find((r) => r.id === shy.id).baseId);
assert.equal(data.records.length, 1);
assert.equal(data.reports.length, 1);
assert.equal(data.records[0].data, undefined);
assert.equal(data.reports[0].data, undefined);
assert(data.records[0].events.some((e) => e.kind === 'transition'));
assert(
  data.behavior.behaviorChannels.length &&
    data.behavior.behaviorTargets.length &&
    data.behavior.behaviorEventFields.length
);
assert(data.tasks.length && data.checks.length);
assert(data.behavior.machines[0].id === p.mainId);
const full = B.deliverySlice(s, { scope: 'all', format: 'json', notes: true, independent: true });
assert(full.behavior.behaviorPlans.every((r) => !r.baseId));
assert(full.behavior.states.every((r) => !r.baseId && !r.ownFields));
assert(full.lineage.some((r) => r.parentId === p.id));
assert.equal(full.behavior.behaviorPlans[0].notes, privateText);
const sparse = B.deliverySlice(s, {
  ids: [p.id],
  mode: 'interactive',
  sceneIds: [d.behaviorScenes[0].id],
  verification: false,
  checks: false,
  levels: false,
  capsules: false,
  parameters: false
});
for (const secret of [privateText, privateScene, privateCase, 'enemy/fish-01', '只读回看', '验证归档'])
  assert(!JSON.stringify(sparse).includes(secret), secret);
assert.equal(sparse.simulation.scenes.length, 0);
assert.equal(sparse.checks.length, 0);
assert(sparse.behavior.behaviorInputs.every((i) => i.kind === 'event'));
assert(sparse.notices.length >= 3);
assert.equal(sparse.items.length, 0);
const heard = d.behaviorInputs.find((i) => i.name === '听见异响');
const input = d.behaviorInputs.find((i) => i.name === '听觉范围（米）');
const ctx = B.deliverySlice(s, {
  ids: [p.id],
  mode: 'interactive',
  sceneIds: [d.behaviorScenes[0].id],
  caseIds: [d.behaviorCases[0].id],
  resultIds: [],
  events: [heard.id],
  parametersAllowed: [input.id, ...d.behaviorInputs.filter((i) => !B.adjustable(i)).map((i) => i.id)]
});
assert.deepEqual(ctx.simulation.events, [heard.id]);
assert.deepEqual(ctx.simulation.parameters, [input.id]);
assert.equal(ctx.simulation.cases.length, 1);
assert(!JSON.stringify(ctx).includes(privateScene));
assert(!JSON.stringify(ctx).includes(privateCase));
const reader = { items: ctx.items, groups: ctx.groups, levelDesign: { objects: [] }, behavior: ctx.behavior };
const actual = B.runCase(reader, d.behaviorCases[0].id);
assert.equal(actual.status, 'pass');
assert.deepEqual(actual.sim.log, sim.log);
const only = B.deliverySlice(s, { scope: 'machines', ids: [p.mainId], mode: 'interactive', history: true });
assert.equal(only.simulation.scenes.length, 0);
assert.equal(only.records.length, 0);
assert(only.behavior.machines.every((m) => m.planId === p.id));
const one = B.deliverySlice(s, { scope: 'selection', ids: [d.states[0].id] });
assert.equal(one.behavior.states.length, 1);
assert.deepEqual(s, original);
const sections = B.deliverySections(data);
const md = B.behaviorMarkdown(data, sections);
for (const name of [
  '目录',
  '概述',
  '转换表',
  '行为树',
  '条件与输出',
  '时序消息',
  '通道与中断',
  '验证报告',
  '待实现清单',
  '听觉范围',
  '同伴报告',
  '游泳',
  privateCase,
  'enemy/fish-01'
])
  assert(md.includes(name), name);
const workbook = B.behaviorSheet(data, sections);
assert(workbook.every((r) => r.length === 6));
assert(B.behaviorCsv(workbook).startsWith('\uFEFF'));
const injection = B.behaviorCsv([['=1+1', '\t@sum()', ' =cmd', '"原文"', '纯文本', '-1']]);
for (const marker of ["'=1+1", "'\t@sum()", "' =cmd", '""原文""', "'-1"]) assert(injection.includes(marker));
const long = '🪸'.repeat(35000);
const chunks = B.behaviorSheet(data, [{ title: '说明', rows: [{ name: '测试', id: 'a', detail: long }] }]).slice(
  1
);
assert.equal(chunks.map((a) => a[4]).join(''), long);
assert(chunks.every((a) => a[4].length < 32768));
console.log(
  'PASS data and documentation, selective scenes and cases, lineage, privacy, immutable originals, same execution, safe CSV and Unicode worksheet continuation'
);
const level = X.preview(X.preview(blank(), B.jointLevel()).result, B.jointSample()).result;
const linked = B.deliverySlice(level, { scope: 'all', format: 'json' });
assert.equal(linked.dependencies.levels[0].name, '巡游鱼 02');
assert.equal(linked.dependencies.levels[0].links.length, 7);
assert(!JSON.stringify(linked).includes('涡轮外壳'));
assert.equal(linked.behavior.behaviorLinks.length, 7);
const detached = B.deliverySlice(level, { scope: 'all', format: 'json', levels: false });
assert.equal(detached.behavior.behaviorLinks.length, 0);
assert.equal(detached.behavior.behaviorOverrides.length, 0);
console.log('PASS joint identifiers, optional instance overrides and links without disclosing the level');
