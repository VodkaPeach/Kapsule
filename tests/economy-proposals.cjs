'use strict';
const { X, blank, assert, P } = require('./support/level-model.cjs'),
  E = window.EC;
const empty = blank(),
  s = X.commitData(empty, X.preview(empty, E.searchSample())),
  d = s.economy;
const [study] = d.ecStudies,
  plan = d.ecPlans[0],
  rate = d.ecAdjustments[0],
  cost = d.ecDefinitions.find((a) => a.name === '补给费用'),
  chance = d.ecInputs.find((a) => a.name === '返程航道畅通率');
const brief = '只调困难方案回收率，单件净收益至少 150，选可行的最低整数百分比。';
const perm = { k: 'ecAdjustments', id: rate.id, field: 'value' };
const setup = {
  kind: 'tune',
  name: '困难方案回收率',
  brief,
  studyId: study.id,
  read: [{ k: 'ecInputs', id: chance.id }],
  write: [perm],
  protect: [{ k: 'ecDefinitions', id: cost.id }]
};
s.meta.title = '保密工程名';
s.items[0].notes = '私人笔记';
s.items[0].summary = '项目摘要';
s.items[0].attrs.push({ key: '私密属性', value: '仅供内部' });
d.ecStudies[0].notes = '不公开的策划记录';
d.ecPlans[0].description = '外部不可见';
const baseline = structuredClone(s);
const task = E.createAITask(s, setup);
const material = E.taskMaterial(task),
  packet = JSON.stringify(material);
assert(
  packet.includes(brief) && packet.includes(rate.id) && packet.includes(cost.id) && packet.includes(chance.id)
);
assert(
  packet.includes('一件遗物的回收收入') &&
    packet.includes('基础价值') &&
    packet.includes('一次净收益至少 150 金币')
);
for (const excluded of [
  '不公开的策划记录',
  '保密工程名',
  '私人笔记',
  '项目摘要',
  '外部不可见',
  '私密属性',
  '仅供内部',
  'snapshots',
  'history',
  'levelDesign',
  'progression',
  'behavior',
  'media',
  'data:image'
])
  assert(!packet.includes(excluded), excluded);
assert.deepEqual(material.permissions.write, [perm]);
assert(!material.design.ecBatches.some((a) => a.id === d.ecBatches[1].id));
assert.equal(task.source, s.exchange.source);
assert(E.taskSize(task) > packet.length);
const delta = (fields) => ({
  type: 'kapsule-workspace',
  version: 1,
  source: task.source,
  workspace: 'economy',
  mode: 'delta',
  ...fields
});
const patch = (value = 84) => delta({ ecAdjustments: [{ id: rate.id, value }] });
const copy = structuredClone(material);
copy.permissions.write.push({ k: 'ecDefinitions', id: cost.id, field: 'value' });
const attack = delta({
  ...patch(),
  ecDefinitions: [{ id: cost.id, value: 80 }],
  ecInputs: [{ id: chance.id, amount: 1 }]
});
const denied = E.previewProposal(s, task, attack);
assert.equal(denied.blocked.length, 2);
assert(!denied.candidate);
assert.equal(denied.allowed, false);
assert(denied.blocked.some((a) => a.id === cost.id && a.protected));
assert(denied.blocked.some((a) => a.id === chance.id && !a.protected));
assert.throws(
  () =>
    E.extendAITask(
      task,
      denied.blocked.find((a) => a.id === cost.id)
    ),
  /保护/
);
const selected = denied.operations.filter((a) => a.id === rate.id).map((a) => a.key);
const filtered = E.previewProposal(s, task, attack, { selected });
assert.equal(filtered.allowed, true);
assert.equal(filtered.blocked.length, 0);
assert.equal(filtered.candidate.economy.ecAdjustments[0].value, 84);
assert.deepEqual(filtered.candidate.economy.ecDefinitions, d.ecDefinitions);
assert.deepEqual(filtered.candidate.economy.ecInputs, d.ecInputs);
assert.deepEqual(filtered.candidate.items, s.items);
assert.deepEqual(s, baseline);
console.log(
  'PASS private context excluded, read and write separated, immutable protected cost and explicit rejection of changes outside the task'
);

