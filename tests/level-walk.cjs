const { X, L, P, assert, ship, blank } = require('./support/level-model.cjs');
const s = ship(),
  d = s.levelDesign,
  sc = L.scene(s),
  original = structuredClone(s);
const [access, bridge, engine, steps] = d.passages;
const [pickup, alarm, escape, oxygen] = d.triggers,
  [diver, scout] = d.players,
  route = d.journeys[0];
const topo = (w, i) => w.perform({ type: 'passage', id: i.id, mode: 'topology' });
const interact = (w, r) => w.perform({ type: 'interact', mode: 'topology', id: r.event.objectId });
const wait = (w, seconds) => w.perform({ type: 'wait', seconds });
const start = () => new L.Walk(s, { playerId: diver.id });
const routeRun = (player) => new L.Walk(s, { journeyId: route.id, playerId: player.id });
assert.equal(d.passages.filter((a) => a.doorId).length, 4);
assert.equal(sc.name(sc.map.get(access.doorId)), '水密门');
const exportFile = X.exportData(s, 'level');
const send = X.preview(blank(), exportFile).result;
assert.equal(send.levelDesign.passages.filter((a) => a.doorId).length, 4);
for (const player of [diver, scout]) {
  const w = routeRun(player);
  w.advance(90, { auto: true });
  assert(w.q.exited, w.q.block);
  assert.equal(w.q.pc, 15);
  assert(w.q.resources.get('氧气') < player.resources[0].amount);
  assert(w.q.resources.get('氧气') > 0);
  assert(w.q.distance > 60 && w.q.distance < 120);
  const after = structuredClone(w.q);
  assert.equal(after.doors.get(access.doorId), 'closed');
  assert.equal(after.paths.get(access.id), 'closed');
  assert.equal(after.doors.get(bridge.doorId), 'open');
  assert.equal(after.paths.get(engine.id), 'open');
  assert.equal(after.items.size, 1);
  assert(after.goals.has('取得遗物'));
  assert.equal(after.states.get('警报'), true);
  const when = w.frames.findIndex((f) => f.q.pc === 6);
  w.restore(when);
  assert.equal(w.q.items.size, 0);
  assert.equal(w.q.queue.length, 0);
  const before = structuredClone(w.q);
  w.stepForward();
  assert.equal(w.q.pc, 7);
  assert.equal(w.q.queue[0].type, 'continue');
  w.stepBack();
  assert.deepEqual(w.q, before);
  w.restore(w.frames.length - 1);
  assert.deepEqual(w.q, after);
  w.restore(when);
  w.advance(90, { auto: true });
  assert.equal(w.inputs[0].action.seconds, before.t);
  assert.equal(w.q.inputEnd, 2);
  assert.deepEqual(w.q, { ...after, inputEnd: 2 });
  w.restart();
  assert.equal(w.q.t, 0);
  assert.equal(w.q.queue.length, 0);
  assert(!w.q.exited);
  assert.equal(w.cursor, 0);
}
assert.deepEqual(s, original);
console.log(
  'PASS two player profiles, 15 steps, deterministic pickup, alarm, delayed gate, alternate exit, operation rewind, branch replay and restart'
);
{
  const w = start();
  topo(w, access);
  topo(w, bridge);
  assert.equal(w.q.t, 2);
  const before = structuredClone(w.q),
    at = w.checkpoint('拾取前');
  interact(w, pickup);
  assert.equal(w.q.t, 3);
  assert.equal(w.q.queue[0].at, 5);
  const during = structuredClone(w.q),
    pending = w.checkpoint('警报后');
  wait(w, 2.01);
  assert.equal(w.q.doors.get(access.doorId), 'closed');
  topo(w, bridge);
  assert(!topo(w, access));
  assert.match(w.q.block, /已关闭/);
  topo(w, engine);
  interact(w, escape);
  assert(w.q.exited);
  w.restore(pending.index);
  assert.deepEqual(w.q, during);
  wait(w, 1);
  assert.equal(w.q.doors.get(access.doorId), 'open');
  w.restore(at.index);
  assert.deepEqual(w.q, before);
  wait(w, 6);
  assert.equal(w.q.doors.get(access.doorId), 'open');
  assert.equal(w.q.items.size, 0);
  assert.equal(w.checkpoints.length, 1);
  assert.equal(w.log.filter((a) => a.type === 'door').length, 0);
  topo(w, bridge);
  topo(w, access);
  topo(w, steps);
  assert.equal(w.floor.name, '上甲板');
  assert.equal(w.q.resources.get('氧气'), 109);
  topo(w, steps);
  assert.equal(w.floor.name, '主舱层');
}
console.log(
  'PASS area actions, closed door rejected, two checkpoint forks, timers, resource rollback and cross-floor return'
);
{
  const w = start();
  w.perform({ type: 'move', p: [16, 15] });
  assert(!w.q.block);
  w.perform({ type: 'move', p: [22, 15] });
  assert.match(w.q.block, /受阻/);
  assert(w.q.pos[0] < 19);
  w.perform({ type: 'move', p: [17, 23.75] });
  assert(!w.q.block);
  w.perform({ type: 'move', p: [22, 23.75] });
  assert.equal(w.q.areaId, access.to);
  assert(!w.perform({ type: 'interact', id: pickup.event.objectId }));
  assert.match(w.q.block, /无法交互/);
  assert(w.perform({ type: 'mode', id: 'rush' }));
  assert.equal(w.currentMode.speed, 5);
  const old = structuredClone(w.q);
  w.advance(1, { dir: [0, -1] });
  assert(Math.abs(w.q.pos[1] - old.pos[1] + 5) < 0.001);
  w.seek(old.t);
  assert.deepEqual(w.q, old);
  const geo = w.geometry();
  const a = [18, 24],
    b = [20, 24];
  for (const shape of ['rect', 'circle', 'capsule']) {
    assert(!L.travelBlock(geo.world, a, b, { shape, w: 0.8, h: 0.8 }));
    assert(L.travelBlock(geo.world, a, b, { shape, w: 4, h: 4 }));
  }
  w.setDoor(access.doorId, 'closed');
  assert(L.travelBlock(w.geometry().world, a, b, w.model));
  assert.deepEqual(s, original);
}
console.log(
  'PASS free movement, wall collision, three body shapes, occupancy, direct use distance, mode speed and seek'
);

