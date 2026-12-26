const { L, P, X, assert, ship, blank } = require('./support/level-model.cjs');
const s = ship(),
  sc = L.scene(s),
  d = sc.d,
  world = L.space(sc),
  initial = structuredClone(s),
  ts = L.tracks(sc);
const [a, b] = ts;
assert.deepEqual(
  ts.map((t) => [t.at(1).waiting, t.at(5).waiting]),
  [
    [true, false],
    [false, true]
  ]
);
const actor = { ...a.actor, ...a.at(0) },
  eye = actor.ranges[0];
const rock = sc.rows.find((o) => o.x === 31 && o.y === 27),
  hidden = [33, 32];
assert(L.inRange(null, actor, eye, hidden));
assert(!L.inRange(world, actor, eye, hidden));
assert.equal(L.blocked(world, L.xy(actor), hidden).id, rock.id);
const visible = (w) =>
  L.inPoly(
    hidden,
    L.visibility(w, L.xy(actor), eye.radius, 'sight', actor.id) || L.rangeGeometry(actor, eye).points
  );
assert(!visible(world));
const moveTo = { ...rock, x: 22 };
const moved = L.space(sc, { rows: sc.rows.map((o) => (o.id === rock.id ? moveTo : o)) });
assert(L.inRange(moved, actor, eye, hidden));
assert(visible(moved));
assert(L.inRange(world, actor, { ...eye, block: 'none' }, hidden));
const target = L.xy(actor),
  p = L.add(target, [0, 5]),
  one = { ...rock, x: 29, y: 25, hidden: true, shape: 'rect', angle: 37, blockShot: false, blockPlayer: false };
const isolated = L.space(sc, { rows: [one] });
for (const [block, ok] of [
  ['sight', false],
  ['direct', true],
  ['shot', true],
  ['none', true]
]) {
  assert.equal(L.inRange(isolated, actor, { ...eye, block }, p), ok);
}
const base = { ...actor, angle: 90 };
for (const shape of ['circle', 'ring', 'sector', 'rect', 'capsule', 'polygon']) {
  const r = {
    ...eye,
    shape,
    radius: 4,
    arc: 55,
    inner: 2,
    w: 8,
    h: 4,
    points: [
      [-4, -1],
      [4, -1],
      [4, 1],
      [-4, 1]
    ],
    dx: 2,
    dy: 0
  };
  L.checkRange(r);
  assert(L.inRange(null, base, r, p), shape);
  assert(!L.inRange(null, base, r, L.add(target, [0, 7])));
  assert.deepEqual(L.rangeGeometry(base, r).center, [29, 24]);
  assert.deepEqual(L.rangeGeometry(base, { ...r, follow: false }).center, [31, 22]);
  if (shape === 'ring') assert(!L.inRange(null, base, r, [29, 24]));
}
const thin = { kind: 'wall', x: 5, y: 5, w: 10, h: 0.01, angle: 0, thickness: 1 };
assert(L.crosses(thin, [3, 4.6], [7, 4.6]));
assert(!L.crosses(thin, [3, 4.2], [7, 4.2]));
assert(L.crosses(thin, [-1, 5], [-0.25, 5]));
assert(!L.crosses({ ...thin, kind: 'instance', shape: 'capsule', h: 4 }, [0, 3], [0, 3.1]));
assert.deepEqual(s, initial);
console.log(
  'PASS six shapes and offsets, real rock occlusion and recovery, gameplay visibility independent of layers, separate blockers'
);
const line = {
  mode: 'once',
  speed: 2,
  points: [
    { id: 'a', x: 0, y: 0, wait: 2, angle: 90 },
    { id: 'b', x: 6, y: 0, wait: 1, angle: 45, speed: 1 },
    { id: 'c', x: 6, y: 3, event: '结束' }
  ]
};
const normal = L.compileTrack(line),
  reverse = L.compileTrack(line, { direction: 'reverse' }),
  loop = L.compileTrack({ ...line, mode: 'loop' }),
  ping = L.compileTrack({ ...line, mode: 'pingpong' });
