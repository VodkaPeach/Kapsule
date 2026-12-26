const { setup, P, assert } = require('./support/progression-walk.cjs');
{
  const { a, play, apply, reject, resource, track, balance, facts } = setup();
  const w = play('sortie', 4),
    before = structuredClone(w.state),
    mark = P.markWalk(w, '结局分支');
  for (const [outcome, xp, lv, points, metal] of [
    ['success', 310, 3, 1, 14],
    ['death', 250, 3, 1, 6],
    ['abandon', 230, 2, 0, 6],
    [a.d.growthOutcomes[0].id, 230, 2, 0, 8]
  ]) {
    const preview = P.propose(a, w.state, { kind: 'end', outcome });
    assert(preview.ok, preview.reason);
    assert.deepEqual(w.state, before);
    for (let i = 0; i < 3; i++) assert.deepEqual(P.propose(a, w.state, { kind: 'end', outcome }), preview);
    const result = apply(w, { kind: 'end', outcome });
    assert.equal(result.state.phase, 'camp');
    assert.equal(balance(w, 'scrap'), metal);
    assert.equal(balance(w, 'point'), points);
    assert.equal(facts(w).tracks[track('diver')].level, lv);
    assert.equal(facts(w).tracks[track('diver')].total, xp);
    const summary = result.events.filter((e) => e.id === resource('scrap'));
    assert(summary.some((e) => e.brought === 10 && e.remaining === 6));
    assert(summary.some((e) => e.source === 'spent' && e.amount === 4));
    assert(summary.some((e) => e.source === 'earned' && e.amount === 8));
    reject(w, { kind: 'end', outcome }, /已结算/);
    P.restoreWalk(w, mark);
    assert.deepEqual(w.state, before);
    assert.equal(w.position, 4);
  }
  apply(w, { kind: 'end', outcome: 'success' });
  apply(w, { kind: 'start', carry: [] });
  apply(w, { kind: 'gainXp', targetId: track('diver'), amount: 10 });
  apply(w, { kind: 'end', outcome: 'success' });
  assert.equal(w.state.run, 2);
  assert.equal(balance(w, 'point'), 1);
  assert.equal(balance(w, 'scrap'), 14);
  assert.equal(facts(w).tracks[track('diver')].total, 320);
  P.restoreWalk(w, mark);
  assert.deepEqual(w.state, before);
}
console.log(
  'PASS four outcome previews and insurance, XP recomputation, idempotence and exact rewind across consecutive runs'
);
{
  const { apply, put, a, resource, reject, start, balance, subject, item, take, level } = setup();
  const w = start('factory');
  put(w, 'scrap', 100);
  apply(w, { kind: 'holding', capsuleId: resource('oxygen'), amount: 5 });
  reject(
    w,
    { kind: 'start', carry: [{ kind: 'balance', capsuleId: resource('scrap'), amount: 101 }] },
    /库存/
  );
  apply(w, {
    kind: 'start',
    members: [subject('lin'), subject('tank-a')],
    carry: [
      { kind: 'balance', capsuleId: resource('scrap'), amount: 10 },
      { kind: 'holding', capsuleId: resource('oxygen'), amount: 2 }
    ]
  });
  assert.equal(balance(w, 'scrap'), 10);
  assert.equal(w.state.book.holdings[resource('oxygen')], 2);
  assert.equal(level(w, 'study'), 1);
  reject(w, { kind: 'switch', targetId: subject('tank-b') }, /参加/);
  reject(w, { kind: 'start' }, /尚未结束/);
  take(w, 'improve');
  assert.equal(level(w, 'tank'), 1);
  apply(w, { kind: 'event', key: '探索' });
  assert.equal(w.state.book.counters.探索, 1);
  apply(w, { kind: 'end', outcome: 'death' });
  assert.equal(balance(w, 'scrap'), 95);
  assert.equal(level(w, 'tank'), 0);
  assert.equal(w.state.book.holdings[resource('oxygen')], 5);
  assert.equal(w.state.book.counters.探索, undefined);
  assert.equal(w.state.book.paid.filter((r) => r.itemId === item('tank')).length, 0);
  assert.equal(a.d.growthSubjects.length, 4);
}
console.log(
  'PASS loadout quantity, retained stash, participation, temporary upgrades, named events and global inheritance'
);
{
  const { apply, start, take, put, balance, level, resource, facts } = setup((d) => {
    d.growthGraphs[0].retention = 'permanent';
    d.growthItems.find((n) => n.id === 'tank').retention = 'run';
    d.growthTracks[0].retention = 'settle';
    d.growthEffects.find((r) => r.id === 'tool').retention = 'run';
    d.growthRetentions.push({ id: 'gold', kind: 'balance', capsuleId: 'gold', retention: 'permanent' });
  });
  const w = start();
  put(w, 'scrap', 30);
  apply(w, { kind: 'start' });
  take(w, 'research');
  take(w, 'draft');
  take(w, 'improve');
  take(w, 'make');
  put(w, 'gold', 10);
  apply(w, { kind: 'end', outcome: 'death' });
  assert.equal(level(w, 'study'), 1);
  assert.equal(level(w, 'get'), 1);
  assert.equal(level(w, 'tank'), 0);
  assert.equal(balance(w, 'gold'), 10);
  assert(!facts(w).holdings[resource('cutter')]);
  assert.equal(balance(w, 'scrap'), 15);
}
{
  const { apply, start, put, balance } = setup((d) => {
    d.growthSettlements.push(
      { id: 'scrap', mode: 'fixed', target: 'balance', capsuleId: 'scrap', amount: 4, outcome: 'death' },
      {
        id: 'gold',
        mode: 'convert',
        target: 'balance',
        capsuleId: 'gold',
        effectId: 'guild-award',
        amount: 2,
        outcome: 'death'
      },
      {
        id: 'core',
        mode: 'effect',
        target: 'balance',
        capsuleId: 'core',
        effectId: 'guild-award',
        outcome: 'death'
      }
    );
  });
  const w = start();
  apply(w, { kind: 'start' });
  put(w, 'scrap', 3);
  put(w, 'scrap', 6, 'add');
  put(w, 'gold', 5);
  put(w, 'core', 2);
  apply(w, { kind: 'end', outcome: 'death' });
  assert.equal(balance(w, 'scrap'), 4);
  assert.equal(balance(w, 'point'), 12);
  assert.equal(balance(w, 'core'), 0);
  assert.equal(balance(w, 'gold'), 0);
}
console.log('PASS retention precedence, fixed cap, conversions and one-shot settlement effects');
{
  const { apply, start, put, balance, track, facts } = setup();
  for (const outcome of ['death', 'success', 'abandon']) {
    const w = start();
    apply(w, { kind: 'start' });
    apply(w, { kind: 'gainXp', targetId: track('diver'), amount: 260 });
    assert.equal(balance(w, 'point'), 2);
    put(w, 'point', 1, 'sub');
    apply(w, { kind: 'end', outcome });
    assert.equal(balance(w, 'point'), outcome === 'success' ? 1 : 0);
    assert.equal(facts(w).tracks[track('diver')].level, outcome === 'success' ? 3 : 1);
  }
}
console.log('PASS spending a temporary reward does not create a second award or an overdraft');

{
  const { start, apply, track, facts } = setup((d) => {
    d.growthSettlements.push({
      id: 'partial-base',
      target: 'track',
      targetId: 'base',
      outcome: 'death',
      mode: 'ratio',
      amount: 50
    });
  });
  const w = start();
  apply(w, { kind: 'start' });
  for (let i = 0; i < 2; i++) apply(w, { kind: 'advance', targetId: track('base'), amount: 1 });
  apply(w, { kind: 'end', outcome: 'death' });
  assert.equal(facts(w).tracks[track('base')].level, 2);
}
console.log('PASS two separately granted direct levels at 50% retain one whole level');
