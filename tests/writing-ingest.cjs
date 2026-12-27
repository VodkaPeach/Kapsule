'use strict';
const { assert, X, P } = require('./support/level-model.cjs');
const { scan, fixture } = require('./writing-unity.cjs');
const { approved, opt, by, attach, change } = require('./writing-delivery.cjs');
const fs = require('node:fs'),
  path = require('node:path');
const G = window.GW;
const tmp = fs.mkdtempSync(path.join(__dirname, '.writing-proof-'));
try {
  const assets = path.join(tmp, 'Assets');
  const script = path.join(assets, 'Scripts/Alert.cs');
  fs.mkdirSync(path.dirname(script), { recursive: true });
  fs.cpSync(path.join(fixture, 'Assets/Scenes'), path.join(assets, 'Scenes'), { recursive: true });
  fs.writeFileSync(script, 'public void Alert() { hud.Message.text = "背包空间不足。"; }');
  const doc = scan(tmp);
  const first = attach(approved(), doc);
  assert.equal(G.assess(first, opt).blocks.length, 2);
  const found = G.assess(first, opt).rows.find((v) => v.hit.source === 'script');
  const adopt = change(first, (t) => G.resolveFinding(t, found, 'create', { by, name: '背包' }));
  const double = change(adopt, (t) =>
    G.resolveFinding(
      t,
      G.assess(adopt, opt).rows.find((v) => v.hit.source === 'script'),
      'candidate',
      { by }
    )
  );
  assert.equal(double.writing.revisions.length, 4);
  const ack = change(adopt, (t) => {
    const r = t.w.revisions.at(-1);
    t.review(r.id, 'approve', { by, seen: G.seen(adopt, r.id), positions: [t.w.usages.at(-1).id] });
  });
  const scene = path.join(assets, 'Scenes/Wreck.unity');
  fs.writeFileSync(scene, fs.readFileSync(scene, 'utf8').replace('尽快返回', '立即撤离'));
  const rescanned = scan(tmp, 'r2'),
    n = attach(ack, rescanned),
    o = { ...opt, revision: 'r2' };
  const done = G.assess(n, o);
  assert.deepEqual(done.blocks, []);
  const output = G.outputWriting(n, o, 'release', { by });
  assert.equal(output.data.rows.length, 2);
  fs.writeFileSync(script, '// removed label');
  const missing = attach(n, scan(tmp, 'r3'));
  const no = G.assess(missing, { ...opt, revision: 'r3' });
  assert.ok(no.blocks.some((v) => v.status === 'missing'));
  assert.ok(!no.ready);
  const task = G.scanTask('owner', opt, { paths: ['Assets/Scripts'], sources: ['script'] });
  const reply = { ...task.packet.reply, findings: [found.hit] };
  assert.doesNotThrow(() => G.authorizeScan(reply, task.grant));
  assert.throws(() =>
    G.authorizeScan(
      { ...reply, findings: [{ ...found.hit, path: 'Assets/Scripts/../Secret.cs' }] },
      task.grant
    )
  );
  assert.throws(() =>
    G.authorizeScan({ ...reply, findings: [{ ...found.hit, path: 'Assets/Secrets/a.cs' }] }, task.grant)
  );
  assert.throws(() => G.authorizeScan({ ...reply, partial: false }, task.grant));
  assert.equal(P.normalize({ ...n, writing: output.writing }).writing.deliveries[0].versions.length, 2);
  const replay = X.preview(n, X.exportData(n, 'writing'));
  assert.equal(replay.changed, false);
  console.log(
    'PASS unedited full CLI reports r1 to r3, independent approval, AI discovery rights and missing position'
  );
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
