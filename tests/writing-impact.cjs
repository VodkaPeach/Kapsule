'use strict';
const { assert, P } = require('./support/level-model.cjs');
const { p: base, entryId, main, plan, by } = require('./writing-voice.cjs');
const { accept, approveTrack, track } = require('./writing-captions.cjs');
const G = window.GW,
  p = structuredClone(base);
const save = (fn) => (p.writing = G.change(p, fn)),
  idx = () => G.index(p.writing);
let short, english, japanese, sample, newMain;
save((t) => {
  G.locale(t, { id: 'en', name: '英语', media: ['字幕', '界面'] });
  G.locale(t, { id: 'ja', name: '日语', media: ['界面'] });
  G.expression(t, { entryId, key: 'compact', name: '界面短版' });
  t.usage({ id: 'hud', entryId, name: '面罩' });
  G.destination(t, 'hud', { media: '界面', variant: 'compact' });
  short = t.revise(entryId, '别下潜。', { variant: 'compact' });
  accept(t, short, ['hud']);
  english = t.revise(entryId, 'Go no deeper.', { lang: 'en' });
  accept(t, english, ['display']);
  japanese = t.revise(entryId, '潜らないで。', { lang: 'ja' });
  accept(t, japanese, []);
  const cues = [{ id: 'one', start: 0, end: 2200, text: english.text, speaker: 'Diver' }];
  const enTrack = G.captionTrack(t, { entryId, revisionId: english.id, cues, name: '英字' });
  approveTrack(t, enTrack);
  approveTrack(t, track);
  sample = G.previewCase(t, { name: '英文小屏', entryId, lang: 'en', formal: true, required: true });
});
const metric = () => ({ notes: [], lines: 1 });
save((t) => G.recordCase(t, sample.id, G.evaluateCase(p, sample, metric)));
assert.equal(G.caseState(p, sample), '通过');
assert.equal(G.gap(p, idx().usages.get('hud')), '');
save((t) => (newMain = t.revise(entryId, '氧气不足，请立即撤离。', { source: 'ai' })));
const pending = G.productionImpact(p, entryId);
assert(pending.some((a) => a.kind === 'candidate' && a.revisionId === newMain.id));
assert.deepEqual(idx().formal(entryId), main);
assert.equal(G.caseState(p, sample), '通过');
save((t) => accept(t, newMain, ['display', 'speaker']));
const impact = G.productionImpact(p, entryId);
for (const [kind, count] of [
  ['translation', 2],
  ['captions', 2],
  ['voice', 1],
  ['expression', 1],
  ['preview', 1]
]) {
  assert.equal(impact.filter((a) => a.kind === kind).length, count, kind);
}
assert.match(G.gap(p, idx().usages.get('hud')), /标准版/);
assert.equal(G.caseState(p, sample), '需重跑');
assert(!G.assess(p, plan).ready);
assert.deepEqual(idx().formal(entryId, 'en'), english);
save((t) => t.confirm('hud', short.id, { by, seen: G.seen(p, short.id), note: '指令和实际界面一致' }));
assert.equal(G.gap(p, idx().usages.get('hud')), '');
assert(!G.productionImpact(p, entryId).some((a) => a.kind === 'expression'));
P.normalize(p);
console.log(
  'PASS one instruction change traces two translations, two timelines, audio, HUD and preview case without wiping history'
);