{
  const q = start().q;
  const text = { op: 'text', text: '已确认水压' };
  const f = { op: 'state', key: '警报', value: true };
  const t = { op: 'not', args: [f] };
  assert.equal(L.evaluateCondition({ op: 'all', args: [text, f] }, q), false);
  assert.equal(L.evaluateCondition({ op: 'any', args: [text, t] }, q), true);
  assert.equal(L.evaluateCondition({ op: 'not', args: [text] }, q).text, text.text);
  assert.equal(L.evaluateCondition({ op: 'not', args: [text] }, q, new Map([['0.0', true]])), false);
  assert.equal(
    L.arithmetic('(氧气 + 3) / 2 - [负重]', (k) => L.walkValue(q, k)),
    61.5
  );
  for (const v of ['', '空气', '氧气/0', '坏..1', '(02+2', '3 5'])
    assert.throws(() => L.arithmetic(v, (k) => L.walkValue(q, k)));
  const m = structuredClone(s),
    a = m.levelDesign.triggers[0];
  a.condition = { op: 'all', args: [t, text] };
  a.responses.unshift({ type: 'resource', mode: 'set', key: '氧气', formula: '氧气 - 8' });
  const w = new L.Walk(m, { playerId: diver.id });
  topo(w, access);
  topo(w, bridge);
  interact(w, a);
  assert.equal(w.q.pending.kind, 'condition');
  assert(!w.q.items.size);
  const pending = w.checkpoint();
  w.perform({ type: 'answer', value: false });
  assert(!w.q.items.size && !w.q.pending);
  w.restore(pending.index);
  w.perform({ type: 'answer', value: true });
  assert.equal(w.q.items.size, 1);
  assert.equal(w.q.resources.get('氧气'), 109);
  const ticket = w.checkpoint();
  w.advance(3);
  assert.equal(w.q.doors.get(access.doorId), 'closed');
  w.restore(ticket.index);
  w.stepForward('event');
  assert.equal(w.q.doors.get(access.doorId), 'closed');
  w.stepBack('event');
  assert.equal(w.q.doors.get(access.doorId), 'open');
}
console.log(
  'PASS recursive AND OR NOT, unknown text, confirmation branches, simple arithmetic and event back/forward'
);
{
  const custom = structuredClone(s),
    board = custom.levelDesign;
  const rule = (type, responses, extra = {}, options = {}) =>
    board.triggers.push({
      id: L.id(),
      name: '测试' + type,
      levelId: access.levelId,
      once: true,
      event: { type, ...extra },
      responses,
      ...options
    });
  const env = board.generators[0];
  Object.assign(env, {
    trigger: 'event',
    event: '警报',
    delay: 0.6,
    draw: 'weighted',
    min: 1,
    max: 1,
    loop: true,
    waves: 3
  });
  const flag = (key) => ({ type: 'state', key, value: true });
  rule('enter', [flag('入舱')], { objectId: access.to });
  rule('leave', [flag('离开')], { objectId: access.to });
  rule('stay', [flag('停留')], { objectId: access.to, seconds: 0.5 });
  rule('timer', [flag('计时')], { seconds: 1.5 });
  rule('state', [flag('联动')], { key: '计时' });
  rule('arrival', [flag('到点')], { routeId: board.routes[0].id, pointId: board.routes[0].points[1].id });
  rule('gain', [flag('获得')], { itemId: pickup.responses[0].itemId });
  rule('spawn', [flag('生成')]);
  rule('remove', [flag('移除')]);
  rule('custom', [{ type: 'take', itemId: pickup.responses[0].itemId, count: 1 }], { key: '放下' });
  rule('lose', [flag('放下')], { itemId: pickup.responses[0].itemId });
  L.validate(custom);
  const w = new L.Walk(custom, { playerId: diver.id, seed: '重放' });
  topo(w, access);
  interact(w, oxygen);
  topo(w, bridge);
  assert.equal(w.q.groups.length, 0);
  const drop = w.checkpoint();
  interact(w, pickup);
  wait(w, 0.5);
  assert.equal(w.q.groups.length, 0);
  const scheduled = w.checkpoint();
  wait(w, 3);
  assert.equal(w.q.groups.length, 1);
  const now = structuredClone(w.q);
  w.restore(scheduled.index);
  wait(w, 3);
  assert.deepEqual(w.q, now);
  w.restore(drop.index);
  interact(w, pickup);
  wait(w, 3.5);
  assert.deepEqual(w.q.groups, now.groups);
  assert.deepEqual(w.q.generators, now.generators);
  w.perform({ type: 'signal', key: '放下' });
  for (const k of ['入舱', '离开', '停留', '计时', '联动', '到点', '获得', '生成', '移除', '放下'])
    assert.equal(w.q.states.get(k), true, k);
  assert.equal(w.q.items.get(pickup.responses[0].itemId), 0);
}
console.log(
  'PASS area lifecycle, state and timer, pickup and loss, arrival, deferred generator, removal and exact random restoration'
);
{
  const copy = structuredClone(s),
    board = copy.levelDesign,
    level = L.addLevel(board, { name: '海面' });
  const f = board.floors.at(-1),
    port = { id: L.id(), levelId: level.id, floorId: f.id, name: '浮标', x: 5, y: -6 };
  const source = board.portals[0];
  Object.assign(source, { targetId: port.id, enabled: true, returnable: true, condition: '船还在吗？' });
  board.portals.push(port);
  const w = new L.Walk(copy, { playerId: diver.id });
  topo(w, access);
  topo(w, engine);
  const m = w.checkpoint();
  w.perform({ type: 'portal', id: source.id });
  assert(w.q.pending);
  w.perform({ type: 'answer', value: 'yes' });
  assert.equal(w.level.id, level.id);
  assert.deepEqual(w.q.pos, [5, -6]);
  const back = w.options('topology').ways[0];
  assert(back.back);
  w.perform({ type: 'portal', id: back.id });
  assert.equal(w.level.id, access.levelId);
  assert.equal(w.q.areaId, engine.to);
  w.restore(m.index);
  assert(!w.q.pending);
  w.perform({ type: 'portal', id: source.id });
  w.perform({ type: 'answer', value: 'no' });
  assert.equal(w.level.id, access.levelId);
  assert.match(w.q.block, /未确认/);
}
console.log('PASS cross-level port, conditional passage, return and checkpoint retry');

