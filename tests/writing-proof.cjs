'use strict';
const { assert, blank, P, X } = require('./support/level-model.cjs');
const { approved, report, opt, by, attach, change } = require('./writing-delivery.cjs');
const G = window.GW;
const cleanDoc = report('clean', '氧气不足，请立即撤离。', false);
const clean = attach(approved(), cleanDoc);
const ready = (p, o = opt) => G.assess(p, o).ready;
assert.equal(ready(clean), true);
const marked = change(clean, (t) => G.destination(t, 'hud-oxygen', { scope: 'dive', placeholder: true }));
assert.equal(ready(marked), false);
const mod = change(clean, (t) => t.usage({ id: 'hud-oxygen', condition: '氧气储量为零' }));
assert.ok(!ready(mod));
const confirmed = change(mod, (t) => {
  const r = t.idx.formal('oxygen');
  t.confirm('hud-oxygen', r.id, { by, seen: G.seen(t.project, r.id, t.idx) });
});
assert.ok(!ready(confirmed), 'previous scan does not cover a changed position');
const proof = change(confirmed, (t) =>
  G.checkProof(t, opt, { by, type: 'usage', usageId: 'hud-oxygen', note: '核对 HUD 触发条件与正式文字一致' })
);
assert.equal(ready(proof), true);
const options = {
  by,
  note: '按键变更后仍显示旧提示',
  type: 'device',
  usageId: 'hud-oxygen',
  condition: '手柄改绑',
  passed: false
};
const fail = change(clean, (t) => G.checkProof(t, opt, options));
assert.ok(!ready(fail));
const pass = change(fail, (t) =>
  G.checkProof(t, opt, { ...options, passed: true, note: '在目标设备逐次验证' })
);
assert.ok(ready(pass));
assert.equal(pass.writing.proofs.length, 2);
const scope = change(clean, (t) => {
  const e = t.entry({ id: 'sea2' });
  const u = t.usage({ name: '第二海域', entryId: e.id });
  G.destination(t, u.id, { scope: 'other' });
  G.savePlan(t, opt);
});
assert.ok(ready(scope));
assert.ok(!ready(scope, { ...opt, scope: 'all' }));
const incoming = X.exportData(scope, 'writing');
assert.equal(
  incoming.materials.filter((v) => ['destinations', 'scans', 'deliveryPlans'].includes(v.kind)).length,
  3
);
const p = X.preview(blank(), incoming).result;
assert.equal(p.writing.scans[0].trusted, false);
assert.equal(p.writing.destinations.length, 1);
assert.equal(X.preview(p, incoming).changed, false);
assert.ok(!ready(p));
assert.ok(
  X.exportData(scope, 'writing', { scope: 'selection', ids: ['oxygen'] }).materials.every(
    (v) => v.kind !== 'scans' && v.kind !== 'deliveryPlans'
  )
);
const collision = X.preview(scope, {
  type: 'kapsule-workspace',
  version: 1,
  workspace: 'writing',
  scope: 'selection',
  ids: ['sea2'],
  usages: [{ id: 'hud-oxygen', name: '全局覆盖', entryId: 'sea2' }]
});
assert.ok(collision.rows[0].blocked);
const log = {
  ...cleanDoc.findings[0],
  id: 'debug',
  kind: 'internal',
  source: 'script',
  entryId: '',
  usageId: '',
  text: '调试',
  field: 'Log'
};
const inspect = attach(clean, { ...cleanDoc, id: 'debug', findings: [...cleanDoc.findings, log] });
const hide = change(inspect, (t) =>
  G.resolveFinding(
    t,
    G.assess(inspect, opt).rows.find((v) => v.hit.id === 'debug'),
    'internal',
    { by, note: '只写入控制台', rule: true }
  )
);
assert.ok(ready(hide));
const player = attach(hide, {
  ...cleanDoc,
  id: 'visible',
  findings: [...cleanDoc.findings, { ...log, kind: 'literal', field: 'hud.text' }]
});
assert.ok(!ready(player));
const ai = { ...cleanDoc, source: 'ai', id: 'agent', taskId: 'task' };
assert.throws(() => attach(clean, ai), /任务/);
const copied = structuredClone(cleanDoc);
copied.findings.push(copied.findings[0]);
assert.throws(() => attach(clean, copied));
assert.throws(() => attach(clean, { ...cleanDoc, findings: [] }));
const hidden = change(approved(), (t) =>
  G.checkProof(t, opt, { type: 'source', source: 'scene', by, note: '核验' })
);
assert.ok(!ready(hidden));
console.log(
  'PASS context invalidation, source changes, manual evidence, fail then retest, provenance, scoped transfer'
);

const bogus = structuredClone(cleanDoc);
bogus.id = 'wrong-id';
bogus.findings[0].entryId = 'another';
const mismatch = attach(approved(), bogus),
  problem = G.assess(mismatch, opt).rows[0];
assert.equal(problem.status, 'wrong');
const requested = change(mismatch, (t) =>
  G.resolveFinding(t, problem, 'correct', { by, note: '接入正式标识' })
);
assert.ok(!ready(requested), 'a request to fix an identifier is not a fix');
const refDoc = structuredClone(cleanDoc);
refDoc.id = 'reference';
refDoc.findings[0].kind = 'reference';
refDoc.findings[0].text = 'oxygen';
const referenced = attach(approved(), refDoc);
assert.equal(G.assess(referenced, opt).rows[0].status, 'unresolved');
assert.ok(!ready(referenced));
const injected = { ...cleanDoc, id: 'unsafe', taskId: 'unissued' };
assert.throws(() => attach(approved(), injected), /任务/);
console.log('PASS correction intent cannot silently remap wrong keys and references need evidence');
