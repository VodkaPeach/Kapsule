'use strict';
const { assert, blank, P, X } = require('./support/level-model.cjs');
const G = window.GW,
  by = '阿宁',
  p = blank();
function change(fn) {
  p.writing = G.change(p, fn);
}
const idx = () => G.index(p.writing);
const en = 'en-US',
  ja = 'ja',
  zh = 'zh-CN',
  entry = 'alert',
  u = 'alert-use';
const decide = (t, r, positions = [u]) =>
  t.review(r.id, 'approve', {
    by,
    seen: G.seen(t.project, r.id, t.idx),
    positions,
    note: '核对动作和展示条件'
  });
const gap = (lang = en) => G.gap(p, idx().usages.get(u), idx(), lang);
const put = (o = {}) => {
  let r;
  change((t) => {
    r = t.revise(entry, o.text || '返回补给站。', { ...o, submit: true });
    if (o.approve) decide(t, r);
  });
  return r;
};
const src = () => idx().formal(entry),
  tr = () => idx().formal(entry, en);
assert.deepEqual(
  G.languages(p.writing).map((l) => l.id),
  [zh]
);
const different = G.change(p, (t) => G.locale(t, { id: 'fr-CA', name: '法语（加拿大）' }, { primary: true }));
assert.equal(different.language, 'fr-CA');
assert.equal(p.writing.language, zh);
change((t) => {
  t.entry({ id: entry, title: '低氧指令', speaker: '导航仪' });
  t.usage({ id: u, name: '潜水面罩', entryId: entry });
  G.destination(t, u, { media: '界面' });
});
const v1 = put({ approve: true });
assert.equal(gap(zh), '');
change((t) => {
  G.locale(t, { id: en, name: '英语', media: ['界面', '字幕'] });
  G.locale(t, { id: ja, name: '日语', stage: 'planned', media: ['字幕'] });
});
assert.throws(() => change((t) => G.locale(t, { id: en, name: '英语' }, { primary: true })), /原文/);
assert.equal(src().id, v1.id);
assert.equal(G.languages(p.writing).length, 3);
assert.match(gap(), /翻译/);
const ai = put({ lang: en, text: 'Return to the supply station.', source: 'ai', baseId: v1.id });
assert.equal(ai.translationOf, v1.id);
assert(!tr());
assert.match(gap(), /正式稿/);
change((t) => decide(t, ai));
assert.equal(gap(), '');
const phone = put({ lang: en, text: 'Refill!', variant: 'phone', submit: true });
assert(!idx().formal(entry, en, 'phone'));
const earlier = G.seen(p, ai.id);
const v2 = put({ text: '返回补给站！', approve: true });
assert.notEqual(earlier, G.seen(p, ai.id));
assert.equal(G.translationState(p, tr()).kind, 'punctuation');
assert.match(gap(), /原文/);
const align = (r = tr(), source = src()) =>
  change((t) => G.align(t, r.id, { sourceId: source.id, seen: G.seen(p, r.id), by, note: '用语仍适合面罩' }));
align();
assert.equal(gap(), '');
assert.equal(tr().translationOf, v1.id);
assert.equal(G.translationState(p, tr()).basis.id, v2.id);
const task = G.prepare(p, 'owner', { type: 'translate', name: '英译', revisions: [v2.id], lang: en });
const v3 = put({ text: '立即撤离。', approve: true });
assert.equal(G.translationState(p, tr()).kind, 'meaning');
assert.equal(tr().id, ai.id);
assert.match(gap(), /原文/);
assert.throws(() => align(tr(), v2), /原文/);
const reply = {
  ...task.packet.reply,
  texts: [
    {
      id: 'late',
      entryId: entry,
      lang: en,
      text: 'Return to the station!',
      translationOf: v3.id,
      baseId: v3.id
    }
  ]
};
const opt = { targetProject: 'owner', grant: task.grant };
const input = X.preview(p, reply, opt);
assert.equal(input.rows.find((r) => r.kind === 'texts').label, '依据旧稿');
const r = G.index(input.result.writing).revisions.get('late');
assert.equal(r.translationOf, v2.id);
assert.equal(G.index(input.result.writing).status(r), 'pending');
assert.throws(() => G.change(input.result, (t) => decide(t, r)), /原文/);
const v4 = put({ lang: en, text: 'Evacuate now.', approve: true, translationOf: v3.id });
assert.equal(gap(), '');
assert.equal(tr().id, v4.id);
const standard = G.index(p.writing).approvals.get(G.track(v4));
assert.equal(standard.translationOf, v3.id);
P.normalize(p);
console.log(
  'PASS custom locales, independent variant decisions, punctuation carry, stale instructions and immutable AI source'
);
module.exports = { p, en, ja, zh, entry, u, by, decide, ai, v1, v2, v3, v4 };
