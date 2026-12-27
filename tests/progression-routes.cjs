const { setup, P, X, blank, assert } = require('./support/progression-walk.cjs');
function example(options = {}) {
  const f = {
    ...P.minimal(),
    items: [
      { id: 'gold', title: '金币' },
      { id: 'ore', title: '海矿' }
    ],
    growthEffects: [{ id: 'gift', kind: 'resource', itemId: 'study', capsuleId: 'gold', amount: 80 }],
    growthCosts: [
      { id: 'pay', pathId: 'study', capsuleId: 'gold', amount: 100 },
      { id: 'second', pathId: 'plan', capsuleId: 'gold', amount: 15 }
    ],
    growthProfiles: [{ id: 'ready', name: '已备款' }],
    growthSeeds: [{ id: 'fund', profileId: 'ready', kind: 'balance', capsuleId: 'gold', amount: 100 }],
    ...options
  };
  const p = X.preview(blank(), f);
  assert.deepEqual(p.problems, []);
  const a = P.index(p.result),
    id = (key, k = 'growthItems') => p.result.exchange.links.find((v) => v.kind === k && v.key === key)?.id;
  const opt = { goals: [id('plan')], profileId: id('ready', 'growthProfiles') };
  return { s: p.result, a, opt, id, find: (v = {}) => P.findRoute(a, { ...opt, ...v }) };
}
{
  const { a, opt, find, id } = example(),
    gold = id('gold', 'items'),
    copy = structuredClone(a.d);
  const r = find();
  assert.equal(r.status, 'reachable');
  assert.equal(r.steps.length, 2);
  assert(r.optimal);
  const total = r.ledger.resources.find((x) => x.id === gold);
  assert.deepEqual([total.spent, total.earned, total.net, total.start, total.final], [115, 80, 35, 100, 65]);
  assert.deepEqual(
    total.rows.map((x) => x.balance),
    [0, 80, 65]
  );
  assert.match(total.rows[1].source, /工程/);
  const first = find({ goals: [id('study')] });
  assert.equal(first.ledger.resources[0].net, 20);
  assert.equal(first.ledger.resources[0].start, 100);
  const short = find({ profileId: '' });
  assert.equal(short.status, 'unreachable');
  assert.equal(short.gaps[0].missing, 100);
  assert.equal(short.optimal, false);
  assert.equal(find({ maxSteps: 1 }).status, 'unknown');
  assert.equal(find({ maxStates: 1 }).status, 'unknown');
  assert.equal(find({ maxMillis: 0 }).status, 'unknown');
  const job = P.routeSearch(a, opt);
  job.pause();
  job.step(500);
  assert.equal(job.result.visited, 0);
  job.resume();
  job.step(50, 1);
  job.cancel();
  assert(job.done);
  assert.equal(job.result.status, 'unknown');
  assert.match(job.result.reason, /取消/);
  assert.deepEqual(a.d, copy);
  const plan = P.asPlan(a, r, '研究路线');
  assert.equal(plan.steps.length, 2);
  assert.equal(plan.plan.profileId, opt.profileId);
}
{
  const { a, id, find } = example({
    growthCosts: [],
    growthEffects: [],
    growthConditions: [
      { id: 'a', pathId: 'study', targetId: 'plan' },
      { id: 'b', pathId: 'plan', targetId: 'study' }
    ]
  });
  assert.equal(find().status, 'unreachable');
  const audit = P.auditGrowth(a);
  assert.equal(audit.cycles[0].path[0], audit.cycles[0].path.at(-1));
  assert.equal(audit.cycles[0].path.length, 3);
  assert(audit.rows.some((r) => r.code === 'deadlock'));
  const st = P.walkInitial(a);
  st.book.levels['@global'] = { [id('study')]: 1 };
  assert(!P.auditGrowth(a, { state: st }).rows.some((r) => r.code === 'deadlock'));
  assert.equal(find({ state: st }).status, 'reachable');
  assert.equal(find({ state: st, manual: true }).status, 'unknown');
}
{
  const alt = {
    growthCosts: [],
    growthEffects: [],
    growthPaths: [
      { id: 'study', itemId: 'study' },
      { id: 'task', itemId: 'study', mode: 'external' }
    ],
    growthConditions: [
      { id: 'a', pathId: 'study', targetId: 'plan' },
      { id: 'b', pathId: 'plan', targetId: 'study' },
      { id: 'judge', pathId: 'task', kind: 'manual', key: '船长信任' }
    ]
  };
  const { find, a } = example(alt);
  assert(!P.auditGrowth(a).rows.some((r) => r.code === 'deadlock'));
  assert.equal(find().status, 'pending');
  const ok = example({
    ...alt,
    growthSeeds: [{ id: 'ok', profileId: 'ready', kind: 'manual', key: '船长信任', value: true }]
  });
  assert.equal(ok.find().status, 'reachable');
  assert.equal(ok.find().steps[0].targetId, ok.id('task', 'growthPaths'));
  alt.growthConditions.pop();
  alt.growthConditions.push({ id: 'lost', pathId: 'task', kind: 'item', targetId: 'removed' });
  const missing = example(alt);
  assert.equal(missing.find().status, 'unknown');
}
{
  const { a, profile, item, path, resource, find, plan, play } = setup();
  const go = (goal, extra = {}) =>
    P.findRoute(a, { goals: [item(goal)], profileId: profile('quest'), ...extra });
  const door = go('hold');
  assert.equal(door.status, 'reachable');
  assert.equal(door.steps.length, 1);
  assert.equal(door.steps[0].targetId, path('rescue'));
  assert(door.log.some((l) => l.events.some((r) => r.type === 'auto')));
  const short = go('get', { profileId: profile('factory') });
  assert.equal(short.status, 'pending');
  assert(short.gaps.some((g) => g.id === resource('scrap') && g.missing === 2));
  const blocked = go('survey', { goals: [item('survey'), item('salvage')] });
  assert.equal(blocked.status, 'unreachable');
  assert.match(blocked.reason, /潜水专精/);
  const survey = go('survey');
  assert.equal(survey.ledger.resources.find((r) => r.id === resource('point')).spent, 3);
  assert.equal(survey.status, 'reachable');
  assert(survey.steps.every((r) => r.kind === 'take'));
  const post = play('specialize');
  const stuck = go('survey', { state: post.state });
  assert.equal(stuck.status, 'unreachable');
  const change = go('survey', { state: post.state, ruleId: find('growthRespecs', 'normal').id });
  assert.equal(change.status, 'reachable');
  assert.equal(change.withoutRespec, 'unreachable');
  assert(change.steps.some((r) => ['swap', 'respec'].includes(r.kind)));
  const multi = go('get', { graphId: find('growthGraphs', 'skills').id, goals: [] });
  assert.equal(multi.targets.length, 3);
  assert(multi.targets.every((r) => r.status === 'reachable'));
  const growth = go('deep', {
    goals: [{ id: item('tank'), level: 3 }],
    profileId: profile('factory'),
    maxLevel: 2
  });
  assert.equal(growth.status, 'unknown');
  const walked = play('work');
  assert.equal(P.routeFromWalk(a, walked, { goals: [item('get')] }).status, 'unknown');
  assert.equal(P.routeFromWalk(a, post, { goals: [item('salvage')] }).status, 'reachable');
  assert.throws(() => P.asPlan(a, change, '起点不一致'), /起点/);
}
{
  const { find, id } = example({
    growthPaths: [
      { id: 'study', itemId: 'study' },
      { id: 'cheap', itemId: 'study' }
    ],
    growthCosts: [
      { id: 'gold', pathId: 'study', capsuleId: 'gold', amount: 90 },
      { id: 'a', pathId: 'cheap', capsuleId: 'gold', amount: 25 },
      { id: 'b', pathId: 'cheap', capsuleId: 'ore', amount: 5 }
    ],
    growthSeeds: [
      { id: 'g', profileId: 'ready', kind: 'balance', capsuleId: 'gold', amount: 100 },
      { id: 'o', profileId: 'ready', kind: 'balance', capsuleId: 'ore', amount: 10 }
    ]
  });
  const gold = id('gold', 'items'),
    ore = id('ore', 'items'),
    cheap = id('cheap', 'growthPaths');
  for (const by of ['spent', 'start', 'runs']) {
    const r = find({ by, resourceId: gold, income: 10 });
    assert.equal(r.steps[0].targetId, cheap);
    assert(r.optimal);
    if (by === 'runs') assert.equal(r.estimated, 3);
  }
  const weighted = find({ by: 'weighted', weights: { [gold]: 1, [ore]: 30 } });
  assert.equal(weighted.steps[0].targetId, id('study', 'growthPaths'));
  assert.equal(weighted.score, 90);
  assert.throws(() => find({ by: 'weighted', weights: { [gold]: 1 } }), /权重/);
  assert.equal(find({ by: 'start', resourceId: gold, first: true }).optimal, false);
  assert.equal(find({ by: 'start', resourceId: gold, first: true }).status, 'reachable');
  assert.equal(find({ by: 'runs', resourceId: gold, income: 10, maxRuns: 2 }).status, 'unknown');
}
console.log(
  'PASS route search, actual payments, refunds, alternate entrances, unknowns, goals, start requirement, explicit weights, assumptions and bounded proofs'
);
{
  const { find, id } = example({
    growthCosts: [{ id: 'pay', pathId: 'study', capsuleId: 'gold', amount: 10 }],
    growthEffects: [],
    growthConditions: [
      { id: 'g', pathId: 'study', kind: 'group', operator: 'any' },
      {
        id: 'low',
        pathId: 'study',
        parentId: 'g',
        kind: 'balance',
        capsuleId: 'gold',
        amount: 20,
        compare: 'lte'
      },
      { id: 'high', pathId: 'study', parentId: 'g', kind: 'balance', capsuleId: 'gold', amount: 80 },
      { id: 'gate', pathId: 'plan', kind: 'balance', capsuleId: 'gold', amount: 25 },
      { id: 'prior', pathId: 'plan', kind: 'item', targetId: 'study' }
    ]
  });
  const r = find({ by: 'start', resourceId: id('gold', 'items') });
  assert.equal(r.ledger.resources[0].start, 80);
  assert.equal(r.ledger.resources[0].spent, 10);
  assert.equal(r.ledger.resources[0].final, 90);
  console.log('PASS capital needs intersect payment order with alternative balance gates');
}