const reply = {
  type: 'kapsule-economy-reply',
  version: 1,
  taskId: task.id,
  source: '外部顾问',
  analysis: '外部声称试算 500 次得到 190 金币',
  patch: patch()
};
const proposal = E.previewProposal(s, task, reply);
assert(proposal.allowed);
assert.throws(() => E.applyProposal(s, proposal, { status: 'passed', origin: 'local' }), /本地试算/);
const current = E.trialProposal(s, proposal);
assert.equal(current.origin, 'local');
assert.equal(current.status, 'passed');
assert.deepEqual([current.before.metrics.profit.mean, current.after.metrics.profit.mean], [125, 152]);
assert.equal(current.first.after.name, '返航出售一件遗物');
assert.equal(current.before.cases[0].status, 'failed');
assert.equal(current.after.cases[0].status, 'passed');
assert.equal(current.after.summary.valid, 1);
assert.equal(current.after.goals[0].value, 152);
assert.equal(current.after.metrics.balance.mean, 40);
assert.equal(current.source, '外部顾问');
assert.equal(current.analysis, reply.analysis);
assert.deepEqual(s, baseline);
const changed = structuredClone(s);
changed.economy.ecDefinitions.find((a) => a.id === cost.id).value = 110;
const outdated = E.previewProposal(changed, task, reply);
assert.equal(outdated.allowed, true);
assert.equal(outdated.stale, true);
assert(outdated.changes.some((a) => a.id === cost.id));
assert.equal(outdated.conflicts.length, 0);
assert.throws(() => E.applyProposal(changed, outdated, current), /重验|重新试算/);
const trial = E.trialProposal(changed, outdated);
assert.equal(trial.status, 'failed');
assert.equal(trial.after.cases[0].status, 'failed');
assert.equal(trial.after.metrics.profit.mean, 142);
assert.equal(trial.before.metrics.profit.mean, 115);
assert.equal(trial.after.goals[0].gap, 8);
assert.throws(() => E.applyProposal(changed, outdated, trial), /未通过/);
const second = E.previewProposal(changed, task, { ...reply, patch: patch(87), source: '自拟方案' });
assert.throws(() => E.applyProposal(changed, second, trial), /重验|重新试算/);
const checked = E.trialProposal(changed, second);
assert.equal(checked.status, 'passed');
assert.equal(checked.after.metrics.profit.mean, 151);
const result = E.applyProposal(changed, second, checked);
assert.equal(result.economy.ecAdjustments[0].value, 87);
assert.equal(result.economy.ecDefinitions.find((a) => a.id === cost.id).value, 110);
assert.equal(result.economy.ecDefinitions.find((a) => a.id === rate.definitionId).value, 85);
assert.equal(result.snapshots[0].data.economy.ecAdjustments[0].value, 75);
assert.equal(result.snapshots[0].data.economy.ecDefinitions.find((a) => a.id === cost.id).value, 110);
assert.equal(changed.economy.ecAdjustments[0].value, 75);
assert.equal(P.normalize(result).economy.ecAdjustments[0].value, 87);
console.log(
  'PASS Q94 outside claim ignored, 84% 152→142 after cost 100→110, reject old evidence, 87% yields 151 and one pre-apply snapshot'
);

