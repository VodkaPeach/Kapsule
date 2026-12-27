const { setup, P, X, Projects, blank, assert } = require('./support/progression-walk.cjs');
function scene(opt = {}) {
  const file = { ...P.minimal(), ...opt },
    p = X.preview(blank(), file);
  assert.deepEqual(p.problems, []);
  const a = P.index(p.result),
    link = (k, key) => p.result.exchange.links.find((r) => r.kind === k && r.key === key)?.id;
  const item = (key) => link('growthItems', key),
    goal = item('plan');
  return {
    a,
    link,
    item,
    goal,
    s: p.result,
    check: () => P.auditGrowth(a),
    route: (x = {}) => P.findRoute(a, { goals: [goal], ...x })
  };
}
{
  const { a, goal, s, item, check, route } = scene({
    growthGraphs: [
      { id: 'one', name: '技能树' },
      { id: 'two', name: '装备科技树' }
    ],
    growthItems: [
      { id: 'study', name: '研究', graphId: 'one' },
      { id: 'plan', name: '深潜', graphId: 'two' }
    ],
    growthConditions: [
      { id: 'study', pathId: 'study', targetId: 'plan' },
      { id: 'plan', pathId: 'plan', targetId: 'study' }
    ],
    growthPaths: [
      { id: 'study', itemId: 'study', mode: 'auto' },
      { id: 'plan', itemId: 'plan', mode: 'auto' }
    ]
  });
  const report = check(),
    dead = report.rows.find((r) => r.code === 'deadlock');
  assert.equal(report.cycles.length, 1);
  assert.equal(report.automatic.length, 1);
  assert(dead.basis.includes('技能树 / 研究') && dead.basis.includes('装备科技树 / 深潜'));
  assert.equal(dead.severity, 'error');
  P.markReview(a.d, dead, 'ignored', '有意保留');
  assert.equal(check().rows.find((r) => r.code === 'deadlock').status, 'ignored');
  P.validate(s);
  const packet = X.exportData(s, 'progression', { scope: 'all' }),
    other = X.preview(blank(), packet).result;
  assert.equal(P.auditGrowth(P.index(other)).rows.find((r) => r.code === 'deadlock').status, 'ignored');
  a.d.growthConditions[0].amount = 2;
  assert.equal(check().rows.find((r) => r.code === 'deadlock').status, 'open');
  a.d.growthConditions[0].amount = 1;
  P.markReview(a.d, dead, 'confirmed');
  assert.equal(check().rows.find((r) => r.code === 'deadlock').status, 'confirmed');
  P.markReview(a.d, dead, 'open');
  assert.equal(a.d.growthReviews.length, 0);
  const q = P.walkInitial(a);
  q.book.levels['@global'] = { [item('study')]: 1 };
  assert.equal(route({ state: q }).status, 'reachable');
}
{
  const { check, route } = scene({
    growthItems: [
      { id: 'study', name: '基础' },
      { id: 'plan', name: '强化', upgrade: 'finite', maxLevel: 3 }
    ],
    growthTiers: [{ id: 'two', itemId: 'plan', level: 2, custom: ['conditions'] }],
    growthConditions: [{ id: 'prior', pathId: 'plan', targetId: 'plan', at: 2, amount: 1 }]
  });
  assert(!check().cycles.length);
  assert.equal(route().status, 'reachable');
}
{
  const { route, check } = scene({
    growthConditions: [
      { id: 'g', kind: 'group', operator: 'any', pathId: 'plan' },
      { id: 'locked', pathId: 'plan', targetId: 'study', parentId: 'g' },
      { id: 'trust', pathId: 'plan', kind: 'manual', key: '信任', parentId: 'g' },
      { id: 'back', pathId: 'study', targetId: 'plan' }
    ]
  });
  assert(!check().rows.some((r) => r.code === 'deadlock'));
  assert.equal(route().status, 'pending');
}
{
  const { check, route } = scene({
    growthConditions: [
      { id: 'a', pathId: 'plan', kind: 'number', key: '身份', value: 4 },
      { id: 'b', pathId: 'plan', kind: 'number', key: '身份', compare: 'lt', value: 4 },
      { id: 'c', pathId: 'plan', kind: 'group', operator: 'atLeast', amount: 2 },
      { id: 'd', pathId: 'plan', kind: 'item', parentId: 'c', targetId: 'study' }
    ]
  });
  assert(check().rows.some((r) => r.code === 'count'));
  assert(check().rows.some((r) => r.code === 'contradiction'));
  assert.equal(route().status, 'unreachable');
}
{
  const { a, route, goal, item, link } = scene({
    items: [{ id: 'pts', title: '技能点' }],
    growthCosts: [{ id: 'pay', pathId: 'plan', capsuleId: 'pts', amount: 15 }],
    growthEffects: [{ id: 'gift', itemId: 'study', kind: 'resource', capsuleId: 'pts', amount: 12 }]
  });
  const first = route();
  assert.equal(first.status, 'unreachable');
  assert.equal(first.gaps[0].missing, 3);
  a.d.growthEffects[0].amount = 15;
  const result = route();
  assert.equal(result.status, 'reachable');
  assert.equal(result.ledger.resources[0].start, 0);
  assert.equal(result.ledger.resources[0].spent, 15);
  assert.equal(result.ledger.resources[0].net, 0);
}
{
  const { a, route, goal, item, link } = scene({
    growthConditions: [],
    growthEffects: [{ id: 'gift', itemId: 'study', kind: 'raise', targetId: 'plan', amount: 1 }]
  });
  assert.equal(route({ prefer: item('study') }).steps[0].targetId, link('growthPaths', 'study'));
  assert.equal(route({ avoid: item('study') }).steps[0].targetId, link('growthPaths', 'plan'));
}
{
  const { a, route, link } = scene({
    growthTracks: [{ id: 'xp', name: '轨道', amount: 100 }],
    growthConditions: [{ id: 'ready', pathId: 'plan', kind: 'rank', amount: 3, targetId: 'xp' }],
    growthPlans: [{ id: 'practice', name: '训练' }],
    growthSteps: [
      { id: 'leave', planId: 'practice', kind: 'start' },
      { id: 'gain', planId: 'practice', kind: 'gainXp', targetId: 'xp', amount: 100 },
      { id: 'end', planId: 'practice', kind: 'end', outcome: 'success' }
    ]
  });
  const opt = { roundPlanId: link('growthPlans', 'practice'), maxRuns: 3 };
  const result = route(opt);
  assert.equal(result.status, 'reachable', result.reason);
  assert.equal(result.state.run, 2);
  const saved = P.asPlan(a, result, '两局训练');
  assert.equal(saved.steps.length, 7);
  assert(saved.steps.every((t) => t.planId === saved.plan.id));
  assert.equal(route({ ...opt, maxRuns: 1 }).status, 'unknown');
}
{
  const { a, d, s, find, path, profile } = setup();
  const sample = (kind) => require('../docs/ai/examples/' + kind + '.case.progression.json');
  assert.deepEqual(sample('minimal'), P.caseSample());
  assert.deepEqual(sample('delta'), P.caseDelta());
  const minimal = X.preview(blank(), sample('minimal'));
  assert.equal(P.batchCases(P.index(minimal.result)).run().passed, 1);
  const delta = sample('delta'),
    pending = X.preview(s, delta);
  assert.equal(pending.conflicts.length, 1);
  assert.match(pending.conflicts[0].label, /也用于/);
  const accepted = X.preview(s, delta, { decisions: { [pending.conflicts[0].t]: 'remote' } });
  assert(!X.preview(accepted.result, delta).changed);
  const edited = find('growthChecks', 'left');
  edited.compare = 'lt';
  const conflict = X.preview(s, delta);
  const targetField = X.token(X.token('growthChecks', 'left'), 'compare');
  const mismatch = conflict.conflicts.find((v) => v.t === targetField);
  assert.match(mismatch.label, /成长预期.*比较/);
  assert.equal(mismatch.before, 'lt');
  assert.equal(mismatch.after, 'gte');
  assert.throws(() => X.commitData(s, conflict), /确认/);
  const partial = { ...P.deltaSample(), growthCosts: [], delete: { growthPaths: ['rescue'] } };
  const lost = X.preview(s, partial);
  assert(!lost.problems.length);
  const target = P.index(lost.result);
  assert(target.d.growthChecks.some((r) => r.pendingPath));
  assert.equal(
    P.batchCases(target, { caseId: find('growthCases', 'entrance').id }).run().rows[0].status,
    'unknown'
  );
  const old = structuredClone(s);
  delete old.progression.growthReviews;
  assert.deepEqual(Projects.normalize(old).progression.growthReviews, []);
  const bad = structuredClone(s);
  bad.progression.growthChecks[0].step = -2;
  assert.throws(() => P.validate(bad), /预期/);
}
console.log(
  'PASS cross-graph cycle evidence, restored review, changed basis, repeated tiers, impossible conditions, exact budget, round limits, route preferences and exchange'
);
