'use strict';
const { X, P, blank, assert } = require('./support/level-model.cjs');
const G = window.GW,
  p = blank(),
  marks = [];
p.writing = G.change(p, (t) => {
  for (const id of ['a', 'b']) {
    t.entry({ id, title: '提示 ' + id });
    const r = t.revise(id, '氧气告警' + id);
    const u = t.usage({ entryId: id, name: '低氧' + id });
    for (const [kind, k] of [
      ['entries', id],
      ['revisions', r.id],
      ['usages', u.id]
    ]) {
      marks.push({
        id: 'link-' + k,
        name: '入口 ' + id,
        group: '界面',
        target: { area: 'writing', kind, id: k, ...(kind === 'revisions' ? { owner: id } : {}) }
      });
    }
  }
});
p.workbench = { version: 1, bookmarks: marks };
P.normalize(p);
const scope = { scope: 'selection', ids: ['a'], sharedBookmarks: true };
const d = X.exportData(p, 'writing', scope);
assert.deepEqual(d.sharedBookmarks, marks.slice(0, 3));
assert.equal(X.exportData(p, 'writing').sharedBookmarks, undefined);
const other = blank();
other.writing = G.change(other, (t) => {
  t.entry({ id: 'b', title: '另一工程' });
  t.revise('b', '其他稿件', { id: marks[1].target.id });
});
const ctx = X.preview(other, d),
  w = ctx.result.writing,
  received = ctx.result.workbench.bookmarks;
assert.equal(received.length, 3);
assert.equal(G.comparisonCount(ctx.d), 6);
assert.equal([...G.compare(other, ctx.d)].length, G.comparisonCount(ctx.d));
assert.equal(received[1].target.id, w.revisions[1].id);
assert.notEqual(received[1].target.id, marks[1].target.id);
const loaded = P.normalize(X.commitData(other, ctx));
assert.equal(loaded.snapshots[0].data.workbench, undefined);
assert(!X.preview(loaded, d).changed);
const skipped = X.preview(other, d, { skip: ['texts/' + d.texts[0].id] });
assert.equal(skipped.result.workbench.bookmarks.length, 2);
assert.equal(other.workbench, undefined);
assert.throws(() => X.preview(other, { ...d, sharedBookmarks: [marks[4]] }), /书签/);
assert.throws(() => X.preview(other, { ...d, mode: 'delta' }), /书签/);
assert.throws(() => X.preview(other, { ...d, taskId: 'ai' }), /书签/);
assert.equal(
  G.deltaFile({ ...p, snapshots: [{ id: 'a', data: blank() }] }, { snapshot: 'a', ...scope }).sharedBookmarks,
  undefined
);
console.log('PASS opt-in writing bookmarks, identity mapping, no dangling, omitted private or delta targets');