{
  const w = start(),
    doors = w.entities(),
    capsule = sc.map.get(access.doorId).capsuleId;
  assert.deepEqual(L.affected({ kind: 'object', ref: access.doorId }, doors, w.maps.items), [access.doorId]);
  assert.equal(L.affected({ kind: 'capsule', ref: capsule }, doors, w.maps.items).length, 3);
  assert(L.affected({ kind: 'tag', tag: '巡逻' }, doors, w.maps.items).length >= 3);
  assert(
    L.affected(
      { kind: 'area', ref: access.to, capsuleId: sc.map.get(d.patrols[0].objectId).capsuleId },
      doors,
      w.maps.items
    ).includes(d.patrols[0].objectId)
  );
  const event = { objectId: access.doorId };
  w.respond(alarm, event, { type: 'close', target: { kind: 'participant' } });
  assert.equal(w.q.paths.get(access.id), 'closed');
  assert.equal(w.q.paths.get(engine.id), 'open');
  w.respond(alarm, event, { type: 'lock', target: { kind: 'capsule', ref: capsule } });
  assert.equal(w.q.paths.get(engine.id), 'locked');
  w.respond(alarm, event, { type: 'open', target: { kind: 'passage', ref: bridge.id } });
  assert.equal(w.q.doors.get(bridge.doorId), 'open');
  w.respond(alarm, event, { type: 'disable', target: { kind: 'trigger', ref: alarm.id } });
  assert(w.q.disabled.has(alarm.id));
  const fork = structuredClone(s);
  L.copyLevel(fork.levelDesign, d.levels[0], '沉船副本');
  L.validate(fork);
  const list = fork.levelDesign.triggers.slice(d.triggers.length);
  assert.equal(list.length, d.triggers.length);
  assert(!list.some((r) => d.objects.some((o) => r.event.objectId === o.id)));
  const dropped = X.preview(s, {
    ...L.specialExamples.events().delta,
    players: [],
    triggers: [],
    journeys: [],
    delete: { objects: ['secret'] }
  }).result;
  assert(dropped.levelDesign.triggers[0].missing.length && !dropped.levelDesign.triggers[0].enabled);
  assert.equal(dropped.levelDesign.journeys[0].enabled, false);
  P.normalize(dropped);
  assert.deepEqual(s, original);
}
console.log('PASS scoped event targets, shared door protection, blocked dangling reference and copy remap');
{
  const m = structuredClone(s),
    r = m.levelDesign.journeys[0];
  r.steps = [
    {
      id: 's',
      type: 'choice',
      label: '方向',
      options: [
        { label: '取物', next: 'p' },
        { label: '停留', next: 'wait' }
      ]
    },
    { id: 'p', type: 'passage', passageId: access.id },
    { id: 'wait', type: 'wait', seconds: 1 },
    { id: 'manual', type: 'custom', text: '手动核对水压' }
  ];
  const w = new L.Walk(m, { journeyId: r.id });
  w.advance(60, { auto: true });
  assert.equal(w.q.pending.kind, 'choice');
  const index = w.cursor;
  w.perform({ type: 'answer', value: 0 });
  w.advance(60, { auto: true });
  assert.equal(w.q.t, 2);
  assert.equal(w.q.areaId, access.to);
  w.restore(index);
  w.perform({ type: 'answer', value: 1 });
  w.advance(60, { auto: true });
  assert.equal(w.q.t, 1);
  assert.equal(w.q.areaId, access.from);
  w.perform({ type: 'answer', value: 'no' });
  assert.equal(w.q.manual, 1);
  const cycle = structuredClone(s);
  cycle.levelDesign.triggers.push({
    levelId: access.levelId,
    id: L.id(),
    name: '往复',
    event: { type: 'custom', key: '循环' },
    responses: [{ type: 'emit', key: '循环' }]
  });
  const loop = new L.Walk(cycle, { playerId: diver.id });
  loop.perform({ type: 'signal', key: '循环' });
  assert.match(loop.q.block, /循环响应/);
}
console.log('PASS choice retry, custom step kept manual, finite guard on recursive signals');