assert.equal(normal.duration, 9);
assert.equal(normal.at(0.5).angle, 90);
assert.equal(normal.at(4).x, 4);
assert.equal(normal.at(5).angle, 45);
assert.equal(normal.at(8).y, 2);
assert.equal(normal.at(90).ended, true);
assert.deepEqual(reverse.path, [2, 1, 0]);
assert.deepEqual(ping.path, [0, 1, 2, 1, 0]);
assert.deepEqual(loop.at(1), loop.at(loop.duration + 1));
assert.deepEqual(
  ping.arrivals(-1, 5).map((v) => v.point.id),
  ['a', 'b']
);
assert.deepEqual(
  ping.arrivals(5, 9).map((v) => v.point.id),
  ['c']
);
assert.equal(L.compileTrack(line, { start: 1, delay: 5, offset: 1.25 }).at(3).y, 0.25);
assert.equal(L.compileTrack(line, { follow: false }, { angle: 33 }).at(8).angle, 33);
const smooth = { ...line, style: 'smooth', mode: 'loop' };
assert(L.routePath(smooth).length > 30);
const forward = L.routePart(smooth, 1, 2),
  backwards = L.routePart(smooth, 2, 1).reverse();
assert.equal(forward.length, backwards.length);
for (const [i, p] of forward.entries()) assert(L.dist(p, backwards[i]) < 1e-8);
const sample = [1, 2, 5, 9, 21, 545, 5, 1].map((t) => [a.at(t), b.at(t)]);
assert.deepEqual(sample[0], sample.at(-1));
assert.deepEqual(sample[2], sample.at(-2));
assert.deepEqual(s, initial);
console.log(
  'PASS deterministic seek, alternating patrol holds, arrivals, offset, speed, yaw, smooth reverse, once, loop and ping-pong'
);
const gen = d.generators[0],
  run = (fields, opt) => L.consume(L.spawnSequence(sc, { ...gen, ...fields }, opt));
const wave = run({});
assert.equal(wave.groups.length, 4);
assert.deepEqual(run({}), wave);
assert.notDeepEqual(run({}, { seed: '甲' }).groups, wave.groups);
for (const [i, r] of wave.groups.entries()) {
  assert(L.hit(sc.map.get(gen.areaId), r.p));
  for (const q of wave.groups.slice(0, i)) assert(L.dist(q.p, r.p) >= 4);
  for (const o of r.rows) assert(!L.blocked(world, L.xy(o), L.xy(o), 'enemy'));
}
const bag = run({ draw: 'bag', min: 3, max: 3 });
assert.equal(new Set(bag.groups.map((g) => g.slot.ref)).size, 2);
assert.equal(bag.waves[0].short, 1);
const kit = run({ draw: 'fixed', pool: [{ type: 'kit', ref: d.kits[0].id }], min: 1, max: 1 });
assert.equal(kit.groups[0].rows.length, 3);
assert.deepEqual(run({ draw: 'fixed', pool: [{ type: 'kit', ref: d.kits[0].id }], min: 1, max: 1 }), kit);
const route = run({ source: 'route', areaId: '', routeId: d.routes[0].id, draw: 'random', min: 2, max: 2 });
assert.equal(route.groups.length, 2);
const blocked = run({ source: 'point', areaId: '', x: 31, y: 27, min: 1, max: 1 });
assert.equal(blocked.groups.length, 0);
assert(blocked.waves[0].reasons.includes('生成点受阻'));
const avoids = run({ skipAreas: [gen.areaId], min: 2, max: 2 });
assert.equal(avoids.waves[0].short, 2);
const multi = run({
  source: 'candidates',
  points: [
    [23, 24],
    [26, 25],
    [33, 19]
  ],
  trigger: 'timer',
  delay: 2,
  loop: true,
  waves: 5,
  limit: 3,
  interval: 2,
  cooldown: 3,
  min: 1,
  max: 1,
  gap: 1
});
assert.deepEqual(
  multi.groups.map((r) => r.time),
  [2, 5, 8]
);
const manual = { ...gen, trigger: 'event', event: '换班', loop: true, cooldown: 4, delay: 1, waves: 2 };
const clock = L.startGenerator(manual);
assert(!L.signalGenerator(manual, clock, 1, 'event', '离开'));
assert(L.signalGenerator(manual, clock, 1, 'event', '换班'));
assert.equal(clock.next, 2);
L.consume(L.spawnWave(sc, manual, clock, { time: 2 }));
assert(!L.signalGenerator(manual, clock, 4, 'event', '换班'));
assert(L.signalGenerator(manual, clock, 6, 'event', '换班'));
assert.equal(run({ trigger: 'enter', regionId: gen.areaId }).groups.length, 0);
assert.deepEqual(s, initial);
assert(L.fixGroups(wave.groups).rows.every((o) => !o.id.startsWith('@spawn')));
console.log(
  'PASS deterministic weighted and bag draws, point, area, candidate, route, kit, cap, waves, cooldown, event and no design mutation'
);
const old = L.ship(),
  custom = old.items.find((i) => i.id === 'fish');
