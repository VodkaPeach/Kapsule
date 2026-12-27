'use strict';
const { assert, blank, X, P } = require('./support/level-model.cjs');
const {
  p: base,
  main,
  track,
  by,
  entryId,
  accept,
  approveTrack,
  plan: captionPlan
} = require('./writing-captions.cjs');
const G = window.GW,
  p = structuredClone(base);
const plan = { ...captionPlan, media: '配音' };
const save = (fn) => (p.writing = G.change(p, fn)),
  idx = () => G.index(p.writing);
const report = () => G.assess(p, plan);
const decision = (t, v, action, extra = {}) =>
  G.hearing(t, v.id, action, {
    by,
    note: '外部文件按台本逐句比对。',
    heard: true,
    via: 'external',
    seen: G.voiceSeen(t.project, v, t.idx),
    ...extra
  });
let voice, candidate, synthetic, chosen;
save((t) => {
  t.usage({ id: 'speaker', entryId, name: '无线电发声' });
  G.destination(t, 'speaker', { media: '配音' });
  t.confirm('speaker', main.id, { by, seen: G.seen(t.project, main.id, t.idx) });
  G.checkProof(t, plan, { type: 'usage', usageId: 'speaker', by, note: '聆听潜水面罩内音频' });
});
const state = (r = main) => G.voiceStatus(p, r);
assert(report().blocks.some((v) => v.status === 'voice'));
save(
  (t) =>
    (voice = G.voicePlan(t, {
      id: 'script',
      entryId,
      revisionId: main.id,
      character: '老潜水员',
      actor: '未定',
      emotion: '担心',
      pace: '略快',
      pronunciation: '氧，三声',
      direction: '压低声音，保护听力',
      emphasis: '游回来',
      pauses: '句末停 0.2 秒',
      expected: 5800
    }))
);
assert.equal(state().label, '待录制');
save((t) => {
  candidate = G.take(t, {
    id: 'first',
    revisionId: main.id,
    entryId,
    actor: '王青',
    source: 'human',
    fileName: 'old-diver-01.wav',
    duration: 5672
  });
  synthetic = G.take(t, {
    id: 'second',
    revisionId: main.id,
    entryId,
    actor: '语音工具 A',
    source: 'ai',
    fileName: 'old-diver-02.wav',
    duration: 5723
  });
});
assert.equal(state().label, '已录制');
save((t) => decision(t, candidate, 'queue', { heard: false }));
assert.equal(state().label, '待试听');
assert.throws(() => save((t) => decision(t, synthetic, 'adopt', { heard: false })), /试听/);
assert.throws(() => save((t) => decision(t, candidate, 'adopt', { note: '' })), /意见|依据/);
assert.throws(() => save((t) => decision(t, candidate, 'adopt', { via: 'local' })), /素材|缺少/);
save((t) => decision(t, candidate, 'redo', { note: '漏读“不够”' }));
assert.equal(state().label, '需重录');
assert(!report().ready);
const stamp = G.voiceSeen(p, synthetic);
save((t) => (chosen = decision(t, synthetic, 'adopt')));
assert.equal(state().label, '已采用');
assert.equal(state().take.id, synthetic.id);
assert.throws(() => save((t) => decision(t, synthetic, 'adopt', { seen: stamp })), /变化/);
const verify = (t) =>
  G.checkProof(t, plan, { type: 'usage', usageId: 'speaker', by, note: '已在游戏中核对所采用录音' });
assert(!report().ready, 'new audio take needs runtime confirmation');
save(verify);
assert(report().ready, JSON.stringify(report().blocks));
const packet = G.outputWriting(p, plan, 'release', { by });
assert.equal(packet.data.rows[0].voice.takeId, synthetic.id);
assert.equal(packet.data.rows[0].voice.fileName, synthetic.fileName);
assert(!JSON.stringify(packet.data).match(/压低声音|保护听力|王青|语音工具|逐句比对/));
assert(packet.record.evidence.includes(chosen.id));
const signed = structuredClone(p);
const full = G.exportFile(p);
assert.equal(full.materials.filter((x) => x.kind === 'takes').length, 2);
assert(!JSON.stringify(full).includes('漏读'));
const preview = X.preview(blank(), full);
assert.equal(preview.result.writing.takes.length, 2);
assert.equal(preview.result.writing.hearings.length, 0);
assert(!X.preview(preview.result, full).changed);
P.normalize(preview.result);
const linked = {
  ...p,
  writing: G.change(p, (t) => G.captionTrack(t, { ...track, takeId: synthetic.id }, { by }))
};
const paired = G.exportFile(linked);
paired.materials.sort((a, b) => (b.kind === 'captionTracks') - (a.kind === 'captionTracks'));
const replay = X.preview(blank(), paired);
assert.equal(replay.result.writing.captionTracks[0]?.takeId, synthetic.id);
assert(!X.preview(replay.result, paired).changed);
const partial = X.preview(blank(), paired, { skip: ['materials/takes/' + synthetic.id] });
assert(partial.rows.some((v) => v.blocked && v.key === 'materials/captionTracks/' + track.id));
assert.equal(partial.result.writing.captionTracks.length, 0);
const modified = structuredClone(full);
modified.materials.find((x) => x.kind === 'takes' && x.value.id === synthetic.id).value.fileName =
  'unreviewed.wav';
assert(X.preview(p, modified).rows.some((r) => r.blocked));
const list = G.productionRows(p, {});
assert(list.some((a) => a.includes('老潜水员') && a.includes('压低声音，保护听力')));
save((t) => G.voicePlan(t, { ...voice, emotion: '焦急' }));
assert.equal(state().label, '待复核');
assert(!report().ready);
save((t) => decision(t, synthetic, 'retain', { note: '再次试听，原录音语气合适' }));
assert.equal(state().label, '已采用');
let next;
save((t) => {
  next = t.revise(entryId, '立即撤离。');
  accept(t, next, ['speaker', 'display']);
});
assert.equal(state(next).label, '待复核');
assert(!G.captionStatus(p, next).ok);
assert(!report().ready);
assert.equal(idx().hearings.get(chosen.id).revisionId, main.id);
assert.throws(() => save((t) => decision(t, synthetic, 'adopt')), /沿用|原版|版本/);
save((t) => decision(t, synthetic, 'redo', { note: '改变了关键指令，必须重录' }));
assert(!report().ready);
P.normalize(p);
console.log(
  'PASS separate script and audition, human and synthetic takes, retake, old audio, changed direction, immutable external references and export'
);
module.exports = {
  p: signed,
  voice,
  main,
  candidate,
  synthetic,
  chosen,
  plan,
  by,
  entryId,
  decision,
  verify
};
