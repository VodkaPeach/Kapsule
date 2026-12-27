'use strict';
const { assert, blank, X, P } = require('./support/level-model.cjs');
const { fixture } = require('./support/writing-audio.cjs');
const { p: original, entryId, by, main, plan, decision, verify } = require('./writing-voice.cjs');
const G = window.GW;
const p = structuredClone(original),
  save = (fn) => (p.writing = G.change(p, fn));
async function run() {
  const src = fixture();
  const data = await G.audioAsset(new File([src.buffer], src.name, { type: src.mimeType }), async () => 5800);
  assert.match(data.id, /^audio-[0-9a-f]{64}$/);
  assert.equal(data.size, src.buffer.length);
  await G.verifyAudio([{ writing: { audioFiles: [data] } }]);
  const marker = structuredClone(data);
  marker.data = marker.data.replace(/base64,./, 'base64,z');
  await assert.rejects(() => G.verifyAudio([{ writing: { audioFiles: [marker] } }]), /损坏|校验/);
  let local;
  save((t) => {
    G.attachAudio(t, data);
    G.attachAudio(t, { ...data });
    local = G.take(t, {
      entryId,
      revisionId: main.id,
      source: 'human',
      actor: '王青',
      duration: data.duration,
      fileName: src.name,
      mediaId: data.id
    });
  });
  assert.equal(p.writing.audioFiles.length, 1);
  save((t) => decision(t, local, 'adopt', { via: 'local', note: '播放器完整试听' }));
  assert(!G.assess(p, plan).ready);
  save(verify);
  const ready = G.assess(p, plan);
  assert(ready.ready, JSON.stringify(ready.blocks));
  assert.equal(ready.items[0].voice.mediaId, data.id);
  const snapshot = { id: 's', name: '先前版本', data: structuredClone(p), at: new Date().toISOString() };
  const withHistory = { ...p, snapshots: [snapshot] },
    zip = {};
  const body = structuredClone(withHistory);
  G.collectAudio(body, zip, true);
  assert.equal(Object.keys(zip).length, 1);
  assert(!JSON.stringify(body).includes('base64,'));
  const files = new Map(Object.entries(zip));
  await assert.rejects(() => G.restoreAudio(structuredClone(body), new Map()), /素材/);
  await G.restoreAudio(body, files);
  assert.deepEqual(body, withHistory);
  const lean = G.withoutAudio(withHistory);
  assert(!G.hasAudio(lean));
  assert(G.hasAudio(withHistory));
  assert(!G.assess(lean, plan).ready);
  assert.match(G.voiceStatus(lean, main).message, /缺失/);
  const other = fixture(4, 'radio-2.wav');
  const replacement = await G.audioAsset(
    new File([other.buffer], other.name, { type: other.mimeType }),
    async () => 4000
  );
  assert.throws(() => G.change(lean, (t) => G.attachAudio(t, replacement, local.mediaId)), /不符/);
  const fixed = { ...lean, writing: G.change(lean, (t) => G.attachAudio(t, data, local.mediaId)) };
  assert(G.assess(fixed, plan).ready);
  P.normalize(fixed);
  P.normalize(p);
  const exchanged = G.exportFile(withHistory);
  assert(!JSON.stringify(exchanged).includes('base64,'));
  assert.equal(X.preview(blank(), exchanged).result.writing.audioFiles.length, 0);
  const bundle = G.deliveryFiles(fixed, G.outputWriting(fixed, plan, 'release', { by }).data);
  assert.equal(Object.keys(bundle).filter((k) => k.startsWith('audio/')).length, 1);
  assert.equal(Object.keys(bundle).length, 2);
  console.log(
    'PASS deduplicated local PCM, exact re-link, snapshot archive, missing audio gate, JSON privacy and selected release media'
  );
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
