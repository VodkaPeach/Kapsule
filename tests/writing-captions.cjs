'use strict';
const { assert, blank, X, P } = require('./support/level-model.cjs');
const G = window.GW,
  p = blank(),
  entryId = 'radio',
  lang = 'zh-CN',
  by = '录音导演';
const save = (fn) => (p.writing = G.change(p, fn));
const accept = (t, r, positions = []) =>
  t.review(r.id, 'approve', {
    by,
    positions,
    note: '听清告警，核对字幕',
    seen: G.seen(t.project, r.id, t.idx)
  });
const cue = (id, start, end, text, extra = {}) => ({ id, start, end, text, speaker: '老潜水员', ...extra });
const cues = [
  cue('one', 0, 1800, '别再往下潜了……'),
  cue('two', 2000, 4500, '氧气不够你游回来。'),
  cue('three', 4600, 5800, '［无线电中断］', { speaker: '环境声', kind: 'sound', accessible: true })
];
const body = cues.map((x) => x.text).join('\n');
const plan = { project: 'ship', revision: 'r2', lang, requiredSources: ['locale'], media: '字幕' };
const approveTrack = (t, track, add = {}) =>
  G.signCaptions(t, track.id, {
    by,
    note: '逐片核对过断句、间隔和声音来源。',
    seen: G.captionSeen(t.project, track, t.idx),
    ...add
  });
let main, track;
save((t) => {
  t.entry({ id: entryId, title: '无线电氧气提醒', category: '字幕与配音', speaker: '老潜水员' });
  t.usage({ id: 'display', entryId, name: '无线电字幕' });
  G.destination(t, 'display', { media: '字幕' });
  main = t.revise(entryId, body);
  accept(t, main, ['display']);
  G.checkProof(t, plan, { type: 'source', source: 'locale', by, note: '逐条比对字幕表' });
  G.checkProof(t, plan, { type: 'usage', usageId: 'display', by, note: '核对游戏内实际字幕' });
});
const check = () => G.assess(p, plan);
assert(check().blocks.some((v) => v.status === 'captions'));
save(
  (t) =>
    (track = G.captionTrack(t, { id: 'timeline', entryId, revisionId: main.id, name: '第一章 · 电台', cues }))
);
assert.equal(track.revisionId, main.id);
assert.equal(p.writing.revisions.length, 1);
assert.equal(G.captionIssues(track).length, 0);
assert.equal(G.clockTime(1800), '00:00:01.800');
assert.equal(G.timeMs('01:03.417'), 63417);
assert.throws(() => G.timeMs('02:90.000'), /时间/);
assert.throws(() => G.timeMs('90:00:00,-3'), /时间/);
const pieces = G.splitCue(track.cues, 0, 3, 850);
assert.equal(pieces.length, 4);
assert.equal(pieces[1].start, 850);
assert.equal(G.scriptText(pieces), body);
const merged = G.mergeCues(pieces, 0);
assert.equal(merged[0].text, cues[0].text);
assert.equal(merged[0].end, 1800);
assert.equal(G.scriptText(merged), body);
const broken = structuredClone(track);
broken.cues[1].start = 1350;
assert(G.captionIssues(broken).some((a) => a.level === 'block' && /重叠/.test(a.message)));
broken.cues[1].speaker = '接线员';
broken.cues[1].simultaneous = true;
assert(!G.captionIssues(broken).some((a) => a.level === 'block'));
broken.cues[1].end = 1370;
assert(G.captionIssues(broken).some((a) => /阅读/.test(a.message)));
broken.cues[1].start = 1830;
broken.cues[1].end = 4540;
assert(G.captionIssues(broken).some((a) => /间隔/.test(a.message)));
assert.throws(() => save((t) => approveTrack(t, track, { by: '' })), /署名/);
assert(!check().ready);
const verify = (t) =>
  G.checkProof(t, plan, { type: 'usage', usageId: 'display', by, note: '逐帧核对实际字幕和时序' });
save((t) => approveTrack(t, track));
assert(!check().ready, 'earlier proof did not cover subtitle timing');
save(verify);
assert(check().ready, JSON.stringify(check().blocks));
const packet = G.outputWriting(p, plan, 'release', { by });
assert.equal(packet.data.rows[0].captions[2].kind, 'sound');
assert.equal(packet.data.rows[0].captions[2].accessible, true);
assert(!JSON.stringify(packet.data).includes('断句'));
const old = G.captionSeen(p, track);
let retimed;
save((t) => (retimed = G.captionTrack(t, { ...track, cues: pieces })));
assert.equal(p.writing.revisions.length, 1);
assert.throws(() => save((t) => approveTrack(t, retimed, { seen: old })), /变化/);
assert.equal(check().items[0].captions.length, 3, 'old approved timing remains');
save((t) => approveTrack(t, retimed));
assert(!check().ready);
save(verify);
assert.equal(check().items[0].captions.length, 4);
const delta = G.outputWriting(
  { ...p, writing: { ...p.writing, deliveries: [packet.record] } },
  plan,
  'release',
  { by, baseId: packet.record.id }
);
assert.equal(delta.data.rows.length, 1);
for (const format of ['srt', 'vtt']) {
  const data = G.subtitleText(track, format);
  assert.match(data, format === 'srt' ? /00:00:00,000 --> 00:00:01,800/ : /^WEBVTT/);
  const parsed = G.parseSubtitles('\uFEFF' + data.replaceAll('\n', '\r\n'));
  assert.deepEqual(
    parsed.map((v) => [v.start, v.end, v.speaker, v.text]),
    cues.map((v) => [v.start, v.end, v.speaker, v.text])
  );
}
assert.throws(() => G.parseSubtitles('00:00:05.000 --> 00:00:01.000\n倒序'), /结束/);
console.log(
  'PASS split, merge, multiline SRT/VTT, sound cues, simultaneous speakers, reading speed and signed timing delta'
);
P.normalize(p);
module.exports = { p, cues, track: retimed, main, entryId, plan, lang, by, accept, approveTrack };
