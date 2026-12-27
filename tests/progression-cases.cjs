const { setup, P, X, Projects, blank, assert } = require('./support/progression-walk.cjs');
{
  const { a, d, s, find, item, profile, play, resource, plan } = setup();
  const first = P.archiveWalk(a, play('work'), '打捞甲'),
    next = P.archiveWalk(a, play('specialize'), '打捞乙'),
    sortie = P.archiveWalk(a, play('sortie'), '打捞丙');
  d.growthRuns.push(first, next, sortie);
  const then = P.runSummary(a, first),
    now = P.runSummary(a, next),
    end = P.runSummary(a, sortie);
  assert.deepEqual(then.manual, [1]);
  assert.equal(then.resources.find((v) => v.name === '废金属').spent, 10);
  assert.equal(now.abilities.join(''), '水下切割');
  assert.equal(now.attributes.find((r) => r.key === '承压深度').values.at(-1), 110);
  assert.equal(now.timing.find((r) => r.name === '开放货舱探索').step, 1);
  assert.equal(end.runs, 1);
  const scrap = end.resources.find((r) => r.name === '废金属');
  assert.deepEqual([scrap.earned, scrap.spent, scrap.final], [8, 4, 14]);
  for (const record of d.growthRuns) {
    const draft = P.caseFromRun(a, record, {
      name: record.name + '回放',
      category: '自动生成',
      graphId: d.growthGraphs[0].id
    });
    d.growthPlans.push(draft.plan);
    d.growthSteps.push(...draft.steps);
    d.growthCases.push(draft.test);
    d.growthChecks.push(...draft.checks);
    assert(draft.checks.length >= draft.steps.length);
  }
  P.validate(s);
  const live = P.index(s);
  const r = P.batchCases(live, { category: '自动生成' }).run();
  assert.equal(r.passed, 3, JSON.stringify(r.rows));
  assert(r.rows.every((x) => x.status === 'pass'));
  const single = P.batchCases(live, { caseId: d.growthCases.at(-2).id }).run();
  assert.equal(single.total, 1);
  const out = X.exportData(s, 'progression', { scope: 'all' }),
    other = X.preview(blank(), out);
  assert.deepEqual(other.problems, []);
  assert(!X.preview(other.result, out).changed);
  const imported = P.index(Projects.normalize(JSON.parse(JSON.stringify(other.result))));
  assert.equal(P.batchCases(imported, { category: '自动生成' }).run().passed, 3);
  const gift = find('growthCosts', 'metal');
  gift.amount = 12;
  const failed = P.batchCases(live, { category: '自动生成' }).run();
  assert.equal(failed.passed, 2);
  const err = failed.rows[0];
  assert.equal(err.status, 'fail');
  assert.equal(err.step, 2);
  assert.match(err.reason, /还差 2/);
  assert.match(err.expected, /自行制造/);
  assert.deepEqual(then, P.runSummary(live, first));
  assert.equal(first.state.book.balances[resource('scrap')], 0);
  gift.amount = 10;
  const again = P.batchCases(live, { retry: failed.rows.filter((t) => t.status === 'fail') }).run();
  assert.equal(again.total, 1);
  assert.equal(again.passed, 1);
  const row = d.growthCases.at(-3);
  row.runId = '';
  row.profileIds = [profile('factory'), profile('quest')];
  const batch = P.batchCases(live, { caseId: row.id }).run();
  assert.equal(batch.total, 2);
  assert.equal(batch.passed, 1);
  assert.equal(batch.rows[1].step, 1);
  assert.equal(P.batchCases(live, { retry: [batch.rows[1]] }).run().total, 1);
  assert(P.walkRemoval(live, { growthPlans: new Set([row.planId]) }).blockers.length);
}
{
  const { d, s, profile, plan, track, item, path, resource, find } = setup();
  const add = (name, program, checks) => {
    const test = P.create('growthCases', {
      name,
      category: '专精回归',
      graphId: d.growthGraphs[1].id,
      planId: program ? plan(program) : '',
      profileIds: program ? [] : [profile('quest')]
    });
    d.growthCases.push(test);
    for (const row of checks) d.growthChecks.push(P.create('growthChecks', { caseId: test.id, ...row }));
    return test;
  };
  const gift = find('growthEffects', 'guild-award').id;
  const one = add('专精改选', 'specialize', [
    { kind: 'obtained', step: 1, targetId: item('hold'), value: true },
    { kind: 'level', step: 3, targetId: item('survey') },
    { kind: 'level', targetId: item('survey'), value: 0 },
    { kind: 'rewards', targetId: gift },
    { kind: 'limit', targetId: find('growthLimits', 'speciality').id },
    { kind: 'ability', capsuleId: resource('cut'), value: true },
    { kind: 'path', targetId: path('survey') },
    { kind: 'blocked', targetId: item('survey'), value: true },
    { kind: 'attribute', key: '承压深度', value: 110 }
  ]);
  add('潜水员升级', 'sortie', [
    { kind: 'rank', targetId: track('diver'), value: 3 },
    { kind: 'xp', targetId: track('diver'), value: 310 },
    { kind: 'balance', capsuleId: resource('scrap'), value: 14 },
    { kind: 'outcome', outcome: 'success' },
    { kind: 'runs' },
    { kind: 'trackRewards', targetId: track('diver') }
  ]);
  add('不改方案', '', [
    { kind: 'route', targetId: item('hold'), value: true, pathId: path('rescue') },
    { kind: 'route', targetId: item('salvage'), value: true }
  ]);
  P.validate(s);
  const a = P.index(s);
  const result = P.batchCases(a, { category: '专精回归' }).run();
  assert.equal(result.passed, 3, JSON.stringify(result.rows));
  const snap = a.checks(one.id)[0];
  snap.value = false;
  const mismatch = P.batchCases(a, { caseId: one.id }).run().rows[0];
  assert.equal(mismatch.status, 'fail');
  assert.equal(mismatch.step, 1);
  assert.equal(mismatch.expected, false);
  assert.equal(mismatch.actual, true);
  snap.value = true;
  const before = structuredClone(s);
  const job = P.batchCases(a, { graphId: one.graphId });
  job.pause();
  job.step();
  assert(!job.result.completed);
  job.resume();
  job.step(10, 1);
  job.cancel();
  assert(job.done);
  assert.equal(job.result.rows.length, job.result.total);
  assert(job.result.rows.some((t) => t.status === 'unknown'));
  assert.deepEqual(s, before);
}
{
  const { s, d, profile, item } = setup();
  const insert = (i, profileId) => {
    const test = P.create('growthCases', { name: '档案 ' + i, category: '压力', profileIds: [profileId] });
    d.growthCases.push(test);
    d.growthChecks.push(
      P.create('growthChecks', { caseId: test.id, kind: 'route', targetId: item('get'), value: true })
    );
  };
  for (let i = 1; i <= 150; i++) insert(i, profile('quest'));
  insert(151, profile('factory'));
  const a = P.index(s),
    start = performance.now(),
    all = P.batchCases(a, { category: '压力' }).run();
  assert.equal(all.completed, 151);
  assert.equal(all.passed, 150);
  assert.equal(all.rows[150].status, 'pending');
  const timeout = P.batchCases(a, { category: '压力', route: { maxMillis: 0 } }).run();
  assert(timeout.rows.every((r) => r.status === 'unknown'));
  console.log(
    'PASS 151 case variants, 150 proven paths and one pending in',
    Math.ceil(performance.now() - start),
    'ms'
  );
}
console.log(
  'PASS historical comparison, case conversion and exact replay, assertions, remapping, retry subsets, cancellation and missing evidence'
);
