'use strict';
const { assert, P, blank } = require('./support/level-model.cjs');
const G = window.GW;
const base = blank();
const legacy = { ...base, version: 9 };
delete legacy.writing;
const original = JSON.stringify(legacy);
const upgraded = P.normalize({ ...legacy, snapshots: [{ id: 'before', name: '原工程', data: legacy }] });
assert.equal(upgraded.version, 10);
assert.equal(upgraded.snapshots[0].data.version, 10);
assert.deepEqual(upgraded.writing, G.empty());
assert.deepEqual(upgraded.snapshots[0].data.writing, G.empty());
assert.equal(JSON.stringify(legacy), original);
assert(P.needsUpgrade({ ...base, snapshots: [{ data: legacy }] }));
assert.throws(() => P.normalize({ ...base, version: 11 }), /版本/);
assert.throws(() => P.normalize({ ...base, writing: { entries: [] } }), /文案/);
window.GW = undefined;
try {
  assert.throws(() => P.normalize(base), /文案策划/);
  assert.throws(
    () => P.normalize({ ...legacy, snapshots: [{ id: 's', name: 's', data: base }] }),
    /文案策划/
  );
} finally {
  window.GW = G;
}
console.log('PASS versioned writing in design and snapshots; legacy file unchanged');

let p = blank();
let row, position, first;
function save(doWork) {
  const old = p.writing;
  p = { ...p, writing: G.change(p, doWork) };
  assert.notEqual(p.writing, old);
  assert.deepEqual(P.normalize(p).writing, p.writing);
}
const current = () => G.index(p.writing);
const key = 'oxygen-low';
const official = () => current().formal(key);
const review = (revision, action = 'approve', opts = {}) =>
  save((t) => t.review(revision.id, action, { by: '沈清', seen: G.seen(p, revision.id), ...opts }));
save((t) => {
  row = t.entry({ id: key, title: '低氧告警', category: '状态警告', folder: '系统提示/生存/氧气' });
  position = t.usage({ name: '探索 HUD', condition: '氧气低于 15%', entryId: row.id });
  first = t.revise(key, '氧气不足，请尽快返回。');
});
assert.equal(current().status(first), 'draft');
assert.equal(official(), undefined);
assert.equal(G.gaps(p)[0].reason, '尚无正式稿');
review(first);
assert.equal(official().text, first.text);
assert.equal(G.gaps(p)[0].reason, '使用位置待确认');
save((t) => t.confirm(position.id, first.id, { by: '沈清', seen: G.seen(p, first.id) }));
assert.deepEqual(G.gaps(p), []);
const beforeEdit = p;
let second;
save((t) => {
  second = t.revise(key, '氧气不足，请立即撤离。', { source: 'ai', author: '离线助手', baseId: first.id });
});
assert.equal(current().status(second), 'pending');
assert.equal(current().formal(key), first);
assert.deepEqual(G.gaps(p), []);
assert.equal(beforeEdit.writing.revisions.length, 1);
assert.throws(() => review(second, 'approve', { seen: G.seen(p, first.id) }), /核对/);
assert.throws(() => review(second, 'approve', { by: '' }), /署名/);
assert.throws(() => review(second, 'return'), /意见/);
review(second, 'return', { note: '告知玩家如何撤离' });
assert.equal(current().status(second), 'returned');
assert.equal(official(), first);
let third;
save((t) => {
  third = t.revise(key, '氧气不足，请按原路撤离。', { baseId: second.id });
});
assert.equal(current().status(third), 'pending');
assert(current().hasAI(third));
review(third, 'approve', { positions: [position.id] });
assert.deepEqual(G.gaps(p), []);
review(third, 'withdraw', { note: '撤离路线有变' });
assert.equal(official(), undefined);
assert.equal(G.gaps(p).length, 1);
review(first, 'restore');
assert.equal(official(), first);
assert.equal(G.gaps(p).length, 1);
assert.equal(p.writing.decisions.filter((d) => d.action === 'approve').length, 2);
assert.throws(() => review(third, 'restore'), /批准/);
console.log('PASS version-bound human reviews, pending edits, confirmations, withdrawal and restoration');

let pack, store, gallery, shared, fork;
save((t) => {
  shared = t.entry({ title: '便携式氧气瓶', refs: [] });
  const v = t.revise(shared.id, '便携式氧气瓶');
  [pack, store, gallery] = ['手机背包', '商店', '图鉴'].map((name) => t.usage({ name, entryId: shared.id }));
});
review(current().newest(shared.id), 'approve', { positions: [pack.id, store.id, gallery.id] });
const savedBook = p.writing;
save((t) => {
  fork = t.fork(shared.id, [pack.id], '氧气瓶');
});
assert.equal(current().formal(fork.id), undefined);
assert.equal(current().status(current().newest(fork.id)), 'pending');
assert.equal(savedBook.usages.find((v) => v.id === pack.id).entryId, shared.id);
assert.equal(current().positions(shared.id).length, 2);
assert.equal(current().positions(fork.id).length, 1);
assert(current().confirmed(store, current().formal(shared.id)));
assert.equal(G.gaps(p).find((v) => v.usageId === pack.id).reason, '尚无正式稿');
assert.throws(() => G.change(p, (t) => t.archive(shared.id)), /使用位置/);
save((t) => t.archive(shared.id, fork.id));
assert.equal(current().positions(fork.id).length, 3);
assert.equal(current().positions(shared.id).length, 0);
assert.equal(current().entries.get(shared.id).archived, true);
assert.throws(() => G.change(p, (t) => t.usage({ name: '图鉴', entryId: shared.id })), /无效文案/);
let long;
save((t) => {
  t.entry({ id: key, limit: 4 });
  long = t.revise(key, '氧气不足，请立即撤离。');
});
assert.throws(() => review(long), /理由/);
review(long, 'approve', { note: '两行显示已核对' });
assert.equal(official().id, long.id);
assert.throws(
  () =>
    G.change(p, (t) =>
      t.review(long.id, 'confirm', { seen: G.seen(p, long.id), by: '沈清', positions: [pack.id] })
    ),
  /核对/
);
assert.throws(
  () =>
    P.normalize({
      ...p,
      writing: {
        ...p.writing,
        revisions: [...p.writing.revisions, { ...first, id: 'invalid', state: 'approved' }]
      }
    }),
  /版本/
);
console.log('PASS shared use, immutable history, archive, hard errors and warning reasons');
