const { setup, P, X, Projects, blank, assert } = require('./support/progression-walk.cjs');
const clone = structuredClone;
{
  const { s, a, find, take, start, put, path, resource, level, facts, reject, balance } = setup();
  const before = clone(s),
    w = start('factory'),
    get = find('growthItems', 'get');
  const q = P.quote(a, w.state, get);
  assert(q.state && !q.payable);
  assert.equal(P.walkStatus(a, get, q).text, '资源不足');
  assert.equal(q.paths[0].costs[0].missing, 2);
  assert.match(P.explain(a, q, q.paths[0]), /8\/10.*还差 2块/);
  reject(w, { kind: 'take', targetId: path('make') }, /还差 2/);
  put(w, 'scrap', 2, 'add');
  assert(w.log.at(-1).manual);
  const mark = P.markWalk(w, '补足材料'),
    beforeTake = clone(w.state);
  const preview = P.propose(
    a,
    w.state,
    { kind: 'take', targetId: path('make') },
    { frames: true, captureStates: true }
  );
  assert.deepEqual(w.state, beforeTake);
  assert(preview.confirmation);
  assert.equal(preview.frames.length, preview.events.length);
  const paid = preview.frames.find((r) => r.event.type === 'payment');
  assert.equal(paid.state.book.balances[resource('scrap')], 0);
  assert.equal(paid.state.book.levels['@global'][get.id], undefined);
  P.commitWalk(w, preview);
  assert.equal(balance(w, 'scrap'), 0);
  assert.equal(level(w, 'get'), 1);
  assert.equal(facts(w).holdings[resource('cutter')], 1);
  assert.equal(level(w, 'hold'), 1);
  assert(preview.events.some((v) => v.type === 'auto'));
  assert(preview.events.some((v) => v.text.includes('通行须在关卡中验证')));
  const post = P.markWalk(w, '已制造');
  P.restoreWalk(w, mark);
  assert.deepEqual(w.state, beforeTake);
  put(w, 'gold', 70);
  assert.equal(balance(w, 'gold'), 70);
  assert(!P.walkTo(w, 3));
  assert(P.restoreWalk(w, post));
  assert.deepEqual(w.state, preview.state);
  assert.equal(balance(w, 'gold'), 0);
  reject(w, { kind: 'take', targetId: path('rescue') }, /已达上限/);
  P.restartWalk(a, w);
  assert.equal(w.cursor, 0);
  assert.equal(balance(w, 'scrap'), 8);
  assert.equal(w.marks.length, 2);
  const other = start('quest');
  take(other, 'rescue');
  assert.equal(level(other, 'get'), 1);
  assert.equal(level(other, 'blueprint'), 0);
  assert.equal(level(other, 'hold'), 1);
  assert.equal(other.state.book.paid[0].paid.length, 0);
  assert.deepEqual(s, before);
}
console.log(
  'PASS eligibility, preview, payment frames, automatic exploration qualification, alternate branches and no design writes'
);
{
  const { a, start, take, apply, subject, item, level, put, facts, resource } = setup(),
    w = start('factory');
  const change = (id) => apply(w, { kind: 'switch', targetId: subject(id) });
  put(w, 'scrap', 100);
  take(w, 'improve');
  take(w, 'improve');
  assert.equal(level(w, 'tank'), 2);
  change('tank-b');
  assert.equal(level(w, 'tank'), 0);
  take(w, 'improve');
  assert.equal(level(w, 'tank'), 1);
  assert.equal(level(w, 'study'), 1);
  take(w, 'make');
  take(w, 'learn');
  assert.equal(level(w, 'skill'), 1);
  assert(facts(w).abilities[resource('cut')]);
  change('hui');
  assert.equal(level(w, 'skill'), 0);
  assert(!facts(w).abilities[resource('cut')]);
  assert.equal(level(w, 'get'), 1);
  change('lin');
  change('tank-a');
  assert.equal(level(w, 'tank'), 2);
  assert.equal(level(w, 'skill'), 1);
  const n = a.growthItems.get(item('tank'));
  assert.equal(P.walkStatus(a, n, P.quote(a, w.state, n)).text, '可升级 · 2 级');
}
console.log('PASS independent actors, abilities, equipment instances and shared technology');
{
  const env = setup((d) => {
    d.growthCosts = d.growthCosts.filter((r) => r.id !== 'survey-fee');
    for (const p of d.growthPaths) if (['survey', 'salvage'].includes(p.id)) p.mode = 'auto';
  });
  const { start, take, level } = env;
  const w = start('quest');
  take(w, 'rescue');
  const result = take(w, 'learn');
  assert(result.confirmation);
  assert.equal(result.choices.length, 2);
  assert(result.choices.every((r) => r.reason.includes('潜水专精')));
  assert.equal(level(w, 'salvage'), 0);
  assert.equal(level(w, 'survey'), 0);
  take(w, 'survey');
  assert.equal(level(w, 'survey'), 1);
  assert.equal(level(w, 'salvage'), 0);
}
{
  const { start, level, take, put, path, apply } = setup((d) => {
    d.growthPaths.find((r) => r.id === 'make').mode = 'auto';
    d.growthPaths.find((r) => r.id === 'research').mode = 'auto';
    d.growthItems[0].upgrade = 'repeat';
  });
  const w = start();
  assert.equal(level(w, 'study'), 1);
  assert.match(w.choices[0].reason, /循环/);
  take(w, 'draft');
  const result = put(w, 'scrap', 20);
  assert.equal(level(w, 'study'), 1);
  assert.equal(level(w, 'get'), 0);
  assert(result.choices.some((r) => r.reason.includes('支付')));
  apply(w, { kind: 'take', targetId: path('make') });
  assert.equal(level(w, 'get'), 1);
}
{
  const { a, start, reject, path } = setup((d) => {
    d.growthEffects.push({ id: 'loop', kind: 'raise', targetId: 'study', itemId: 'study', amount: 1 });
    d.growthItems[0].upgrade = 'unlimited';
  });
  const w = start();
  reject(w, { kind: 'take', targetId: path('research') }, /循环/);
  assert.equal(a.d.growthItems.length, 9);
}
console.log(
  'PASS simultaneous automatic conflict never chooses by list order, paid automatic route pauses, recursive effect rolls back'
);
{
  const { a, s, resource, level, apply, play } = setup(),
    w = play('sortie', 4);
  const before = clone(w.state);
  const r = P.archiveWalk(a, w, '撤离前');
  s.progression.growthRuns.push(r);
  assert.deepEqual(P.resumeWalk(a, r), JSON.parse(JSON.stringify(before)));
  const file = X.exportData(s, 'progression');
  assert(!X.preview(s, file).changed);
  const target = X.preview(blank(), JSON.parse(JSON.stringify(file))).result;
  P.validate(target);
  Projects.normalize(target);
  const b = P.index(target),
    other = b.d.growthRuns[0],
    next = P.resumeWalk(b, other);
  const id = [...b.items.values()].find((it) => it.title === '废金属').id;
  assert.notEqual(id, resource('scrap'));
  assert.equal(next.book.balances[id], 14);
  const death = P.propose(b, next, { kind: 'end', outcome: 'death' });
  assert(death.ok, death.reason);
  assert.equal(death.state.book.balances[id], 6);
  assert.equal(Object.values(P.facts(b, death.state).tracks)[0].total, 250);
  assert.equal(other.snapshots.at(-1).balances[resource('scrap')], 14);
  assert.deepEqual(r.state, before);
  assert.deepEqual(other.log, JSON.parse(JSON.stringify(r.log)));
  assert(!X.preview(target, file).changed);
  const bad = clone(r);
  bad.bindings.pop();
  assert.throws(() => P.validateRun(bad), /历史身份/);
  const independent = clone(s);
  independent.progression.growthRuns[0].state.book.balances[resource('scrap')] = -1;
  assert.throws(() => Projects.normalize(independent), /余额/);
  apply(w, { kind: 'end', outcome: 'success' });
  assert.deepEqual(r.state, before);
  assert.equal(level(w, 'get'), 0);
}
console.log('PASS frozen historical outcomes and remapped live state after cross-project import');
const sample = (k) => require('../docs/ai/examples/' + k + '.walk.progression.json');
assert.deepEqual(sample('minimal'), P.walkSample());
assert.deepEqual(sample('delta'), P.walkDelta());
{
  const local = X.preview(blank(), sample('minimal')).result;
  const a = P.index(local),
    w = P.newWalk(a, { planId: a.d.growthPlans[0].id });
  assert(P.applyWalk(a, w, a.d.growthSteps[0], { plan: true }).ok);
  assert.equal(w.position, 1);
  const { s, find } = setup();
  const patch = sample('delta');
  const next = X.preview(s, patch);
  assert.equal(next.problems.length, 0);
  assert(!X.preview(next.result, patch).changed);
  const amount = find('growthSeeds', 'eight');
  amount.amount = 7;
  const conflict = X.preview(s, patch);
  assert.equal(conflict.conflicts.length, 1);
  assert.throws(() => X.commitData(s, conflict), /确认/);
  const raw = clone(patch);
  raw.growthSettlements[0].amount = 101;
  assert.throws(() => X.preview(s, raw), /比例/);
  const noIntro = clone(local);
  delete noIntro.progression.growthRuns;
  assert.deepEqual(Projects.normalize(noIntro).progression.growthRuns, []);
}
console.log('PASS full/delta, missing optional collections, conflict protection and input validation');

