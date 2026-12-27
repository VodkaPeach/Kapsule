const { assert, X, P, blank, ship } = require('./support/level-model.cjs');
const B = window.SB;
const sample = B.advanced();
assert.deepEqual(sample, require('../docs/ai/examples/advanced.behavior.json'));
const get = (list, name) => list.find((r) => r.name === name);
const project = () => X.preview(blank(), sample).result;
{
  const s = ship(),
    d = s.behavior,
    fish = s.items.find((i) => i.title === '巡游鱼'),
    [a, b] = s.levelDesign.objects.filter((o) => o.capsuleId === fish.id);
  const p = B.plan(d, '水下'),
    i = B.input(d, p.id, '游速', 'number');
  fish.attrs.push({ key: '原始游速', value: '2.50', type: 'text' });
  Object.assign(i, { scope: 'attribute', attrKey: '原始游速', capsuleId: fish.id });
  B.bind(d, fish.id, p.id);
  a.attrs = { ...a.attrs, 原始游速: '7.20' };
  assert.equal(B.inputValues(s, p.id, a).values.get(i.id), 7.2);
  assert.equal(B.effective(s, b).values.get(i.id), 2.5);
  assert.equal(fish.attrs.at(-1).value, '2.50');
  assert.equal(B.inputValues(s, p.id, a).details.get(i.id).source, '实例覆盖');
  assert.equal(B.effective(s, a).values.get(i.id), 7.2);
  const frame = B.input(d, p.id, '调查', 'integer', 2);
  frame.scope = 'shared';
  const local = B.input(d, p.id, '次数', 'integer', 3);
  local.scope = 'local';
  const pub = B.input(d, p.id, '供电', 'flag', true);
  pub.scope = 'public';
  const env = B.inputValues(s, p.id, b, {
    shared: new Map([
      ['调查', 10],
      ['次数', 8]
    ]),
    public: new Map([['供电', false]])
  });
  assert.deepEqual([...env.values.values()], [2.5, 10, 3, false]);
  for (const [kind, raw, expected] of [
    ['integer', '4', 4],
    ['number', '4.2', 4.2],
    ['direction', '-6', -6],
    ['text', '02', '02'],
    ['enum', '甲', '甲'],
    ['point', '4，6', { x: 4, y: 6 }],
    ['objects', '01,02,01', ['01', '02']],
    ['object', '01', '01'],
    ['time', '0.1', 0.1],
    ['capsule', fish.id, fish.id],
    ['flag', '否', false]
  ]) {
    const input = B.input(d, p.id, kind, kind, expected);
    if (kind === 'enum') input.choices = '甲、乙';
    assert.deepEqual(B.parseData(input, raw), expected);
  }
  assert.throws(() => B.parseData({ kind: 'time' }, '-2'));
  assert.throws(() => B.parseData({ kind: 'integer' }, '2.2'));
  assert.throws(() => B.parseData({ kind: 'enum', choices: '一、二' }, '三'));
  const chart = B.scene(d, p.mainId);
  assert.match(B.operation(chart, { kind: 'set', value: 2, inputId: i.id }, env).error, /只读/);
  assert.equal(
    B.operation(chart, { kind: 'increase', expression: '[调查]+1', inputId: local.id }, env).value,
    14
  );
  assert.equal(B.operation(chart, { kind: 'decrease', amount: 1, inputId: local.id }, env).value, 2);
  assert.equal(B.operation(chart, { kind: 'clear', inputId: local.id }, env).value, 0);
  B.validate(s);
  P.normalize(s);
}
console.log('PASS same capsule, preserved source text and separate instance attrs, typed scopes and safe writes');
{
  const s = project(),
    d = s.behavior,
    p = d.behaviorPlans[0],
    sc = B.scene(d, p.mainId),
    r = B.begin(sc),
    event = get(sc.inputs, '听见异响');
  const step = B.tick(sc, r, { events: [event.id] });
  assert.equal(sc.stateMap.get(step.at).name, '调查');
  assert.equal(step.values.get(get(sc.inputs, '调查次数').id), 1);
  assert.equal(r.values.get(get(sc.inputs, '调查次数').id), 0);
  const rule = B.addConfig(d, 'behaviorConditions', p.id, '同时成立', { operator: 'all' });
  const test = (operator, fields, parentId = rule.id) =>
    B.addConfig(d, 'behaviorConditions', p.id, operator, { operator, parentId, ...fields });
  const value = B.input(d, p.id, '当前对象', 'object', 'fish1'),
    set = B.input(d, p.id, '名单', 'objects', ['fish1']);
  test('contains', { inputId: set.id, compareId: value.id });
  test('exists', { inputId: value.id });
  test('range', { inputId: get(sc.inputs, '游速').id, value: 0, high: 3 });
  test('time', { op: 'gte', value: 3 });
  test('space', { op: 'lt', value: 3 });
  test('state', { checkStateId: r.at });
  test('event', { eventId: event.id, field: '强度', op: 'gte', value: 2 });
  test('ref', { groupId: d.behaviorConditions[0].id });
  const any = test('any', {}),
    not = test('not', {}, any.id);
  test('expr', { expression: '[不存在]' }, any.id);
  test('expr', { expression: '[游速] < 1' }, not.id);
  const ctx = {
    stateId: r.at,
    elapsed: 4,
    self: { x: 0, y: 0 },
    target: { x: 1, y: 2 },
    objects: [{ id: 'fish1' }],
    events: [{ id: event.id, payload: { 强度: 2 } }]
  };
  assert.equal(B.evaluateCondition(d, rule.id, ctx).value, true);
  assert.equal(B.evaluateCondition(d, rule.id, { ...ctx, events: [] }).value, false);
  assert.match(B.evaluateCondition(d, rule.id, { ...ctx, target: null }).error, /缺少/);
  assert.equal(B.formula('[游速] + 2', B.variables(d, p.id)).value, 4.5);
  const looping = test('ref', { groupId: rule.id });
  assert.match(B.evaluateCondition(d, rule.id, ctx).error, /循环/);
  B.remove(d, { behaviorConditions: new Set([looping.id]) });
  const t = sc.transitions[0];
  Object.assign(t, { condition: 'expression', expression: '[未知值] > 0' });
  const answer = B.tick(sc, r, { events: [event.id] });
  assert.match(answer.pending.question, /无法判断/);
  assert.equal(B.respond(sc, answer, true).at, step.at);
  assert.deepEqual(B.payload(d, event.id, {}), { 强度: 1 });
  assert.throws(() => B.payload(d, event.id, { 声源位置: 'x' }), /类型/);
  const objects = [
    { id: '01', capsuleId: 'fish', x: 0, y: 0 },
    { id: '02', capsuleId: 'fish', x: 0, y: 5, teams: ['组'] },
    { id: '03', x: 1, y: 10 }
  ];
  const sent = {
    sender: '01',
    target: '03',
    participants: ['01', '03'],
    payload: { 强度: 4 },
    source: 'bait',
    via: ['door']
  };
  for (const [receiver, ids] of Object.entries({
    self: ['01'],
    nearby: ['01', '02'],
    object: ['03'],
    participants: ['01', '03'],
    team: ['02'],
    capsule: ['01', '02'],
    all: ['01', '02', '03']
  })) {
    const rows = B.dispatch(d, sent, objects, {
      receiver,
      radius: 6,
      recipient: receiver === 'team' ? '组' : receiver === 'capsule' ? 'fish' : ''
    });
    assert.deepEqual(
      rows.map((r) => r.receiver),
      ids
    );
    assert.deepEqual(rows[0].via, ['door', '01']);
    assert.equal(rows[0].source, 'bait');
  }
  B.validate(s);
}
console.log(
  'PASS grouped rules and three-valued decisions, step execution, manual answer and routed event payloads'
);
{
  const s = project(),
    d = s.behavior,
    r = d.behaviorSenses[0],
    o = { id: '01', x: 0, y: 0, capsuleId: r.capsuleId };
  const target = { id: 'player', capsuleId: r.targetCapsuleId, x: 6, y: 0, angle: 45, threat: 3 };
  assert.equal(B.senseHit(s, o, r, target), true);
  assert.equal(B.senseHit(s, { ...o, angle: 180 }, r, target), false);
  assert.equal(B.senseHit(s, { ...o, ranges: [{ id: r.rangeId, disabled: true }] }, r, target), undefined);
  const first = B.perceive(r, null, { seen: true, time: 0, target });
  target.x = 9;
  const lost = B.perceive(r, first, { seen: false, time: 1, target });
  assert.equal(lost.events[0].topic, 'lost');
  assert.equal(lost.known.x, 6);
  assert.equal(lost.known.angle, 45);
  assert.equal(lost.confidence, 0.9);
  assert.equal(lost.lostFor, 1);
  assert.equal(B.perceive({ ...r, omniscient: true }, first, { time: 2, seen: false, target }).known.x, 9);
  assert.equal(B.perceive(r, lost, { time: 6, seen: false, target }).known, undefined);
  assert.equal(B.perceive(r, lost, { time: 2, seen: true, target }).events[0].topic, 'again');
  const team = d.behaviorTeams[0],
    packet = B.reportTeam(team, o, lost);
  assert.equal(B.teamMemory(team, packet, 2).known.x, 6);
  assert.equal(B.teamMemory({ ...team, sharePosition: false }, packet, 2).known.x, undefined);
  assert.equal(B.teamMemory(team, packet, 6), undefined);
  const meter = { ...r, ...B.alarmPreset };
  let f = B.perceive(meter, null, { time: 1, target, seen: true });
  assert.equal(f.level, 30);
  assert.equal(f.tracking, false);
  f = B.perceive(meter, f, { time: 3, target, seen: true });
  assert.equal(f.tracking, true);
  assert.equal(f.level, 90);
  f = B.perceive(meter, f, { time: 4, target, seen: false });
  assert.equal(f.level, 90);
  f = B.perceive(meter, f, { time: 6, target, seen: false });
  assert.equal(f.level, 60);
  assert.equal(f.tracking, true);
  f = B.perceive(meter, f, { time: 8, target, seen: false });
  assert.equal(f.tracking, false);
  const player = { ...target, x: 6 },
    bait = { id: 'bait', x: 3, y: 0, metrics: { 价值: 4 } };
  const ctx = { time: 2, self: o, objects: [target, bait], memory: [lost], set: ['bait'] },
    rule = { id: 'choose', strategy: 'nearest', hold: 1, margin: 1, sources: ['memory', 'set'] };
  const pick = B.chooseTargets(rule, ctx);
  assert.equal(pick.id, 'bait');
  assert.equal(pick.scores.find((a) => a.id === 'player').metrics.distance, player.x);
  bait.x = 8;
  assert.equal(B.chooseTargets(rule, { ...ctx, time: 2.5 }, pick).id, 'bait');
  assert.equal(B.chooseTargets(rule, { ...ctx, time: 3 }, pick).id, 'player');
  assert.equal(B.chooseTargets({ ...rule, margin: 3 }, { ...ctx, time: 3 }, pick).id, 'bait');
  assert.equal(B.chooseTargets({ ...rule, untilInvalid: true }, { ...ctx, time: 3 }, pick).id, 'bait');
  assert.equal(
    B.chooseTargets({ ...rule, forceEventId: 'force' }, { ...ctx, time: 2.1, events: ['force'] }, pick).id,
    'player'
  );
  assert.equal(B.chooseTargets({ ...rule, limit: 0 }, ctx).ids.length, 2);
  assert.equal(B.chooseTargets({ ...rule, pursue: 1 }, ctx).id, 'bait');
  assert.equal(B.chooseTargets({ ...rule, strategy: 'score', weights: { 价值: 3 } }, ctx).scores[1].score, 12);
}
console.log(
  'PASS range inheritance, occlusion, decay, threshold hysteresis, confidence, reports, scoring and target lock'
);
{
  const run = (objectId) => {
    const r = { id: 'where', mode: 'bag', repeat: false, cooldown: 1 },
      ids = [],
      choices = ['a', 'b', 'c'].map((id) => ({ id }));
    let state;
    for (let time = 0; time < 24; time++) {
      const result = B.draw(r, choices, { objectId, seed: 42, time }, state);
      assert(result.id);
      assert.notEqual(result.id, ids.at(-1));
      state = result.state;
      ids.push(result.id);
      if (!(ids.length % 3)) assert.equal(new Set(ids.slice(-3)).size, 3);
    }
    return ids;
  };
  const first = run('01');
  assert.notDeepEqual(run('02'), first);
  assert.deepEqual(run('01'), first);
  const roll = B.draw(
    { id: 'foo', mode: 'weighted' },
    [
      { id: 'x', weightExpr: '[体力] * 2' },
      { id: 'y', weight: 0 }
    ],
    { values: new Map([['体力', 3]]) }
  );
  assert.equal(roll.id, 'x');
  assert.equal(roll.weights[0].weight, 6);
  assert.equal(B.draw({ mode: 'range', low: 3, high: 3, integer: true }, []).value, 3);
  const s = project(),
    d = s.behavior,
    diver = s.items.find((a) => a.title === '潜水员'),
    plans = B.activePlans(s, { capsuleId: diver.id });
  assert.equal(plans.length, 3);
  const p = plans[2];
  p.priority = 110;
  B.addConfig(d, 'behaviorChannels', p.id, '移动', { mode: 'exclusive' });
  const result = B.contend(d, plans);
  assert.equal(result.losers[0].id, plans[0].id);
  assert.equal(result.losers[0].action, 'pause');
  plans[0].interrupt = 'protect';
  assert.equal(B.contend(d, plans, [plans[0].id]).losers[0].id, p.id);
  for (const plan of plans) {
    const i = B.input(d, plan.id, '共同警戒', 'number', 1);
    i.scope = 'shared';
    const owner = B.find(d.machines, plan.mainId).initialId;
    Object.assign(B.step(d, owner, 'enter'), { kind: 'set', inputId: i.id, value: 4 });
  }
  assert.equal(
    B.writeConflicts(
      d,
      plans.map((p) => p.id)
    ).length,
    1
  );
  B.validate(s);
}
console.log(
  'PASS independent seeded streams, bag, weighted picks, simultaneous channels, priority and write conflicts'
);

