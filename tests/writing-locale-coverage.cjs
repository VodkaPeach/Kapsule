'use strict';
const { assert, X, P, blank } = require('./support/level-model.cjs');
const { p, en, ja, zh, entry, u, by, decide, v4 } = require('./writing-locales.cjs');
const G = window.GW,
  q = structuredClone(p),
  save = (fn) => (q.writing = G.change(q, fn));
const idx = () => G.index(q.writing),
  basis = (r, extra = {}) => ({
    sourceId: r.id,
    seen: G.seen(q, r.id),
    by,
    note: '海图所用虚构品牌无译名',
    ...extra
  });
const plan = (lang) => ({ project: 'salvage', revision: '36', lang, requiredSources: ['locale'] });
const gaps = (lang) => G.assess(q, plan(lang)).blocks.filter((a) => a.status === 'gap');
let brand, subtitle;
save((t) => {
  t.usage({ id: 'voice', entryId: entry, name: '无线电' });
  G.destination(t, 'voice', { media: '配音' });
  t.entry({ id: 'crew', title: '船员字幕' });
  t.usage({ id: 'subtitle', entryId: 'crew', name: '字幕 A' });
  G.destination(t, 'subtitle', { media: '字幕' });
  subtitle = t.revise('crew', '别再往下潜了。');
  decide(t, subtitle, ['subtitle']);
  t.entry({ id: 'name', title: '商标' });
  t.usage({ id: 'logo', entryId: 'name', name: '设备品牌' });
  G.destination(t, 'logo', { media: '界面' });
  brand = t.revise('name', 'NEREID');
  decide(t, brand, ['logo']);
});
assert.deepEqual(
  gaps(en).map((v) => v.usageId),
  ['subtitle', 'logo']
);
assert.equal(G.assess(q, plan(ja)).positions.length, 0);
assert(G.languagePreview(q, 'crew', ja).fallback);
assert(!G.languagePreview(q, 'crew', ja, 'default', 'release').revision);
save((t) => G.locale(t, { id: ja, stage: 'active' }));
assert.deepEqual(
  gaps(ja).map((v) => v.usageId),
  ['subtitle']
);
assert.deepEqual(
  G.assess(q, plan(ja)).positions.map((v) => v.usage.id),
  ['subtitle']
);
assert.throws(() => save((t) => G.originalUse(t, 'logo', en, basis(brand, { by: '' }))), /署名/);
let approvedBrand;
save((t) => G.originalUse(t, 'logo', en, basis(brand)));
assert.equal(idx().formal('name', en), undefined);
save((t) => {
  approvedBrand = t.idx.newest('name', en);
  decide(t, approvedBrand, ['logo']);
  const line = t.revise('crew', 'Go no deeper.', { lang: en, translationOf: subtitle.id });
  decide(t, line, ['subtitle']);
  G.checkProof(t, plan(en), { by, note: '查完了英文表格', type: 'source', source: 'locale' });
  for (const usageId of [u, 'logo', 'subtitle'])
    G.checkProof(t, plan(en), { by, note: '核对字表', type: 'usage', usageId });
});
assert.equal(gaps(en).length, 0);
assert.throws(() => G.outputWriting(q, plan(en), 'release', { by }), /字幕时间轴/);
save((t) => {
  const r = t.idx.formal('crew', en);
  const timeline = G.captionTrack(t, {
    name: '船员英文字幕',
    entryId: 'crew',
    revisionId: r.id,
    cues: [{ id: 'line', start: 0, end: 2100, text: r.text, speaker: 'Crew' }]
  });
  G.signCaptions(t, timeline.id, { by, seen: G.captionSeen(t.project, timeline, t.idx) });
  G.checkProof(t, plan(en), { by, note: '逐段核对字幕文件', type: 'usage', usageId: 'subtitle' });
});
const result = G.outputWriting(q, plan(en), 'release', { by });
assert.equal(result.data.rows.find((v) => v.usageId === 'subtitle').captions[0].text, 'Go no deeper.');
assert.equal(result.data.rows.find((v) => v.usageId === 'logo').originalLanguage, zh);
assert.equal(result.data.rows.length, 3);
assert(!JSON.stringify(result.data).includes('虚构品牌'));
P.normalize({ ...q, writing: result.writing });
save((t) => G.originalUse(t, 'logo', en, basis(brand, { revoke: true })));
assert.match(gaps(en)[0].reason, /原文/);
const full = G.exportFile(q);
assert.ok(full.texts.some((r) => r.translationOf));
const copy = X.preview(blank(), full).result;
assert.equal(copy.writing.localeOffers.length, 2);
assert.equal(copy.writing.locales.length, 0);
assert.equal(copy.writing.originalUses.length, 0);
assert.equal(G.index(copy.writing).revisions.get(v4.id).translationOf, v4.translationOf);
assert(!X.preview(copy, full).changed);
const selection = G.exportFile(q, { scope: 'selection', ids: [entry] });
assert(!selection.materials.some((v) => v.kind === 'locales'));
assert.throws(
  () => X.preview(q, { ...selection, materials: [full.materials.find((v) => v.kind === 'locales')] }),
  /范围|归属/
);
P.normalize(copy);
console.log(
  'PASS per-medium coverage, planned languages, source fallback labels, explicit brand use, protected exchange and export'
);

{
  const copy = structuredClone(q);
  const test = G.outputWriting(copy, plan(ja), 'test').data;
  assert.equal(test.rows[0].approved, false);
  assert.equal(test.rows[0].fallback, zh);
  assert.equal(test.rows[0].text, subtitle.text);
  const original = G.index(copy.writing).formal(entry);
  let next, reference;
  copy.writing = G.change(copy, (t) => {
    t.entry({ id: 'next', title: '下一步' });
    G.variable(t, { id: 'ref', entryId: 'next', name: '操作', type: 'text', ref: entry });
    next = t.revise('next', '下一步：{操作}');
    decide(t, next, []);
    reference = t.revise('next', 'Next: {操作}', { lang: en, translationOf: next.id });
    decide(t, reference, []);
    const updated = t.revise(entry, '返回补给站。');
    decide(t, updated, [u]);
  });
  assert(G.renderCopy(copy, reference).signals.some((a) => a.hold && a.message.includes('译文')));
  const d = {
    type: 'kapsule-workspace',
    workspace: 'writing',
    version: 1,
    texts: [
      {
        entryId: entry,
        id: 'later',
        lang: en,
        text: 'Evacuate immediately.',
        baseId: v4.id,
        translationOf: original.id
      }
    ]
  };
  const review = X.preview(copy, d).rows.find((r) => r.kind === 'texts');
  assert.equal(review.base, original.text);
  assert.equal(review.currentSource, '返回补给站。');
  console.log('PASS mixed-language previews stay test-only and nested stale translations hold release');
}