{
  const { a, s, item, path, find } = setup((d) => {
    const r = d.growthEffects.find((v) => v.id === 'guild-award');
    r.policy = 'condition';
    r.requirePathId = 'draft';
  });
  const partial = X.exportData(s, 'progression', {
    scope: 'growthItems',
    ids: [item('salvage')],
    dependencies: 'references'
  });
  const imp = X.preview(blank(), partial);
  assert(imp.warnings.some((text) => text.includes('再次领取前置待解析')));
  const grant = imp.result.progression.growthEffects.find((r) => r.policy === 'condition');
  assert.equal(grant.pendingGate.name, '绘制图纸');
  const effects = P.walkRemoval(a, { growthEffects: new Set([find('growthEffects', 'guild-award').id]) });
  assert(effects.blockers.some((s) => s.includes('新赛季')));
  assert(P.walkRemoval(a, { growthPaths: new Set([path('draft')]) }).blockers.length);
  assert(
    P.walkRemoval(a, { growthPaths: new Set([path('make')]) }).pending.some((r) => r.k === 'growthSteps')
  );
  const lost = X.preview(s, { ...P.deltaSample(), growthCosts: [], delete: { growthPaths: ['make'] } });
  assert(lost.result.progression.growthSteps.find((r) => r.id === find('growthSteps', 'make').id).pending);
  const r = lost.result.progression.growthSteps.find((r) => r.pending);
  assert.equal(r.pending.name, '自行制造');
  assert(!P.propose(P.index(lost.result), P.walkInitial(P.index(lost.result)), r).ok);
}
console.log(
  'PASS deleting a path preserves a blocked step and partial imports keep unsupplied re-grant prerequisites pending'
);
