'use strict';
const { assert, X, P, blank } = require('./support/level-model.cjs');
const G = window.GW;
const p = blank();
p.writing = G.change(p, (t) => {
  t.entry({ id: 'air', title: '氧气告警', context: '附近没有补给站', reference: '私人备注不得披露' });
  t.entry({ id: 'test', title: '地表文案' });
  t.revise('air', '氧气不足，立即返回。', { id: 'v3' });
  t.revise('test', '不在范围');
  t.usage({ name: 'HUD', entryId: 'air' });
  t.usage({ id: 'empty', name: '安全屋首次进入' });
});
const task = G.prepare(p, 'local-owner', {
  name: '返修',
  type: 'rewrite',
  goal: '减少形容词',
  revisions: ['v3']
});
assert(!JSON.stringify(task.packet).includes('私人备注'));
assert(!JSON.stringify(task.packet).includes('地表文案'));
assert.equal(task.grant.rights.length, 1);
const reply = {
  ...task.packet.reply,
  source: 'assistant',
  entries: [{ id: 'air', title: '越界' }],
  texts: [
    { id: 'v5', entryId: 'air', text: '立刻撤离。', approved: true, source: 'human', baseId: 'v4' },
    { id: 'out', entryId: 'test', text: '越界修改' }
  ],
  task: { fields: ['title', 'text'], rights: [{ entryId: 'test' }] }
};
assert.throws(() => X.preview(p, reply), /本机/);
const v4 = {
  ...p,
  writing: G.change(p, (t) => {
    t.revise('air', '氧气不足，请撤离。', { id: 'v4' });
    t.review('v4', 'approve', { by: '梁', seen: G.seen(t.project, 'v4', t.idx) });
  })
};
const ctx = X.preview(v4, reply, { grant: task.grant, targetProject: 'local-owner' });
assert.equal(ctx.rows.filter((v) => v.blocked).length, 2);
assert.equal(ctx.counts.待审核, 1);
assert.equal(ctx.rows.find((v) => v.id === 'v5').base, '氧气不足，立即返回。');
const received = P.normalize(X.commitData(v4, ctx));
assert.equal(G.index(received.writing).formal('air').id, 'v4');
assert.equal(received.writing.revisions.at(-1).baseId, 'v3');
assert.equal(received.writing.revisions.at(-1).source, 'rewrite');
assert.equal(received.writing.entries[0].title, '氧气告警');
assert.equal(X.preview(received, reply, { grant: task.grant, targetProject: 'local-owner' }).changed, false);
assert.throws(() => X.preview(p, reply, { grant: task.grant, targetProject: 'other' }), /本机/);
console.log('PASS local AI scope, protected reference material, stale reply retains V4, no false authorship');

const inspect = G.prepare(p, 'here', { type: 'inspect', name: '只审查', revisions: ['v3'] });
const feedback = {
  ...inspect.packet.reply,
  texts: [{ id: 'illicit', entryId: 'air', text: '试图写入' }],
  feedback: [{ id: 'note', entryId: 'air', quote: '立即', message: '语气过强', basis: '设备语音风格' }]
};
const checked = X.preview(p, feedback, { grant: inspect.grant, targetProject: 'here' });
assert.equal(checked.counts.待审核, 0);
assert.equal(checked.rows.filter((r) => r.blocked).length, 1);
assert.equal(checked.result.writing.batches[0].feedback[0].message, '语气过强');
assert.equal(checked.result.writing.revisions.length, 2);
const late = X.preview(v4, feedback, { grant: inspect.grant, targetProject: 'here' });
assert.equal(late.result.writing.batches.at(-1).feedback[0].revisionId, 'v3');
assert.equal(G.index(late.result.writing).formal('air').id, 'v4');
assert(!X.preview(checked.result, feedback, { grant: inspect.grant, targetProject: 'here' }).changed);
const plan = G.prepare(p, 'here', { type: 'draft', name: '按位置补写', usages: ['empty'] });
const suggestion = {
  ...plan.packet.reply,
  texts: [{ id: 'new', entryId: plan.grant.rights[0].entryId, text: '已进入安全屋。' }]
};
const filled = X.preview(p, suggestion, { grant: plan.grant, targetProject: 'here' });
assert.equal(filled.counts.待审核, 1);
assert.equal(G.index(filled.result.writing).usages.get('empty').entryId, suggestion.texts[0].entryId);
assert.equal(G.gaps(filled.result).find((g) => g.usageId === 'empty').reason, '尚无正式稿');
assert(!X.preview(filled.result, suggestion, { grant: plan.grant, targetProject: 'here' }).changed);
assert.throws(() => G.prepare(p, 'here', { type: 'revision', name: '返修', revisions: ['v3'] }), /退回/);
console.log('PASS report-only tasks and empty positions, no implicit decisions');

const variants = {
  ...p,
  writing: G.change(p, (t) => {
    t.revise('air', '低氧！', { id: 'short', variant: 'compact' });
    G.locale(t, { id: 'en', name: '英语' });
    t.revise('air', 'Oxygen low.', { id: 'en', lang: 'en', baseId: 'v3' });
  })
};
const annotated = {
  type: 'kapsule-workspace',
  version: 1,
  workspace: 'writing',
  source: 'studio',
  feedback: [
    { id: 'n1', entryId: 'air', variant: 'compact', message: '面罩能显示叹号吗？' },
    { id: 'n2', entryId: 'air', lang: 'en', message: '对照英语术语' },
    { id: 'n3', entryId: 'air', lang: 'ja', message: '没有译文' }
  ],
  delete: { entries: ['test'] }
};
const checkedVariants = X.preview(variants, annotated);
assert.deepEqual(
  checkedVariants.result.writing.batches.at(-1).feedback.map((row) => row.revisionId),
  ['short', 'en']
);
assert.match(checkedVariants.rows.find((row) => row.id === 'n3').blocked, /对应稿件/);
assert.equal(checkedVariants.result.writing.entries.length, 2);
assert.deepEqual(checkedVariants.result.writing.decisions, variants.writing.decisions);
assert.throws(() => X.preview(variants, { ...annotated, feedback: { length: 10000 } }), /反馈格式/);
assert.equal(G.comparisonCount(checkedVariants.d), 4);
assert.equal([...G.compare(variants, checkedVariants.d)].length, G.comparisonCount(checkedVariants.d));
console.log(
  'PASS versioned feedback follows language and expression, missing drafts and deletion requests stay blocked'
);
