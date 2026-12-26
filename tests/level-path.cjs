const { assert, L, X, blank, ship } = require('./support/level-model.cjs');
const route = (sc, kind, options = {}) =>
  L.consume(
    L.findPath(sc, {
      start: [8, 24],
      end: [50, 18],
      time: 2,
      step: 1,
      playerId: sc.d.players[0]?.id,
      kind,
      ...options
    })
  );
const close = (a, b) => assert(Math.abs(a - b) < 1e-6, a + ' ≠ ' + b);
{
  const s = ship(),
    before = structuredClone(s),
    sc = L.scene(s);
  const a = route(sc, 'distance'),
    b = route(sc, 'stealth'),
    c = route(sc, 'time');
  assert(b.exposure < a.exposure);
  close(b.exposure, 0);
  assert(a.distance <= b.distance);
  assert(c.time <= b.time);
  assert.equal(c.toll, 2);
  const q = route(sc, 'reach'),
    t = route(sc, 'timed', { seconds: 10 });
  assert(q.reached.length > t.reached.length && t.reached.length > 1);
  assert(t.reached.every((a) => a.time <= 10 + 1e-8));
  assert.deepEqual(route(sc, 'distance').points, a.points);
  const space = L.pathSpace(sc, { playerId: sc.d.players[0].id, time: 2 });
  for (const path of [a, b, c])
    for (const [p, end] of L.edges(path.points, false))
      assert.equal(L.travelBlock(space.world, p, end, space.model, space.model.objectId), null);
  assert.deepEqual(s, before);
  const saved = L.suggestedRoute(sc, b, '避开巡游鱼');
  assert.deepEqual(saved.points.map(L.xy), b.points);
  s.levelDesign.routes.push(saved);
  L.validate(s);
  const copy = X.preview(blank(), X.exportData(s, 'level', { scope: 'routes', ids: [saved.id] })).result;
  assert.deepEqual(copy.levelDesign.routes[0].points, saved.points);
  const lock = { type: 'passage', ref: sc.d.passages[0].id, value: 'locked' };
  assert(route(sc, 'distance', { setup: [lock] }).unreachable);
  const it = L.findPath(sc, { start: [8, 24], end: [50, 18] });
  assert(!it.next().done);
  it.return();
  assert(it.next().done);
  assert.throws(() => route(sc, 'reach', { step: 1e-6 }), /16 万格/);
  assert.throws(() => route(sc, 'distance', { start: [19, 12] }), /起点受阻/);
  console.log(
    'PASS frozen patrols with swept collision, distance, time, reach, timed reach, low exposure, door override and independent route'
  );
}
{
  const sample = L.minimal();
  sample.levels[0].boundary = [
    [-1, -4],
    [13, -4],
    [13, 4],
    [-1, 4]
  ];
  sample.levels[0].meters = 2;
  sample.objects = [{ id: 'mud', kind: 'rect', x: 6, y: 0, w: 6, h: 1, speed: 0.1, use: '特殊地形' }];
  const s = X.preview(blank(), sample).result,
    sc = L.scene(s);
  const opt = { start: [0, 0], end: [12, 0] };
  const a = route(sc, 'distance', opt),
    b = route(sc, 'time', opt);
  close(a.distance, 24);
  assert(b.distance > a.distance && b.time < a.time);
  const g = route(sc, 'time', { start: [0, 0], end: [11.2, 1.8] });
  assert.deepEqual(g.points.at(-1), [11.2, 1.8]);
  assert.equal(a.exposure, null);
  assert.throws(() => route(sc, 'stealth', opt), /未配置视野/);
  const d = s.levelDesign;
  const o = d.objects[0];
  Object.assign(o, { w: 0.05, h: 7.95, x: 6.5, blockPlayer: true });
  assert(route(L.scene(s), 'distance', opt).unreachable);
  Object.assign(o, { x: 6, h: 3, w: 0.25, blockPlayer: false, blockSight: false, speed: 1 });
  const row = (id, x) => ({
    id,
    kind: 'area',
    floorId: o.floorId,
    layerId: o.layerId,
    w: 6,
    h: 7,
    x,
    y: 0,
    name: id
  });
  d.objects.push(row('from', 3), row('to', 9));
  d.passages.push({
    id: 'toll',
    levelId: sc.level.id,
    from: 'from',
    to: 'to',
    name: '闸门',
    doorId: o.id,
    cost: 15,
    oneWay: true
  });
  L.validate(s);
  const paid = route(L.scene(s), 'distance', opt),
    free = route(L.scene(s), 'time', opt);
  close(paid.toll, 15);
  assert.equal(free.toll, 0);
  assert(free.distance > paid.distance);
  const backward = route(L.scene(s), 'distance', { start: opt.end, end: opt.start });
  assert(backward.distance > paid.distance);
  const sensor = {
    ...o,
    id: 'enemy',
    x: 3,
    y: 2,
    w: 1,
    h: 1,
    ranges: [{ id: 'eye', name: '视野', shape: 'circle', radius: 1.25, block: 'sight' }]
  };
  d.objects.push(sensor);
  L.validate(s);
  const r = L.pathSpace(L.scene(s), { enemies: [{ objectId: 'enemy', x: 6, y: 0, angle: 0 }] });
  assert(r.riskAt([6, 0]) && !r.riskAt([3, 2]));
  assert.equal(sensor.x, 3);
  console.log(
    'PASS detour over fast ground, unaligned endpoints, unit conversion, thin walls, one-way tolls, no sight and explicit enemy position'
  );
}
