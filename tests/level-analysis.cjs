const { assert, L, X, P, blank, ship } = require('./support/level-model.cjs');
const close = (n, v, eps = 1e-6) => assert(Math.abs(n - v) < eps, n + ' ≠ ' + v);
const check = (s, opts) => L.consume(L.levelChecks(L.scene(s), opts));
const codes = (s) => new Set(check(s).map((i) => i.code));
const run = (s, t, seed = t.seeds[0]) => L.consume(L.simulate(s, t, seed));
{
  const s = ship(),
    d = s.levelDesign;
  const rows = L.consume(L.runCases(s, d.cases));
  assert.deepEqual(
    rows.map((r) => r.status),
    ['pass', 'pass', 'fail']
  );
  const [a, b, c] = rows.map((r) => r.run);
  close(a.result.time, 35.13059158);
  close(a.result.resources[0].value, 84.86940842);
  close(c.result.time, 27.22294368);
  close(c.result.exposure, 3.9);
  assert.notEqual(a.result.exposure, b.result.exposure);
  close(a.result.moving + a.result.waiting + a.result.interacting + a.result.transit, a.result.time);
  assert.deepEqual(
    a.result.passages.map((r) => r.count),
    [1, 2, 1, 0, 0]
  );
  assert(a.result.repeats > 0);
  assert.equal(a.result.danger, null);
  assert(a.result.safe > 0 && a.result.interactions === 2);
  assert(L.rhythm(a).some((e) => e.interactions > 0 && e.speed === 0));
  const last = L.beatTimes(a).at(-1);
  close(last.at, a.result.time);
  d.runs.push(c);
  const before = JSON.stringify(c);
  d.journeys[0].steps.unshift({ id: 'pause', type: 'wait', seconds: 2 });
  const after = run(s, d.cases[1]);
  assert.equal(after.status, 'pass');
  close(after.run.result.exposure, 0.1);
  assert.equal(JSON.stringify(d.runs[0]), before);
  const replay = new L.Walk(s, { playerId: c.model.id, journey: c.journey, seed: c.seed });
  for (const { action } of c.inputs) replay.perform(action);
  assert.deepEqual(L.report(replay), c.result);
  replay.restore(replay.frames.findIndex((a) => a.q.pc === 6));
  const prefix = L.recordRun(replay);
  assert.equal(prefix.result.items.length, 0);
  assert.equal(prefix.result.exited, false);
  assert(prefix.result.log.every((a) => a.t <= prefix.result.time));
  assert(!prefix.result.log.some((a) => a.type === 'door'));
  assert(prefix.inputs.length < c.inputs.length);
  assert.equal(prefix.result.frames.length, replay.cursor + 1);
  const steps = L.caseFromRun(c, false);
  const again = run(s, steps);
  assert.equal(again.run.result.exited, false);
  assert.equal(again.status, 'fail');
  const risk = L.sightIntervals(
    [[], ['a'], ['a', 'b'], ['b', 'a'], [], [], ['b']].map((exposure, t) => ({ t, exposure })),
    true,
    (id) => id
  );
  assert.equal(risk.entries, 2);
  assert.equal(risk.safe, 2);
  assert.equal(risk.multi, 2);
  assert.equal(risk.exposure, 3);
  assert.equal(L.sightIntervals([], false, String).safe, null);
  console.log(
    'PASS live clock and seeded runs, two-second stealth window, immutable reports, exact replay and rewind prefix'
  );
}
{
  const s = ship(),
    d = s.levelDesign,
    [a, b] = d.cases;
  a.setup = [{ id: 'o', type: 'resource', key: '氧气', value: 5 }];
  const low = run(s, a);
  assert.equal(low.status, 'fail');
  assert(!low.run.result.exited);
  assert(low.run.result.log.some((e) => e.type === 'empty'));
  const issues = codes(s);
  assert(issues.has('order') && issues.has('resource-low'));
  a.setup[0].value = 101;
  assert.equal(run(s, a).status, 'pass');
  a.expects.push({ id: 'm', type: 'manual', key: '确认道具可见性' });
  assert.equal(run(s, a).status, 'pending');
  const partial = L.consume(L.runCases(s, [a], { seeds: ['23'] }));
  assert.deepEqual(
    partial.map((a) => a.status),
    ['skipped', 'pending']
  );
  a.expects.pop();
  a.limit = 2;
  assert.equal(run(s, a).status, 'skipped');
  delete a.limit;
  a.expects.push({
    id: 'sp',
    type: 'spawn',
    ref: s.items.find((i) => i.title === '潜水员').id,
    value: 1,
    cmp: 'gte'
  });
  assert(codes(s).has('spawn-goal'));
  d.journeys[0].steps.unshift({ id: 'decision', type: 'custom', text: '遮住灯光' });
  const r = run(s, b);
  assert.equal(r.status, 'pending');
  assert(!r.checks.some((a) => a.status === 'pass'));
  const walk = new L.Walk(s, { playerId: b.playerId, journeyId: b.journeyId });
  walk.advance(1, { auto: true });
  walk.perform({ type: 'answer', value: true });
  walk.advance(90, { auto: true });
  const recorded = L.caseFromRun(L.recordRun(walk), false);
  assert.equal(run(s, recorded).status, 'pending');
  const free = new L.Walk(s, { playerId: b.playerId });
  free.perform({ type: 'wait', seconds: 2 });
  free.perform({ type: 'move', p: [10, 24] });
  const saved = L.caseFromRun(L.recordRun(free));
  saved.expects = [{ id: 'dist', type: 'distance', cmp: 'gte', value: 2 }];
  assert.equal(run(s, saved).status, 'pass');
  assert.deepEqual(run(s, saved).run.result, L.report(free));
  console.log(
    'PASS oxygen exhaustion and retry, skipped seeds, manual steps and assertions stay pending, missing random target and free controls'
  );
}
{
  const s = ship(),
    d = s.levelDesign;
  const gate = d.passages[0],
    itemId = d.triggers[0].responses[0].itemId;
  gate.initial = 'locked';
  const trigger = {
    id: 'unlock',
    name: '用遗物开门',
    levelId: gate.levelId,
    event: { type: 'interact', objectId: gate.doorId },
    condition: { op: 'item', itemId, value: 1, cmp: 'gte' },
    responses: [{ type: 'open', target: { kind: 'passage', ref: gate.id } }]
  };
  d.triggers.push(trigger);
  L.validate(s);
  const problem = check(s).find((a) => a.code === 'key-lock');
  assert(problem);
  assert.equal(problem.objectId, gate.doorId);
  const review = L.reviewFor(problem, 'confirm', '移到入口');
  d.reviews.push(review);
  assert.equal(problem.id, L.reviewId(review));
  L.validate(s);
  d.players[0].inventory = [{ itemId, count: 1 }];
  assert(!codes(s).has('key-lock'));
  delete d.players[0].inventory;
  d.passages.push({ ...gate, id: 'bypass', initial: 'open', doorId: '' });
  assert(!codes(s).has('key-lock'));
  d.passages.pop();
  trigger.condition = { op: 'any', args: [trigger.condition, { op: 'state', key: '备用', value: true }] };
  assert(!codes(s).has('key-lock'));
  trigger.condition = trigger.condition.args[0];
  const setup = [{ id: 'inv', type: 'item', ref: itemId, value: 1 }];
  const sc = L.scene(s),
    path = { openers: ['unlock'], start: [8, 24], end: [50, 18], playerId: d.players[0].id };
  assert(L.consume(L.findPath(sc, path)).unreachable);
  assert(L.consume(L.findPath(sc, { ...path, setup })).points.length > 1);
  assert.equal(gate.initial, 'locked');
  const alternate = structuredClone(s),
    [entry, bridge] = alternate.levelDesign.passages;
  entry.initial = 'open';
  bridge.initial = 'locked';
  alternate.levelDesign.triggers.at(-1).responses[0].target.ref = bridge.id;
  const other = codes(alternate);
  assert(other.has('key-bypass') && !other.has('key-lock'));
  const next = X.preview(blank(), X.exportData(s, 'level')).result;
  assert(check(next).some((a) => a.id === L.reviewId(next.levelDesign.reviews[0])));
  const copy = L.copyLevel(d, d.levels[0], '沉船副本');
  L.validate(s);
  const onCopy = (k) => d[k].find((a) => a.levelId === copy.id);
  assert.equal(onCopy('cases').journeyId, onCopy('journeys').id);
  assert.equal(
    onCopy('journeys').beats[1].triggerId,
    d.triggers.find((a) => a.levelId === copy.id && a.name === '警报封舱').id
  );
  assert(L.consume(L.levelChecks(L.scene(s, copy.id))).some((a) => a.id === L.reviewId(onCopy('reviews'))));
  L.clean(d, { players: new Set([d.players[0].id]) });
  L.validate(s);
  assert.equal(d.cases[0].enabled, false);
  assert.equal(d.reviews.length, 1);
  console.log(
    'PASS key behind own lock, inventory, alternate path and OR escape, review references through copy, import and removal'
  );
}
{
  const s = ship(),
    d = s.levelDesign;
  const [gate, bridge, engine, ladder] = d.passages;
  const door = d.objects.find((a) => a.id === gate.doorId);
  door.w = 0.3;
  door.h = 0.4;
  gate.oneWay = true;
  d.passages.splice(2, 2);
  const [pickup, alarm, leave] = d.triggers;
  leave.required = true;
  leave.enabled = false;
  pickup.responses = pickup.responses.filter((r) => r.type !== 'escape');
  alarm.once = false;
  alarm.responses.push(
    { type: 'emit', key: '警报' },
    { type: 'open', target: { kind: 'object', ref: gate.doorId } }
  );
  d.triggers.push({
    ...leave,
    id: 'required',
    name: '必达机关',
    enabled: true,
    responses: [{ type: 'goal', key: '已抵达' }]
  });
  const g = d.generators[0];
  const wall = d.objects.find((a) => a.kind === 'wall');
  Object.assign(g, {
    source: 'candidates',
    points: [L.xy(wall), [48, 17]],
    min: 2,
    max: 2,
    gap: 100,
    avoid: false,
    skipAreas: []
  });
  delete g.areaId;
  L.validate(s);
  const list = check(s),
    issues = new Set(list.map((a) => a.code));
  assert.deepEqual(
    new Set(list.map((i) => i.category)),
    new Set(['space', 'topology', 'rules', 'spawn', 'journey'])
  );
  for (const code of [
    'narrow',
    'isolated',
    'no-exit',
    'no-stairs',
    'unreachable',
    'no-return',
    'cycle',
    'required',
    'conflict',
    'spawn-blocked',
    'spawn-gap',
    'required-missed'
  ])
    assert(issues.has(code), code + ' ' + [...issues]);
  assert.deepEqual(L.ruleCycles([{ ...alarm, once: true }]), []);
  assert.equal(
    L.keyItems({ op: 'not', args: [{ op: 'item', itemId: 'key', cmp: 'eq', value: 0 }] }).has('key'),
    true
  );
  const it = L.levelChecks(L.scene(s));
  assert(!it.next().done);
  it.return();
  assert(it.next().done);
  console.log(
    'PASS five categories, directed reachability, missing exits and stairs, required event, recursion, conflicting writes and spawn gap'
  );
}
{
  const s = ship(),
    d = s.levelDesign,
    sc = L.scene(s);
  const t = d.cases[0],
    sample = run(s, t).run;
  d.runs.push(sample);
  d.versions.push(L.capture(s, sc.level.id, '取物前'));
  assert.equal(d.versions[0].saved.runs.length, 0);
  assert.equal(X.exportData(s, 'level').runs?.length || 0, 0);
  const file = JSON.parse(JSON.stringify(X.exportData(s, 'level', { history: true })));
  const fresh = X.preview(blank(), file).result;
  assert.deepEqual(fresh.levelDesign.runs[0].result, file.runs[0].result);
  assert.equal(fresh.levelDesign.runs[0].floors[0].live, fresh.levelDesign.floors[0].id);
  assert(!X.preview(fresh, file).changed);
  const converted = L.caseFromRun(fresh.levelDesign.runs[0]);
  assert.equal(converted.playerId, fresh.levelDesign.players[0].id);
  assert.equal(converted.journeyId, fresh.levelDesign.journeys[0].id);
  assert.equal(run(fresh, converted).status, 'pass');
  const malformed = structuredClone(file);
  malformed.runs[0].inputs[0] = { at: 0 };
  assert.throws(() => X.preview(blank(), malformed), /记录的操作/);
  const copy = L.copyLevel(d, d.levels[0], '第二艘船');
  assert(!d.runs.some((a) => a.levelId === copy.id));
  const restored = L.trial(fresh, (x) => L.materialize(x, fresh.levelDesign.versions[0]));
  assert.equal(restored.state.levelDesign.runs.length, 1);
  for (const k of ['runs', 'cases']) {
    const subset = X.exportData(s, 'level', { scope: k, ids: [d[k][0].id] });
    const part = X.preview(blank(), subset).result;
    assert.equal(part.levelDesign[k].length, 1);
    if (k === 'cases') {
      assert.equal(part.levelDesign.triggers.length, 4);
      const original = run(s, d[k][0]),
        replay = run(part, part.levelDesign.cases[0]);
      assert.equal(replay.status, 'pass');
      close(replay.run.result.time, original.run.result.time);
      close(replay.run.result.exposure, original.run.result.exposure);
      assert.deepEqual(replay.run.result.resources, original.run.result.resources);
    }
    assert(!X.preview(part, subset).changed);
  }
  const { minimal, delta } = L.specialExamples.analysis();
  const small = X.preview(blank(), minimal).result;
  assert.equal(run(small, small.levelDesign.cases[0]).status, 'pass');
  const patched = X.preview(s, delta).result;
  assert.deepEqual(patched.levelDesign.cases[0].seeds, ['7', '23', '41']);
  assert(!X.preview(patched, delta).changed);
  const conflict = ship();
  conflict.levelDesign.cases[0].seeds = ['21'];
  const plan = X.preview(conflict, delta);
  assert(plan.conflicts.length);
  assert.deepEqual(plan.result.levelDesign.cases[0].seeds, ['21']);
  const remove = { ...delta, cases: [], journeys: [], delete: { cases: ['rescue'] } };
  const deleted = X.preview(patched, remove);
  assert(deleted.changes.some((c) => c.action === '删除' && c.k === 'cases'));
  assert(!X.preview(deleted.result, remove).changed);
  assert.deepEqual(JSON.stringify(s.levelDesign.runs[0]), JSON.stringify(sample));
  const old = ship();
  for (const k of ['cases', 'runs', 'reviews']) delete old.levelDesign[k];
  assert.deepEqual(P.normalize(old).levelDesign.cases, []);
  const invalid = structuredClone(file);
  invalid.runs[0].result.frames[0].p = ['x', 0];
  assert.throws(() => X.preview(blank(), invalid), /轨迹/);
  const bad = structuredClone(minimal);
  bad.cases[0].expects[0].cmp = 'greater';
  assert.throws(() => X.preview(blank(), bad), /比较/);
  console.log(
    'PASS archived evidence survives level restore, v7 compatibility, history opt-in, full, partial and incremental cases, merge conflicts and deletion replay'
  );
}
