'use strict';
const { X, blank, assert, ship, L } = require('./support/level-model.cjs'),
  E = window.EC;
const empty = ship(),
  s = X.commitData(empty, X.preview(empty, E.searchSample())),
  d = s.economy;
const spec = { ...d.ecBatches[0], runs: 12, rounds: 5, seed: 'selected' };
spec.notes = '研讨会中不公开';
d.ecScenarios[0].notes = '方案备注机密';
s.items[0].notes = '原画来源';
const data = E.experiments(s, spec),
  pack = E.analysisMaterial(s, spec, data.rows);
assert.equal(pack.summary.valid, 12);
assert.deepEqual(pack.metrics.profit, E.estimate(data.rows, 'profit'));
assert.equal(pack.terms.seed, spec.seed);
assert.equal(pack.statement.count, 12);
assert(!pack.samples && !pack.checks);
assert(pack.representatives.low && pack.representatives.high);
assert.deepEqual(pack.summary, data.summary);
const rich = E.analysisMaterial(s, spec, data.rows, { samples: '2, 4,4', detail: true, checks: true });
assert.deepEqual(
  rich.samples.map((a) => a.sample),
  [2, 4]
);
assert.deepEqual(rich.samples[0].events, E.campaign(s, spec.scenarioId, E.experimentOptions(spec, 2)).events);
assert(rich.samples[0].seed);
assert(rich.checks.length);
for (const term of ['研讨会中不公开', '方案备注机密', '原画来源', 'levelDesign', 'snapshots'])
  assert(!JSON.stringify(rich).includes(term), term);
assert.throws(() => E.analysisMaterial(s, spec, data.rows, { detail: true }), /选择/);
assert.throws(() => E.analysisMaterial(s, spec, data.rows, { samples: '18' }), /18/);
assert.throws(
  () => E.analysisMaterial(s, { ...spec, seed: 'changed' }, data.rows, { samples: '2,4,8', detail: true }),
  /复算/
);
const origin = { name: '检查', kind: 'review', brief: '只分析', batchId: spec.id };
const task = E.createAITask(s, origin);
const result = E.withMaterial(task, pack);
assert(!task.attachments.length);
assert.equal(result.attachments[0].terms.seed, 'selected');
assert.equal(E.taskMaterial(result).response, undefined);
assert(E.taskSize(result) > E.taskSize(task));
assert.throws(() => E.withMaterial(task, { type: 'fake', check: 'passed' }), /资料/);
console.log(
  'PASS compact summary by default, explicit checks, two reproducible journals, preflight and attachment scope'
);
{
  const level = s,
    ld = level.levelDesign,
    test = ld.cases[0],
    run = L.consume(L.simulate(level, test, test.seeds[0])).run;
  ld.runs.push(run);
  const a = d.ecScenarios.find((a) => a.id === spec.scenarioId),
    r = d.ecRules.find((x) => x.modelId === a.targetModelId);
  a.routeRunId = run.id;
  d.ecRoutes.push({ id: 'duration', scenarioId: a.id, metric: 'duration', ruleId: r.id });
  const scoped = E.createAITask(s, origin);
  assert.equal(E.taskMaterial(scoped).inputs[0].values[0].value, run.result.time);
  assert(!JSON.stringify(E.taskMaterial(scoped)).includes('levelDesign'));
  run.result.time += 10;
  assert(E.changedInputs(s, scoped).some((x) => x.id === a.id));
  console.log('PASS route changes invalidate earlier results, only mapped readings enter the material');
}
{
  const model = d.ecModels.find(
    (r) => r.id === d.ecScenarios.find((r) => r.id === spec.scenarioId).targetModelId
  );
  const level = s.levelDesign.levels[0];
  const edit = E.createAITask(s, {
    ...origin,
    kind: 'tune',
    write: [{ k: 'ecModels', id: model.id, field: 'scaleLevelId' }]
  });
  const hidden = E.previewProposal(s, edit, {
    ...E.taskMaterial(edit).response,
    ecModels: [{ id: model.id, scaleLevelId: level.id }]
  });
  assert(!hidden.allowed);
  assert.match(hidden.issues.join(' '), /未选入|不可读/);
  model.scaleLevelId = level.id;
  const task = E.createAITask(s, origin);
  level.meters = (level.meters ?? 1) * 2;
  assert(E.changedInputs(s, task).some((r) => r.id === model.id));
  console.log(
    'PASS hidden contextual references are inaccessible and changes in a selected level scale require new evidence'
  );
}
