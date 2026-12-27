'use strict';
const { assert, X, P, blank } = require('./support/level-model.cjs');
const { scan, fixture } = require('./writing-unity.cjs');
const G = window.GW;
const opt = {
  project: 'ship',
  scope: 'dive',
  revision: 'r1',
  build: 'pc',
  name: '打捞试玩',
  lang: 'zh-CN',
  requiredSources: ['script', 'scene']
};
const by = '阿澄';
function approved() {
  const p = blank();
  p.writing = G.change(p, (t) => {
    t.entry({ id: 'oxygen', title: '低氧告警', reference: '不要发送的内部资料' });
    t.usage({ id: 'hud-oxygen', entryId: 'oxygen', name: '探索 HUD', condition: '氧气储量不足' });
    const old = t.revise('oxygen', '氧气不足，请尽快返回。');
    t.review(old.id, 'approve', { by, positions: ['hud-oxygen'], seen: G.seen(t.project, old.id, t.idx) });
    const current = t.revise('oxygen', '氧气不足，请立即撤离。');
    t.review(current.id, 'approve', {
      by,
      positions: ['hud-oxygen'],
      seen: G.seen(t.project, current.id, t.idx)
    });
    t.revise('oxygen', '返回不存在的补给站！', { source: 'rewrite' });
  });
  return p;
}
function report(id = 'r1a', text = '氧气不足，请尽快返回。', extra = true) {
  const r = scan(fixture);
  const scene = r.findings.find((v) => v.entryId === 'oxygen');
  const msg = r.findings.find((v) => v.kind === 'literal' && v.source === 'script');
  return { ...r, id, findings: [{ ...scene, text }, ...(extra ? [msg] : [])] };
}
function change(p, f) {
  return { ...p, writing: G.change(p, f) };
}
const attach = (p, r) => change(p, (t) => G.registerReport(t, r, { by }));
if (require.main === module) {
  const p = approved(),
    r = report(),
    next = attach(p, r);
  assert.equal(next.writing.revisions.length, 3);
  assert.equal(next.writing.decisions.length, 2);
  assert.equal(next.writing.scans.length, 1);
  assert.equal(attach(next, r).writing.scans.length, 1);
  assert.ok(G.assess(p, opt).blocks.length > 0);
  const a = G.assess(next, opt);
  assert.ok(a.blocks.some((v) => v.status === 'older'));
  assert.ok(a.blocks.some((v) => v.status === 'unregistered'));
  assert.throws(() => G.outputWriting(next, opt, 'release', { by }), /阻断/);
  const audit = G.outputWriting(next, opt, 'report').data;
  assert.equal(audit.type, 'kapsule-writing-audit');
  assert.throws(() => G.validateReport(audit), /回收报告/);
  const correction = G.outputWriting(next, opt, 'correction', { by });
  assert.equal(correction.data.rows.length, 1);
  assert.equal(correction.data.rows[0].text, '氧气不足，请立即撤离。');
  assert.doesNotMatch(JSON.stringify(correction.data), /补给站|内部资料/);
  assert.ok(G.assess(next, opt).blocks.length);
  const test = G.outputWriting(next, opt, 'test', { by });
  assert.equal(test.data.rows[0].approved, false);
  assert.match(test.data.rows[0].text, /补给站/);
  const h = a.rows.find((v) => v.status === 'unregistered');
  const edited = change(next, (t) => G.resolveFinding(t, h, 'create', { by, name: '背包已满' }));
  const e = edited.writing.entries.at(-1),
    u = edited.writing.usages.at(-1),
    candidate = edited.writing.revisions.at(-1);
  assert.equal(candidate.source, 'engine');
  assert.equal(G.index(edited.writing).status(candidate), 'pending');
  assert.ok(!G.assess(edited, opt).ready);
  const again = attach(edited, r);
  assert.equal(again.writing.revisions.length, 4);
  const approvedBackpack = change(again, (t) =>
    t.review(candidate.id, 'approve', { by, positions: [u.id], seen: G.seen(t.project, candidate.id, t.idx) })
  );
  const fixed = report('second', '氧气不足，请立即撤离。');
  const clean = attach(approvedBackpack, fixed);
  const ok = G.assess(clean, opt);
  assert.deepEqual(ok.blocks, []);
  assert.equal(ok.ready, true);
  assert.ok(ok.unverified.some((v) => v.source === 'runtime'));
  const release = G.outputWriting(clean, opt, 'release', { by });
  assert.equal(release.data.rows.length, 2);
  assert.equal(release.record.versions.length, 2);
  assert.doesNotMatch(JSON.stringify(release.data), /补给站|阿澄|内部资料|低氧告警/);
  const saved = P.normalize({ ...clean, writing: release.writing });
  assert.equal(saved.writing.deliveries.length, 1);
  const delta = G.outputWriting(saved, opt, 'release', { by, baseId: release.record.id });
  assert.equal(delta.data.baseline, release.record.id);
  assert.deepEqual(delta.data.rows, []);
  assert.equal(G.assess(attach(clean, report('absent', undefined, false)), opt).ready, false);
  assert.ok(G.assess(clean, { ...opt, revision: 'r2' }).blocks.length);
  assert.ok(G.assess(clean, { ...opt, requiredSources: ['runtime'] }).blocks.length);
  assert.throws(() => G.outputWriting(clean, { ...opt, revision: 'r2' }, 'release', { by }), /阻断/);
  const subset = { ...fixed, id: 'subset', partial: true, findings: [fixed.findings[0]] };
  assert.equal(G.assess(attach(next, subset), opt).ready, false);
  const forged = X.preview(blank(), X.exportData(saved, 'writing')).result;
  assert.equal(forged.writing.deliveries.length, 0);
  assert.equal(forged.writing.decisions.length, 0);
  assert.equal(G.assess(forged, opt).ready, false);
  assert.equal(G.assess(saved, opt).rows.filter((v) => v.usageId === u.id).length, 1);
  assert.throws(
    () => G.resolveFinding(G.transaction(clean), h, 'internal', { by, note: '试图跳过' }),
    /变化|玩家/
  );
  console.log(
    'PASS old copy, unregistered literal, pending adoption, correction, rescan, release-only and delta'
  );
}
module.exports = { approved, report, opt, by, attach, change };
