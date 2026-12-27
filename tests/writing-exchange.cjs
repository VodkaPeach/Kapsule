'use strict';
const { assert, X, P, blank } = require('./support/level-model.cjs');
const G = window.GW;
const project = blank();
const sample = {
  type: 'kapsule-workspace',
  version: 1,
  workspace: 'writing',
  source: 'dive-agent',
  scope: 'all',
  mode: 'full',
  entries: [{ id: 'alert', title: '低氧告警', category: '状态告警', limit: 14 }],
  usages: [{ id: 'hud', name: '探索 HUD', entryId: 'alert', condition: '氧气低于 15%' }],
  texts: [
    { id: 'v1', entryId: 'alert', source: 'ai', text: '氧气不足，请立即撤离。', approved: true, by: '伪造' }
  ],
  decisions: [{ action: 'approve', revisionId: 'v1' }]
};
const importTo = (p, d, opt = {}) => {
  const preview = X.preview(p, d, opt);
  assert.deepEqual(preview.problems, []);
  return P.normalize(X.commitData(p, preview));
};
const one = importTo(project, sample);
assert.equal(one.writing.revisions.length, 1);
assert.equal(one.writing.decisions.length, 0);
assert.equal(one.writing.revisions[0].state, 'pending');
assert.equal(one.writing.usages[0].required, true);
assert(!G.index(one.writing).formal('alert'));
assert.equal(one.snapshots[0].data.writing.entries.length, 0);
assert.equal(X.preview(one, sample).changed, false);
assert.equal(X.preview(one, X.exportData(one, 'writing')).changed, false);
const accepted = G.change(one, (t) =>
  t.review('v1', 'approve', { by: '梁', seen: G.seen(one, 'v1'), positions: ['hud'] })
);
const p = { ...one, writing: accepted };
const copy = X.exportData(p, 'writing');
assert(!copy.decisions);
const other = importTo(blank(), copy);
assert(!G.index(other.writing).formal('alert'));
assert.equal(G.index(other.writing).status(other.writing.revisions[0]), 'pending');
const update = structuredClone(copy);
update.texts[0].text = '氧气不足，请尽快返回。';
const modified = importTo(p, update);
assert.equal(G.index(modified.writing).formal('alert').text, sample.texts[0].text);
assert.equal(modified.writing.revisions.length, 2);
assert.equal(modified.writing.revisions[1].baseId, 'v1');
assert.equal(X.preview(modified, update).changed, false);
const patch = X.delta(modified, 'writing', { snapshot: modified.snapshots[0].id });
assert.equal(patch.texts.length, 1);
assert.equal(patch.mode, 'delta');
assert.equal(importTo(p, patch).writing.revisions.length, 2);
assert.throws(() => X.preview(p, { ...sample, items: [{ id: 'steal', title: '越界' }] }), /范围|不支持/);
assert.throws(() => X.preview(p, { ...copy, scope: 'selection', ids: ['other'] }), /范围/);
assert.throws(() => X.preview(p, sample, { mode: 'replace' }), /合并/);
const newText = { ...copy, texts: [{ ...copy.texts[0], text: '送审' }] };
const partial = X.preview(p, newText, { skip: ['texts/v1'] });
assert(!partial.changed);
const conflict = X.preview(p, { ...copy, entries: [{ ...copy.entries[0], title: '不同的用途' }] });
assert(conflict.rows.some((r) => r.conflict));
assert.equal(conflict.result.writing.entries[0].title, '低氧告警');
assert.equal(importTo(p, conflict.d, { accept: ['entries/alert'] }).writing.entries[0].title, '不同的用途');
assert.throws(
  () =>
    P.normalize({
      ...p,
      writing: { ...p.writing, revisions: [{ ...p.writing.revisions[0], text: '替换正文' }] }
    }),
  /审核记录/
);
console.log(
  'PASS writing exchange, selection and conflict protection, delta, snapshot, forged decisions, repeat'
);