{
  const patch = {
    ...L.specialExamples.events().delta,
    players: [],
    journeys: [],
    triggers: [{ id: 'alarm', node: [42, 6] }],
    objects: [{ id: 'cargo', node: [1, 2], x: 26 }]
  };
  const kept = X.preview(s, patch),
    arranged = X.preview(s, patch, { layout: 'file' });
  assert.deepEqual(kept.result.levelDesign.triggers[1].node, alarm.node);
  assert.deepEqual(
    kept.result.levelDesign.objects.find((a) => a.id === access.to).node,
    sc.raw.get(access.to).node
  );
  assert.equal(kept.result.levelDesign.objects.find((a) => a.id === access.to).x, 26);
  assert.deepEqual(arranged.result.levelDesign.objects.find((a) => a.id === access.to).node, [1, 2]);
  assert.deepEqual(arranged.result.levelDesign.triggers[1].node, [42, 6]);
  const conflict = structuredClone(s);
  conflict.levelDesign.triggers[1].responses[1].seconds = 7;
  const plan = X.preview(conflict, L.specialExamples.events().delta);
  assert(plan.conflicts.length);
  assert.equal(plan.result.levelDesign.triggers[1].responses[1].seconds, 7);
  const routeRun = L.specialExamples.events().minimal;
  const tiny = X.preview(blank(), routeRun).result;
  const w = new L.Walk(tiny, { journeyId: tiny.levelDesign.journeys[0].id });
  w.advance(12, { auto: true });
  assert(w.q.exited);
  console.log(
    'PASS graph layout preference independent of spatial edits, concurrent rule protection and playable minimal file'
  );
}