{
  const costConflict = structuredClone(s);
  costConflict.economy.ecAdjustments[0].value = 80;
  const spoof = patch();
  spoof.baseline = X.exportData(costConflict, 'economy').baseline;
  const overlapping = E.previewProposal(costConflict, task, spoof);
  assert(!overlapping.allowed);
  assert.equal(overlapping.conflicts.length, 1);
  const ok = E.previewProposal(costConflict, task, spoof, {
    decisions: { [overlapping.conflicts[0].t]: 'remote' }
  });
  assert.equal(ok.candidate.economy.ecAdjustments[0].value, 84);
  const custom = E.previewProposal(s, task, patch(), { overrides: { [selected[0]]: 85 } });
  assert.equal(custom.candidate.economy.ecAdjustments[0].value, 85);
  const grant = E.extendAITask(
    task,
    denied.blocked.find((a) => a.id === chance.id)
  );
  const limited = E.previewProposal(s, grant, attack);
  assert.equal(limited.blocked.length, 1);
  assert.equal(grant.revision, 2);
  assert.equal(task.policy.write.length, 1);
  const notes = structuredClone(s);
  notes.items[0].notes = '新的私密备注';
  notes.economy.ecStudies[0].notes = '私有修改';
  assert.equal(E.previewProposal(notes, task, patch()).stale, false);
  assert.equal(E.applyProposal(notes, proposal, current).items[0].notes, '新的私密备注');
  assert.throws(() => E.trialProposal(changed, proposal), /预览|重验/);
  assert.throws(() => E.previewProposal(s, task, { ...reply, taskId: 'different' }), /任务标识/);
  assert.throws(() => E.previewProposal(s, task, { ...patch(), source: 'wrong' }), /source/);
  assert.throws(() => E.previewProposal(s, task, { ...patch(), permissions: { write: [] } }), /permissions/);
  assert.throws(() => E.previewProposal(s, task, delta({ delete: { items: [s.items[0].id] } })), /删除/);
  assert.throws(
    () =>
      E.previewProposal(
        s,
        task,
        delta({
          ecAdjustments: [
            { id: rate.id, value: 80 },
            { id: rate.id, value: 82 }
          ]
        })
      ),
    /重复/
  );
  console.log(
    'PASS local baseline wins, conflict selection, manual value, permission revision, privacy and stale preview'
  );
}
{
  const create = E.createAITask(s, {
    kind: 'formula',
    name: '生成数值',
    brief: '新增计算结果和对应输入',
    add: ['ecDefinitions']
  });
  const plus = delta({
    ecDefinitions: [
      { id: 'cost1', name: '参数 A', value: 25 },
      { id: 'twice', name: '参数 B', formula: '[def:cost1] * 2' }
    ]
  });
  const both = E.previewProposal(s, create, plus);
  assert(both.allowed, JSON.stringify([both.issues, both.blocked]));
  const half = E.previewProposal(s, create, plus, { selected: [both.operations[1].key] });
  assert(!half.allowed);
  assert.match(half.issues[0], /未选入/);
  const spot = E.trialProposal(s, both),
    after = E.applyProposal(s, both, spot);
  assert.equal(after.economy.ecDefinitions.length, d.ecDefinitions.length + 2);
  const key = after.economy.ecDefinitions.find((r) => r.name === '参数 B').id;
  assert.equal(E.context(E.scene(after)).resolve('def:' + key).value, 50);
  const forbidden = E.previewProposal(
    s,
    create,
    delta({ ecDefinitions: [{ id: 'a', name: '回填参数', formula: '[def:' + cost.id + '] * 2' }] })
  );
  assert(!forbidden.allowed);
  assert.match(forbidden.issues[0], /不可读/);
  const byName = E.previewProposal(
    s,
    create,
    delta({ ecDefinitions: [{ id: 'b', name: '回填参数', formula: '[补给费用] * 2' }] })
  );
  assert(!byName.allowed);
  assert.match(byName.issues[0], /标识|不可读/);
  const deleteTask = E.createAITask(after, {
    kind: 'repair',
    name: '移除结果',
    brief: '仅删除 B',
    read: [{ k: 'ecDefinitions', id: key }],
    remove: [{ k: 'ecDefinitions', id: key }]
  });
  const cut = E.previewProposal(after, deleteTask, delta({ delete: { ecDefinitions: [key] } }));
  assert(cut.allowed, JSON.stringify(cut.issues));
  const revised = E.applyProposal(after, cut, E.trialProposal(after, cut));
  assert.equal(revised.economy.ecDefinitions.length, d.ecDefinitions.length + 1);
  console.log(
    'PASS scoped add, remapped references, reject partial broken dependencies and hidden formula inputs, targeted removal'
  );
}