{
  const s = project(),
    d = s.behavior,
    [p, shy] = d.behaviorPlans;
  const family = (id) => B.family(d, id);
  const trait = (a, name) => get(family(a.id).behaviorInputs, name);
  assert.equal(trait(shy, '追踪时长').value, 2);
  const child = B.derive(d, shy.id, '小型巡游鱼');
  B.bind(d, d.behaviorBindings[0].capsuleId, child.id);
  assert.equal(B.parents(d, child.id).length, 2);
  const original = structuredClone(d);
  trait(p, '追踪时长').value = 12;
  trait(p, '游速').unit = 'm/s';
  const newState = B.state(d, p.mainId, '停靠', 100, 300);
  B.transition(d, d.states[0], newState, { trigger: 'condition', condition: 'manual' });
  B.propagate(d, original);
  B.validate(s);
  for (const type of [shy, child]) {
    assert.equal(trait(type, '追踪时长').value, 2);
    assert.equal(trait(type, '游速').unit, 'm/s');
    const rows = family(type.id);
    assert(rows.transitions.some((t) => t.to === get(rows.states, '停靠').id));
  }
  const effects = B.impact({ ...s, behavior: original }, p.id, d);
  assert.equal(effects.filter((a) => a.affected).length, 3);
  const before = structuredClone(d);
  B.restoreFields(d, 'behaviorInputs', trait(shy, '追踪时长').id, ['value']);
  B.propagate(d, before);
  assert.equal(trait(child, '追踪时长').value, 12);
  const self = structuredClone(d);
  trait(shy, '追踪时长').value = 1;
  B.propagate(d, self);
  assert.deepEqual(trait(shy, '追踪时长').ownFields, ['value']);
  assert.equal(trait(child, '追踪时长').value, 1);
  const loop = structuredClone(s);
  loop.behavior.behaviorPlans[0].baseId = child.id;
  assert.throws(() => B.validate(loop), /循环继承/);
  const source = structuredClone(s);
  const doc = X.exportData(s, 'behavior', { scope: 'behaviorPlans', ids: [child.id] });
  assert.equal(doc.behaviorPlans.length, 3);
  const detached = X.exportData(s, 'behavior', { scope: 'behaviorPlans', ids: [child.id], independent: true });
  assert.equal(detached.behaviorPlans.length, 1);
  assert(!detached.behaviorInputs.some((a) => a.baseId));
  assert.deepEqual(s, source);
  for (const file of [doc, detached]) {
    const result = X.preview(blank(), file).result;
    B.validate(result);
    assert.equal(X.preview(result, file).changes.filter((a) => a.action !== '复用').length, 0);
  }
  const copied = B.copyPlan(d, child.id, '独立方案');
  assert(!trait(copied, '追踪时长').baseId);
  assert.equal(trait(copied, '追踪时长').value, 1);
  B.validate(s);
}
console.log(
  'PASS multi-generation inheritance, direct override, new substructure, impact, restore, flat and linked exports'
);
{
  const s = project(),
    d = s.behavior,
    [p, shy] = d.behaviorPlans,
    version = B.saveVersion(s, p.id, '初稿', '私人注释');
  const before = structuredClone(d);
  d.states[0].x += 50;
  d.states[0].name = '新巡逻';
  d.behaviorNodes[0].order += 5;
  B.propagate(d, before);
  const fish = s.items.find((a) => a.title === '巡游鱼');
  fish.title = '巡游鱼 02';
  const diff = B.versionDiff(s, version);
  assert.deepEqual(new Set(diff.changes.map((a) => a.category)), new Set(['逻辑', '布局', '执行顺序']));
  assert.equal(diff.dependencies.filter((a) => a.fields.length).length, 1);
  const captured = X.exportData(s, 'behavior');
  const reopened = X.preview(blank(), captured).result;
  assert.equal(B.versionDiff(reopened, reopened.behavior.behaviorVersions[0]).changes.length, 3);
  assert.equal(P.normalize(reopened).behavior.behaviorVersions.length, 1);
  const old = structuredClone(d);
  const { backup } = B.restoreVersion(s, version);
  B.propagate(d, old);
  B.validate(s);
  assert.equal(backup.data.states[0].name, '新巡逻');
  assert.equal(fish.title, '巡游鱼 02');
  assert.equal(get(B.family(d, shy.id).states, '巡逻').name, '巡逻');
  assert(!B.versionDiff(s, version).changes.length);
  const independent = B.restoreVersion(s, version, { copy: true, name: '副本' });
  assert.equal(independent.name, '副本');
  B.validate(s);
  const target = blank();
  const item = B.insertBlueprint(target, version.data);
  assert.notEqual(item.id, p.id);
  assert(target.items.every((i) => i.id !== fish.id));
  B.validate(target);
  P.normalize(target);
  const size = target.items.length;
  const another = B.insertBlueprint(target, version.data, {
    links: new Map([[fish.id, target.items.find((a) => a.title === '巡游鱼').id]])
  });
  assert.equal(target.items.length, size * 2 - 1);
  assert.notEqual(another.id, item.id);
  P.normalize(target);
  const source = s.exchange.source;
  const task = B.task(s, { planId: p.id, scope: 'behaviorPlans', goal: '修改巡逻说明', source });
  assert(!task.text.includes('私人注释'));
  const delta = {
    ...X.defaults,
    mode: 'delta',
    workspace: 'behavior',
    source,
    taskId: task.record.id,
    states: [{ id: get(B.family(d, p.id).states, '巡逻').id, description: '改动主方案' }]
  };
  assert.throws(() => X.preview(s, delta, { behaviorTask: task.record }), /间接|受保护/);
  const local = B.task(s, { planId: shy.id, scope: 'behaviorPlans', goal: '修改胆小型说明', source });
  const childState = get(B.family(d, shy.id).states, '巡逻');
  const result = X.preview(
    s,
    { ...delta, taskId: local.record.id, states: [{ id: childState.id, description: '只改派生方案' }] },
    { behaviorTask: local.record }
  ).result;
  assert(B.find(result.behavior.states, childState.id).ownFields.includes('description'));
  assert.notEqual(get(B.family(result.behavior, p.id).states, '巡逻').description, '只改派生方案');
}
console.log(
  'PASS version dependencies, auto-backup, cross-project identities, private history and indirect AI write protection'
);
{
  const s = project(),
    d = s.behavior;
  for (const scope of ['behaviorInputs', 'machines', 'behaviorPlans', 'selection']) {
    const ids = scope === 'selection' ? B.selectionKeys(d) : d[scope].map((a) => a.id);
    for (const id of ids) {
      const doc = X.exportData(s, 'behavior', { scope, ids: [id] }),
        back = X.preview(blank(), doc).result;
      B.validate(back);
    }
  }
  const p = d.behaviorPlans[0],
    shy = d.behaviorPlans[1];
  const version = B.saveVersion(s, p.id, '归档');
  const base = structuredClone(s);
  d.behaviorSenses[0].ttl = 9;
  d.behaviorConditions[0].name = '异响并且可以游动';
  B.propagate(d, base.behavior);
  s.snapshots = [{ id: 'before', name: '修改前', data: base }];
  const delta = X.delta(s, 'behavior', { snapshot: 'before' });
  assert.equal(delta.behaviorSenses.length, 2);
  assert.equal(delta.behaviorConditions.length, 2);
  const roundtrip = X.preview(base, delta).result;
  assert.equal(roundtrip.behavior.behaviorSenses[0].ttl, 9);
  assert.equal(X.preview(roundtrip, delta).changes.filter((a) => a.action !== '复用').length, 0);
  const plan = B.find(d.behaviorPlans, shy.id);
  const before = structuredClone(d);
  const owned = d.states.find((a) => a.machineId === plan.mainId && a.baseId);
  B.remove(d, { states: new Set([owned.baseId]) });
  B.propagate(d, before);
  B.reconcile(s);
  B.validate(s);
  assert(!B.find(d.states, owned.id));
  assert(version.data.states.length);
}
console.log(
  'PASS all individual inputs, charts, plans and selection scopes, advanced delta, repeat and inherited deletion'
);