custom.appearance.ranges.push({ ...eye, id: 'near', shape: 'circle', radius: 3 });
old.objects.find((o) => o.id === 'fish-b').ranges = [{ ...eye, radius: 18 }];
const x = X.preview(blank(), old).result;
const changes = {
  ...L.specialExamples.dynamics().delta,
  objects: [],
  generators: [],
  patrols: [],
  items: [{ id: 'fish', appearance: { ...custom.appearance, ranges: [{ ...eye, radius: 8 }] } }]
};
assert(X.preview(x, changes).conflicts.some((r) => JSON.stringify(r).includes('3 个关卡实例')));
const local = structuredClone(old);
local.objects.find((o) => o.id === 'fish-a').ranges = [{ id: 'near', disabled: true }];
const fresh = X.preview(blank(), local).result;
const seen = L.scene(fresh);
assert.equal(seen.rows.find((o) => o.name === '巡游鱼 01').ranges.length, 1);
assert.deepEqual(
  seen.rows.find((o) => o.name === '巡游鱼 02').ranges.map((r) => r.radius),
  [18, 3]
);
for (const key of ['routes', 'generators']) {
  const file = X.exportData(s, 'level', { scope: key, ids: [d[key][0].id] });
  const t = X.preview(blank(), file);
  assert.deepEqual(t.problems, []);
  assert.equal(t.result.levelDesign[key].length, 1);
  assert(!X.preview(t.result, file).changed);
}
const bad = structuredClone(old);
bad.routes[0].points[1].wait = -1;
assert.throws(() => X.preview(blank(), bad), /停留/);
const copy = structuredClone(s),
  fork = L.copyLevel(copy.levelDesign, copy.levelDesign.levels[0], '副本');
const rows = copy.levelDesign.patrols.filter((r) => r.levelId === fork.id);
assert.equal(rows.length, 2);
assert(rows.every((r) => !d.routes.some((a) => r.routeId === a.id)));
P.normalize(copy);
const removed = X.preview(s, { ...changes, items: [], delete: { routes: ['watch'] } });
assert.equal(removed.result.levelDesign.patrols.length, 1);
assert(!X.preview(removed.result, { ...changes, items: [], delete: { routes: ['watch'] } }).changed);
console.log(
  'PASS partial range inheritance, route and generator exchange, bad point, copy remap and removal cascade'
);

assert.deepEqual(L.consume(L.spatialChecks(sc)), []);
const test = structuredClone(s),
  design = test.levelDesign;
design.levels[0].boundary = [
  [5, 5],
  [60, 5],
  [60, 42],
  [5, 42]
];
design.objects.find((o) => o.name === '巡游鱼 01').y = 27;
design.objects.find((o) => o.name === '巡游鱼 01').x = 31;
design.routes[0].points[1].x = 44;
Object.assign(design.generators[0], { source: 'point', x: 31, y: 27, gap: 6, areaId: '' });
const crates = design.objects.filter(
  (o) => o.capsuleId === sc.rows.find((r) => r.x === 24 && r.y === 15).capsuleId
);
crates[1].x = 24;
const issues = L.consume(L.spatialChecks(L.scene(test)));
for (const code of ['bounds', 'blocked-origin', 'overlap', 'blocked-route', 'spawn-short'])
  assert(
    issues.some((i) => i.code === code),
    code
  );
assert.equal(new Set(issues.map((i) => i.id)).size, issues.length);
assert.deepEqual(L.consume(L.spatialChecks(L.scene(test))), issues);
assert(Math.abs(issues.find((i) => i.code === 'blocked-route').point[0] - 41) < 0.5);
console.log(
  'PASS deterministic spatial issues, overlap, bounds, obstructed spawn and route intersection point'
);
const delta = L.specialExamples.dynamics().delta;
const apply = X.preview(s, delta);
assert.equal(apply.result.levelDesign.patrols[1].offset, 7);
assert.equal(apply.result.levelDesign.generators[0].min, 2);
assert.equal(L.scene(apply.result).rows.find((o) => o.name === '巡游鱼 01').ranges[0].radius, 9);
assert(!X.preview(apply.result, delta).changed);
const diverged = structuredClone(s);
diverged.levelDesign.patrols[1].offset = 12;
const review = X.preview(diverged, delta);
assert(review.conflicts.some((v) => JSON.stringify(v).includes('offset')));
assert.equal(review.result.levelDesign.patrols[1].offset, 12);
assert.equal(X.preview(blank(), L.specialExamples.dynamics().minimal).problems.length, 0);
console.log('PASS patrol, range and generator examples and field-level delta conflict protection');
