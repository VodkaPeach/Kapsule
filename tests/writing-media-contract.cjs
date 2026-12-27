'use strict';
const { assert, blank, X, P } = require('./support/level-model.cjs');
const G = window.GW;
const example = require('../docs/ai/examples/production.writing.json');
const v = X.preview(blank(), example);
assert(!v.rows.some((r) => r.blocked), JSON.stringify(v.problems));
const w = v.result.writing;
for (const name of ['captionTracks', 'voicePlans', 'takes']) assert.equal(w[name].length, 1);
assert.equal(w.revisions[0].state, 'pending');
for (const name of ['decisions', 'captionChecks', 'hearings', 'audioFiles']) assert.equal(w[name].length, 0);
assert(!X.preview(v.result, example).changed);
const idx = G.index(w),
  r = w.revisions[0],
  track = w.captionTracks[0],
  voice = w.takes[0];
assert.equal(voice.source, 'ai');
assert.equal(G.scriptText(track.cues), r.text);
assert.equal(track.takeId, voice.id);
assert.equal(track.revisionId, r.id);
assert(!G.voiceStatus(v.result, r).ok);
const wrong = structuredClone(example);
wrong.materials.find((m) => m.kind === 'takes').value.source = 'approved';
assert.throws(() => X.preview(blank(), wrong), /语音来源/);
const outside = structuredClone(example);
outside.materials[0].value.entryId = 'somewhere-else';
assert.throws(() => X.preview(blank(), outside), /归属/);
const fake = structuredClone(example);
fake.hearings = [{ action: 'adopt' }];
assert.throws(() => X.preview(blank(), fake), /范围|不支持/);
const all = G.exportFile(v.result);
const copy = X.preview(blank(), all);
assert.equal(copy.result.writing.takes.length, 1);
assert(!X.preview(copy.result, all).changed);
P.normalize(v.result);
P.normalize(copy.result);
console.log(
  'PASS documented production bundle, stable references, re-import, zero automatic approvals and scope checks'
);
