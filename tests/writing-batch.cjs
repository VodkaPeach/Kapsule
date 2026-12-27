'use strict';
const { assert, X, P, blank } = require('./support/level-model.cjs');
const G = window.GW;
const sample = (n, start = 0) => {
  const data = {
    type: 'kapsule-workspace',
    version: 1,
    workspace: 'writing',
    source: 'offline-helper',
    batch: { name: '生存提示', agent: '协作助手', model: '本地样本' },
    entries: [],
    texts: [],
    usages: []
  };
  for (let i = start; i < start + n; i++) {
    data.entries.push({ id: 'oxygen-' + i, title: '提示 ' + i, category: '状态告警' });
    data.usages.push({
      id: 'hud-' + i,
      entryId: 'oxygen-' + i,
      name: '探索 ' + i,
      condition: '氧气储量不足'
    });
    data.texts.push({
      id: 'v' + i,
      entryId: 'oxygen-' + i,
      text: '氧气不足，请返回第 ' + i + ' 号气闸。',
      source: 'ai',
      approved: true
    });
  }
  return data;
};
if (require.main === module) {
  const p = X.preview(blank(), sample(300)).result;
  const m = G.index(p.writing);
  assert.equal(p.writing.revisions.length, 300);
  assert.equal(m.official.size, 0);
  assert.equal(p.writing.revisions.filter((r) => m.status(r) === 'pending').length, 300);
  const review = G.reviewSet();
  const keys = p.writing.revisions.map((r) => r.id);
  review.choose(keys, true);
  assert.equal(review.selected.size, 0);
  for (const k of keys.slice(0, 100)) review.mark(p, k, G.seen(p, k));
  review.choose(keys, true);
  assert.equal(review.selected.size, 100);
  const before = review.plan(p, 'approve');
  assert.equal(before.ready.length, 100);
  const next = {
    ...p,
    writing: G.change(p, (t) => {
      for (const i of [8, 77]) t.revise('oxygen-' + i, '改写 ' + i);
    })
  };
  const approved = review.apply(next, before, { by: '明', note: '核对完毕' });
  assert.equal(approved.done.length, 98);
  assert.equal(approved.skipped.length, 2);
  assert.deepEqual(
    approved.skipped.map((v) => v.id),
    ['v8', 'v77']
  );
  assert.equal(G.index(approved.writing).official.size, 98);
  assert.equal(G.index(approved.writing).status(m.revisions.get('v8')), 'pending');
  assert.equal(approved.writing.decisions.length, 98);
  assert.equal(approved.writing.batches[0].model, '本地样本');
  assert.equal(review.selected.size, 0);
  assert.equal(G.index(p.writing).official.size, 0);
  const result = P.normalize({ ...next, writing: approved.writing });
  assert.equal(G.batchSummary(result.writing, result.writing.batches[0].id).pending, 202);
  console.log('PASS 300 pending, no auto approval, 100 explicitly marked, 2 stale excluded, 98 approved');
}
module.exports = { sample };

if (require.main === module) {
  const base = blank(),
    t = G.transaction(base);
  t.entry({ id: 'door', title: '开门' });
  const a = t.revise('door', '打开门', { source: 'ai', group: 'door-1' }),
    b = t.revise('door', '拉开舱门', { source: 'ai', group: 'door-1', baseId: '' });
  const chosen = G.synthesize(t, [a.id, b.id], '打开舱门', '沈清');
  assert.deepEqual(chosen.parents, [a.id, b.id]);
  const merged = { ...base, writing: t.w };
  const approved = G.change(merged, (tx) =>
    tx.review(chosen.id, 'approve', { by: '沈清', seen: G.seen(merged, chosen.id) })
  );
  const idx = G.index(approved);
  assert.equal(idx.formal('door').text, '打开舱门');
  assert.equal(idx.status(a), 'closed');
  assert.equal(idx.status(b), 'closed');
  assert(idx.hasAI(chosen));
  P.normalize({ ...base, writing: approved });
  console.log('PASS multi-candidate synthesis, AI ancestry and comparison closure');
}
