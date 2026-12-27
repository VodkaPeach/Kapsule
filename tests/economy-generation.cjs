'use strict';
const { X, blank, assert } = require('./support/level-model.cjs'),
  E = window.EC;
const empty = blank(),
  s = X.commitData(empty, X.preview(empty, E.searchSample()));
const input = {
  kind: 'table',
  name: '按航程定价',
  brief: '逐级 8%，每五级再涨一成，最低价打八折。',
  add: ['ecTables', 'ecColumns', 'ecRows', 'ecCells']
};
const task = E.createAITask(s, input);
function packet(task) {
  return {
    type: 'kapsule-economy-reply',
    version: 1,
    taskId: task.id,
    patch: {
      ...E.taskMaterial(task).response,
      ecTables: [{ id: 'sales', name: '港口回收', mode: 'config' }],
      ecColumns: [
        { id: 'price', name: '回收价', tableId: 'sales', unit: '金币', type: 'number', min: 0 },
        { id: 'minimum', name: '保底', tableId: 'sales', type: 'number', unit: '金币' }
      ]
    },
    generate: [
      { kind: 'rows', tableId: 'sales', prefix: 'visit', count: 10 },
      {
        kind: 'series',
        tableId: 'sales',
        columnId: 'price',
        start: 100,
        growth: 1.08,
        multiplier: 1.1,
        every: 5,
        digits: 2
      },
      { kind: 'fill', tableId: 'sales', columnId: 'minimum', formula: '[col:price] * 0.8' }
    ]
  };
}
const reply = packet(task);
const p = E.previewProposal(s, task, reply);
assert.equal(p.allowed, true, JSON.stringify(p.issues));
assert.equal(p.operations.length, 33);
assert.equal(p.patch.ecCells[5].value, 161.63);
const proof = E.trialProposal(s, p);
assert.equal(proof.status, 'measured', JSON.stringify(proof.after.errors));
const built = E.applyProposal(s, p, proof),
  d = built.economy;
const table = d.ecTables.at(-1),
  columns = d.ecColumns.slice(-2),
  rows = d.ecRows.slice(-10),
  cells = d.ecCells.slice(-20);
assert.equal(E.context(E.scene(built)).grid().read(rows[5].id, columns[1].id).value, 129.304);
assert.equal(s.economy.ecTables.length + 1, d.ecTables.length);
assert.equal(reply.patch.ecCells, undefined);
const edit = E.createAITask(built, {
  ...input,
  add: [],
  read: [{ k: 'ecTables', id: table.id }],
  write: [{ k: 'ecCells', id: cells[1].id, field: 'value' }]
});
const values = { kind: 'values', tableId: table.id, columnId: columns[0].id, offset: 1, values: [109, 120] };
const next = { ...packet(edit), patch: E.taskMaterial(edit).response, generate: [values] };
const limited = E.previewProposal(built, edit, next);
assert.equal(limited.allowed, false);
assert.equal(limited.blocked.length, 1);
assert.equal(limited.blocked[0].id, cells[2].id);
assert.equal(limited.blocked[0].field, 'value');
const accepted = E.previewProposal(built, edit, next, { selected: [limited.operations[0].key] });
assert(accepted.allowed, JSON.stringify(accepted.issues));
const after = E.applyProposal(built, accepted, E.trialProposal(built, accepted));
assert.equal(after.economy.ecCells.at(-19).value, 109);
assert.equal(after.economy.ecCells.at(-18).value, 116.64);
for (const bad of [
  { ...values, script: 'window.shallNeverRun=true' },
  { ...values, offset: 10 },
  { ...values, rowIds: [rows[0].id, rows[0].id], offset: 0 },
  { ...values, tableId: 'other' }
]) {
  assert.throws(() => E.previewProposal(built, edit, { ...next, generate: [bad] }), /generate\[0\]/);
}
assert(!window.shallNeverRun);
const broken = packet(task);
broken.generate[2].formula = '[col:price] / 0';
const trouble = E.previewProposal(s, task, broken);
assert(trouble.allowed);
const invalid = E.trialProposal(s, trouble);
assert.equal(invalid.status, 'unverified');
assert.equal(invalid.after.errors.length, 10);
assert.match(invalid.after.errors[0].message, /保底/);
assert.throws(() => E.applyProposal(s, trouble, invalid), /仍有未通过/);
assert(E.applyProposal(s, trouble, invalid, { acknowledge: true }));
const fix = E.proposalError(task, trouble, invalid);
assert.equal(fix.taskId, task.id);
assert.equal(fix.errors[0].columnId, 'minimum');
assert.equal(fix.errors[0].rowId, 'visit-1');
assert.equal(fix.errors[0].field, 'formula');
assert(!JSON.stringify(fix).includes('snapshots'));
assert.match(E.proposalError(edit, limited).errors[0].path, /ecCells/);
const bad = packet(task);
bad.generate[0].count = 5e7;
assert.throws(() => E.previewProposal(s, task, bad), /分批/);
const badType = packet(task);
badType.patch.ecColumns[0].type = 'invalid';
assert.throws(() => E.previewProposal(s, task, badType), /ecColumns.*price.*type/);
console.log('EC-06 · 本地生成整表、复合序列、跨列填充、分批权限、错误定位与可编辑草稿通过');
{
  const sample = structuredClone(require('../docs/ai/economy-reply.example.json'));
  sample.taskId = task.id;
  sample.patch.source = task.source;
  const proposal = E.previewProposal(s, task, sample);
  assert(proposal.allowed);
  assert.equal(E.trialProposal(s, proposal).status, 'measured');
  assert.equal(proposal.patch.ecCells[5].value, 161.63);
}
