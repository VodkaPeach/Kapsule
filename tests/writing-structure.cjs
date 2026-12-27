'use strict';
const { assert, blank, P, X } = require('./support/level-model.cjs');
const G = window.GW,
  p = blank();
p.writing = G.change(p, (t) => {
  for (let i = 0; i < 86; i++) {
    const e = t.entry({ title: '告警 ' + i, id: 'e' + i });
    const r = t.revise(e.id, '立即撤退，前往气闸 ' + i + '！');
    t.review(r.id, 'approve', { by: '梁', seen: G.seen(t.project, r.id, t.idx) });
  }
});
const plan = G.replacements(p, [...p.writing.entries, p.writing.entries[0]], { from: '撤退', to: '撤离' });
assert.equal(plan.length, 86);
const copy = { ...p, writing: G.bulk(p, plan, '沈') };
assert.equal(copy.writing.revisions.length, 172);
const idx = G.index(copy.writing);
for (const e of p.writing.entries) {
  assert.match(idx.formal(e.id).text, /撤退/);
  assert.match(idx.newest(e.id).text, /撤离/);
  assert.equal(idx.status(idx.newest(e.id)), 'pending');
}
assert.throws(() => G.bulk(copy, plan, '沈'), /变化/);
assert.deepEqual(G.parseTable('"带有\n换行"\t"含""引号"\r\n标题\t正文\n'), [
  ['带有\n换行', '含"引号'],
  ['标题', '正文']
]);
console.log('PASS 86 shared replacements become pending, stale plan rejected and quoted tabular paste');

const a = blank();
let manuscript;
a.writing = G.change(a, (t) => {
  const r = t.entry({ id: 'diver', speaker: '潜水员' });
  const line = t.revise(r.id, '这里还有人吗？等等，我听到了什么。');
  t.review(line.id, 'approve', { by: '梁', seen: G.seen(t.project, line.id, t.idx) });
  manuscript = G.manuscript(t, {
    name: '无线电',
    mode: 'dialogue',
    parts: [{ entryId: 'diver', direction: '轻声' }]
  });
});
const split = { ...a, writing: G.change(a, (t) => G.split(t, manuscript.id, 0, 7, '梁')) };
const splitBook = P.normalize(split).writing;
assert.equal(splitBook.manuscripts[0].parts.length, 2);
assert.equal(splitBook.revisions.length, 3);
assert.equal(G.index(splitBook).formal('diver').text, '这里还有人吗？等等，我听到了什么。');
const combined = { ...split, writing: G.change(split, (t) => G.joinParts(t, manuscript.id, 0, '梁')) };
assert.equal(combined.writing.manuscripts[0].parts.length, 1);
assert.equal(combined.writing.revisions.at(-1).parents.length, 2);
assert.equal(combined.writing.revisions.at(-1).state, 'pending');
assert.equal(combined.writing.revisions.at(-1).text, '这里还有人吗？等等，我听到了什么。');
const doc = X.exportData(split, 'writing');
const incoming = X.preview(blank(), doc);
assert.equal(incoming.result.writing.manuscripts[0].parts[0].direction, '轻声');
assert.equal(incoming.result.writing.decisions.length, 0);
assert.equal(X.preview(incoming.result, doc).changed, false);
console.log('PASS split/merge retain approved versions, part order, directions and exchange');

const single = X.exportData(split, 'writing', {
  scope: 'selection',
  ids: [splitBook.manuscripts[0].parts[1].entryId]
});
assert.equal(single.materials[0].value.parts.length, 1);
const preview = X.preview(split, single);
assert.equal(
  preview.rows.filter((v) => v.kind === 'materials').length,
  0,
  'partial update must preserve unselected order'
);
const outside = { ...single, feedback: [{ id: 'f1', entryId: 'diver', message: '不属于此处' }] };
assert.throws(() => X.preview(split, outside), /范围/);
console.log('PASS partial chapter export, order and feedback scope');