{
  const world = ship(),
    d = world.levelDesign;
  d.versions.push(L.capture(world, d.levels[0].id, '警报'));
  const imported = X.preview(blank(), X.exportData(world, 'level', { history: true })).result;
  const restored = L.trial(imported, (x) => L.materialize(x, imported.levelDesign.versions[0])).state;
  const fork = L.trial(imported, (x) =>
    L.materialize(x, imported.levelDesign.versions[0], {}, true, '复制警报')
  ).state;
  for (const design of [world, imported, restored, fork]) {
    const plan = design.levelDesign.journeys.at(-1),
      levelId = plan.levelId;
    P.normalize(design);
    const same = (w) => {
      const replay = new L.Walk(design, { levelId, playerId: w.model.id, journeyId: plan.id, seed: w.q.seed });
      for (const { action } of w.pastInputs()) replay.perform(action);
      assert.equal(replay.q.pc, w.q.pc);
      assert.equal(replay.q.exited, w.q.exited);
      assert.equal(replay.q.t, w.q.t);
      assert.deepEqual(replay.q.items, w.q.items);
      assert.deepEqual(replay.q.doors, w.q.doors);
      assert.deepEqual(replay.q.resources, w.q.resources);
      assert.deepEqual(replay.q.generators, w.q.generators);
    };
    for (const player of design.levelDesign.players.filter((a) => a.levelId === levelId)) {
      for (const seed of [0, 7, 917, '海潮']) {
        const w = new L.Walk(design, { levelId, playerId: player.id, journeyId: plan.id, seed });
        let guard = 0;
        while (w.canAuto && guard++ < 1000) {
          if (seed === 0) w.advance(0.1, { auto: true });
          else if (seed === 7) w.until();
          else w.advance(60, { auto: true });
        }
        const access = w.d.passages.find((a) => a.levelId === levelId && a.name === '进舱门');
        assert(w.q.exited, w.q.block);
        assert.equal(w.q.paths.get(access.id), 'closed');
        same(w);
        const at = w.frames.findIndex((f) => f.q.pc === 6);
        const old = w.q;
        w.restore(at);
        same(w);
        w.advance(100, { auto: true });
        assert(w.q.exited && old.t === w.q.t);
        same(w);
      }
    }
  }
  console.log(
    'PASS 32 deterministic walks across original, import, restore and fork, including zero-time exit and partial-command retry'
  );
}
