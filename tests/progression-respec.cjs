const { setup, P, assert } = require('./support/progression-walk.cjs');
{
  const { a, find, play, level, balance, apply, item, take, resource, put, reject } = setup(),
    w = play('specialize', 3);
  const price = find('growthCosts', 'survey-fee');
  price.amount = 6;
  const r = { kind: 'respec', scope: 'item', targetId: item('survey') };
  const before = structuredClone(w.state);
  const out = apply(w, r);
  const refund = out.events.find((v) => v.type === 'refund');
  assert.equal(refund.original, 4);
  assert.equal(refund.basePaid, 2);
  assert.equal(refund.amount, 2);
  assert.equal(level(w, 'survey'), 0);
  assert.equal(balance(w, 'point'), 2);
  P.walkTo(w, w.cursor - 1);
  assert.deepEqual(w.state, before);
  find('growthCosts', 'survey-fee').amount = 4;
  const swap = { kind: 'swap', targetId: item('survey'), pathId: find('growthPaths', 'salvage').id };
  const cost = P.create('growthCosts', { pathId: swap.pathId, capsuleId: resource('point'), amount: 5 });
  a.d.growthCosts.push(cost);
  const trySwap = P.propose(P.index({ ...a.d, items: [...a.items.values()] }), w.state, swap);
  assert(!trySwap.ok);
  assert.match(trySwap.reason, /还差 3/);
  assert.deepEqual(trySwap.state, before);
  assert.deepEqual(w.state, before);
  a.d.growthCosts.pop();
  const done = apply(w, swap);
  assert.equal(level(w, 'salvage'), 1);
  assert.equal(level(w, 'survey'), 0);
  assert.equal(balance(w, 'point'), 4);
  assert(done.events.some((v) => v.type === 'release'));
  assert(done.events.some((v) => v.type === 'attribute' && v.id === '承压深度'));
  P.walkTo(w, w.cursor - 1);
  assert.deepEqual(w.state, before);
  assert.equal(w.position, 3);
  P.walkTo(w, w.cursor + 1);
  assert.equal(level(w, 'salvage'), 1);
  const rep = { kind: 'respec', scope: 'item', targetId: item('salvage') };
  apply(w, rep);
  take(w, 'salvage');
  assert.equal(balance(w, 'point'), 4);
  put(w, 'point', 0);
  reject(w, { kind: 'swap', targetId: item('salvage'), pathId: find('growthPaths', 'survey').id }, /还差 2/);
}
console.log(
  'PASS preserved receipts, discount survives repricing, atomic swap preview, release, refund, costs, attributes and single-step rollback'
);
{
  const { play, find, level, apply, item, reject, balance } = setup(),
    w = play('work');
  const r = { kind: 'respec', targetId: item('get') };
  reject(w, r, /沉船区域解锁.*开放货舱探索/);
  const out = apply(w, { ...r, ruleId: find('growthRespecs', 'linked').id });
  assert(out.events.some((v) => v.dependent && v.id === item('hold')));
  assert.equal(level(w, 'get'), 0);
  assert.equal(level(w, 'hold'), 0);
  assert.equal(balance(w, 'scrap'), 10);
}
{
  const { apply, item, play, level } = setup((d) => {
    d.growthConditions.find((r) => r.id === 'explore').parentId = 'or';
    d.growthConditions.push(
      { id: 'or', kind: 'group', operator: 'any', pathId: 'unlock' },
      { id: 'other', pathId: 'unlock', kind: 'item', targetId: 'study', parentId: 'or' }
    );
  });
  const w = play('work');
  apply(w, { kind: 'respec', targetId: item('get') });
  assert.equal(level(w, 'hold'), 1);
}
{
  const { apply, find, item, resource, start, take, put, level, balance, reject } = setup((d) => {
    d.growthRespecs.push(
      { id: 'deny', name: '不可退', gate: 'deny' },
      {
        id: 'keep',
        name: '保留下游',
        depend: 'keep',
        gate: 'fee',
        capsuleId: 'gold',
        fee: 2,
        refund: 'none'
      },
      {
        id: 'condition',
        name: '任务后',
        gate: 'require',
        requirePathId: 'rescue',
        depend: 'cascade',
        refund: 'fixed',
        amount: 3
      }
    );
    d.growthRefunds.push({ id: 'half', respecId: 'keep', capsuleId: 'scrap', refund: 'ratio', amount: 50 });
  });
  const w = start('factory');
  put(w, 'scrap', 20);
  take(w, 'make');
  const action = (key) => ({ kind: 'respec', targetId: item('get'), ruleId: find('growthRespecs', key).id });
  reject(w, action('deny'), /禁止/);
  reject(w, action('condition'), /触发条件/);
  reject(w, action('keep'), /金币不足/);
  put(w, 'gold', 3);
  const r = apply(w, action('keep'));
  assert.equal(level(w, 'hold'), 1);
  assert.equal(balance(w, 'scrap'), 15);
  assert.equal(balance(w, 'gold'), 1);
  assert(r.events.some((e) => e.type === 'fee' && e.id === resource('gold')));
  apply(w, { kind: 'quest', key: '救援任务', value: true });
  take(w, 'make');
  apply(w, action('condition'));
  assert.equal(balance(w, 'scrap'), 8);
  take(w, 'rescue');
  const out = apply(w, action('condition'));
  assert(!out.events.some((e) => e.type === 'refund'));
}
console.log(
  'PASS cross-graph downstream block, cascade, preserve, valid alternate prerequisite, denial, gates, separate fee and per-resource rates'
);
{
  for (const policy of ['first', 'each', 'run', 'condition']) {
    const { apply, start, level, item, balance, take, facts } = setup((d) => {
      const r = d.growthEffects.find((r) => r.id === 'guild-award');
      r.policy = policy;
      if (policy === 'condition') r.requirePathId = 'renown';
    });
    const w = start('quest');
    take(w, 'rescue');
    take(w, 'learn');
    take(w, 'salvage');
    assert.equal(balance(w, 'point'), 4);
    const reputation = (amount) => apply(w, { kind: 'attribute', key: '协会声望', amount });
    reputation(20);
    assert.equal(level(w, 'salvage'), 1);
    assert(!facts(w).attributes.打捞效率);
    const back = () => apply(w, { kind: 'respec', targetId: item('salvage') });
    back();
    take(w, 'salvage');
    assert.equal(balance(w, 'point'), policy === 'each' ? 6 : 4);
    reputation(70);
    assert.equal(facts(w).attributes.打捞效率, 10);
    back();
    take(w, 'salvage');
    assert.equal(balance(w, 'point'), policy === 'each' ? 8 : policy === 'condition' ? 6 : 4);
    apply(w, { kind: 'start' });
    back();
    take(w, 'salvage');
    assert.equal(balance(w, 'point'), { first: 4, each: 10, condition: 8, run: 6 }[policy]);
  }
}
console.log(
  'PASS activation suspension, reactivation and first, per-acquisition, per-run and guarded re-grants'
);
{
  const { apply, play, find, level, balance, take, put, subject, item, facts } = setup();
  const w = play('work'),
    targetId = find('growthResets', 'season').id;
  apply(w, { kind: 'reset', targetId });
  assert.equal(w.state.book.resets[targetId], 1);
  assert.equal(level(w, 'study'), 1);
  assert.equal(level(w, 'get'), 0);
  assert.equal(balance(w, 'point'), 4);
  take(w, 'draft');
  apply(w, { kind: 'reset', targetId });
  assert.equal(w.state.book.resets[targetId], 2);
  assert.equal(balance(w, 'point'), 5);
  put(w, 'scrap', 30);
  take(w, 'improve');
  take(w, 'improve');
  apply(w, { kind: 'respec', scope: 'level', targetId: item('tank') });
  assert.equal(level(w, 'tank'), 1);
  apply(w, { kind: 'respec', scope: 'object', targetId: subject('tank-a') });
  assert.equal(level(w, 'tank'), 0);
  assert.equal(facts(w).attributes.氧气储量, 60);
}
console.log(
  'PASS repeatable named resets with preserved items, conversion, one level and object-scoped respec'
);
