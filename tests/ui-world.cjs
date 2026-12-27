'use strict';
const { assert, L, P, X, ship } = require('./support/level-model.cjs'),
  U = window.UID;
const s = ship(),
  d = s.levelDesign;
const [player] = d.players;
const level = player.levelId;
const walk = new L.Walk(s, { playerId: player.id, vision: true });
const fish = walk.sc.rows.find((r) => r.ranges?.length && r.capsuleId && !walk.observe().visible.has(r.id));
const goal = walk.object([...walk.q.known][0]);
const original = structuredClone(s.levelDesign);
const config = {
  mode: 'map',
  levelId: level,
  playerId: player.id,
  zoom: 1,
  shape: 'circle',
  occlusion: 'known',
  orientation: 'north',
  fog: true,
  span: 24
};
const view = U.mapState(walk, config);
assert(!view.markers.some((m) => m.id === fish.id));
assert(view.markers.some((m) => m.id === goal.id));
assert(!U.mapState(walk, { ...config, expanded: true }).markers.some((m) => m.id === fish.id));
assert(!U.mapState(walk, { ...config, occlusion: 'visible' }).markers.some((m) => m.id === goal.id));
const hidden = U.projectWorld(
  walk,
  { ...config, mode: 'edge', objectId: fish.id },
  { w: 100, h: 42 },
  U.base
);
assert.equal(hidden.length, 0);
const points = U.projectWorld(
  walk,
  { ...config, mode: 'edge', objectId: goal.id },
  { w: 100, h: 42 },
  U.base
);
assert.equal(points.length, 1);
assert(points[0].edge);
assert(points[0].x <= U.base.w - U.base.right - 50 + 0.001);
assert(points[0].distance > 0);
assert.equal(
  U.projectWorld(
    walk,
    { ...config, mode: 'world', objectId: goal.id, maxDistance: 3 },
    { w: 100, h: 40 },
    U.base
  ).length,
  0
);
const live = walk.object(fish.id);
const close = new L.Walk(s, {
  playerId: player.id,
  vision: true,
  start: { x: live.x - 1, y: live.y, arc: 360 }
});
assert(close.observe().visible.has(fish.id));
assert(U.mapState(close, config).markers.some((m) => m.id === fish.id));
assert(
  U.projectWorld(
    close,
    { ...config, mode: 'follow', capsuleId: fish.capsuleId },
    { w: 60, h: 30 },
    U.base
  ).some((r) => r.objectId === fish.id)
);
assert.deepEqual(s.levelDesign, original);
const m = X.preview(s, structuredClone(require('../docs/ai/examples/minimal.ui.json'))).result,
  c = U.context(m);
const n = U.nodes(c)[0];
n.type = '地图';
n.worldId = U.create(c.design.uiWorlds, '沉船小地图', config).id;
const row = U.compose(c)[0];
assert(row.a.map.markers.length > 0);
assert(!row.a.map.markers.some((m) => m.id === fish.id));
assert.equal(P.normalize(m).uiDesign.uiWorlds.length, 1);
const other = U.context(
  X.preview(require('./support/level-model.cjs').blank(), X.exportData(m, 'ui')).result
);
assert(U.inspect(other).some((r) => r.type === '关卡' && r.severity === '未验证'));
console.log(
  'PASS level sight, known targets, hidden mobile actor, expanded map, edge clamp, fixed and group tracking, unverified external level'
);
