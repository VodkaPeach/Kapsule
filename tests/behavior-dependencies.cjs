'use strict';
const { assert, blank, X, P } = require('./support/level-model.cjs');
const B = window.SB;
{
  const s = X.preview(blank(), B.advanced()).result,
    d = s.behavior,
    child = d.behaviorPlans.find((a) => a.baseId);
  const emit = (s, id, options = {}) =>
    X.exportData(s, 'behavior', { scope: 'behaviorPlans', ids: [id], ...options });
  const b = emit(s, child.id, { omitParents: true });
  assert.deepEqual(
    b.behaviorPlans.map((a) => a.id),
    [child.id]
  );
  const a = X.preview(blank(), b).result,
    t = a.behavior,
    p = t.behaviorPlans[0];
  assert(p.baseRef && !p.baseId);
  assert(!X.preview(a, b).changed);
  const before = structuredClone(t);
  const n = t.states.find((r) => !r.ownFields?.includes('name'));
  n.name = '手工命名的状态';
  B.propagate(t, before);
  assert(n.ownFields.includes('name'));
  P.normalize(a);
  const back = emit(s, child.baseId);
  const pending = X.preview(a, back);
  const decision = Object.fromEntries(pending.conflicts.map((a) => [a.t, 'remote']));
  const merged = X.preview(a, back, { decisions: decision });
  const v = merged.result.behavior;
  assert(!merged.problems.length);
  assert.equal(B.pending(v).length, 0);
  assert(B.find(v.behaviorPlans, p.id).baseId);
  assert.equal(B.find(v.states, n.id).name, n.name);
  const flat = emit(a, p.id, { independent: true });
  assert(!flat.behaviorPlans[0].baseRef);
  assert.equal(B.pending(X.preview(blank(), flat).result.behavior).length, 0);
  const collision = structuredClone(back);
  collision.behaviorBindings.push({ ...collision.behaviorBindings[0], id: 'collision', primary: true });
  assert.throws(() => X.preview(blank(), collision), /默认方案/);
  assert.deepEqual(s.behavior, d);
  console.log(
    'PASS external parent and override identity, edits while disconnected, stable default conflict, independent copy'
  );
}
{
  const s = X.preview(blank(), B.testSample()).result,
    d = s.behavior;
  const before = structuredClone(s);
  const send = (scope, id, opt) => X.exportData(s, 'behavior', { scope, ids: [id], ...opt });
  const plan = d.behaviorPlans[0];
  const graph = d.machines.find((a) => a.kind === 'tree');
  const sub = send('machines', graph.id, { omitCalls: true });
  const part = X.preview(blank(), sub).result;
  assert.equal(sub.machines.length, 1);
  assert(sub.behaviorNodes.some((a) => a.chartRef));
  assert(sub.behaviorArgs.some((a) => a.portRef));
  assert(B.pending(part.behavior).some((a) => a.hint === 'portRef'));
  const merged = X.preview(part, send('behaviorPlans', plan.id));
  assert.deepEqual(merged.problems, []);
  assert.equal(B.pending(merged.result.behavior).length, 0);
  P.normalize(merged.result);
  const limited = send('behaviorPlans', plan.id, { excludeCases: [d.behaviorCases[0].id] });
  assert.equal(limited.behaviorPartial, true);
  assert(!X.canReplace(limited));
  for (const invalid of [{ scope: 'all' }, { scope: 'machines' }, { mode: 'delta' }, { behaviorPartial: false }])
    assert.throws(() => X.preview(s, { ...limited, ...invalid }), /局部方案/);
  assert.throws(() => X.preview(s, limited, { mode: 'replace' }), /不支持替换/);
  assert.equal(limited.behaviorCases.length, d.behaviorCases.length - 1);
  assert.equal(limited.behaviorExperiments.length, 0);
  const applied = X.preview(s, limited);
  assert.equal(applied.changed, false);
  assert.deepEqual(s, before);
  console.log('PASS subchart calls, port references, case omission and replacement protection');
}
{
  const s = X.preview(blank(), B.testSample()).result,
    d = s.behavior;
  const errors = new Map();
  let n = 0;
  for (const [scope, ids] of [
    ['selection', B.selectionKeys(d)],
    ['machines', d.machines.map((x) => x.id)],
    ['behaviorInputs', d.behaviorInputs.map((x) => x.id)],
    ['behaviorPlans', d.behaviorPlans.map((a) => a.id)]
  ]) {
    for (const id of ids)
      for (const only of [false, true]) {
        const opt = { scope, ids: [id], omitCalls: only, omitParents: only };
        try {
          const f = X.exportData(s, 'behavior', opt),
            c = X.preview(blank(), f);
          P.normalize(c.result);
          const again = X.preview(c.result, f);
          if (again.changed)
            throw Error(
              'duplicate ' +
                again.problems[0] +
                ' ' +
                again.changes.filter((a) => a.action !== '复用').map((a) => a.k)
            );
          n++;
        } catch (e) {
          const k = scope + ' /' + only + ' ' + e.message.replaceAll(/[a-f0-9]{8}-[a-f0-9-]+/g, '#');
          errors.set(k, (errors.get(k) || 0) + 1);
        }
      }
  }
  assert.deepEqual([...errors], []);
  assert(n >= 232);
  console.log('PASS', n, 'individual scope and dependency combinations in the verification example');
}
