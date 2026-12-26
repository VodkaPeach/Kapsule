const { assert } = require('./support/level-model.cjs');
require('../assets/behavior-geometry.js');
const B = window.SB,
  d = B.empty(),
  plan = B.plan(d, '布线'),
  m = plan.mainId;
const ui = { density: 'normal', labels: 'event', showNotes: true };
const head = B.state(d, m, '巡逻', 0, 0),
  block = B.state(d, m, '调查', 310, 0),
  end = B.state(d, m, '追踪', 620, 0);
const event = B.event(d, plan.id, '听见异响');
const line = B.transition(d, head, end, { eventId: event });
const plot = () => B.geometry(B.scene(d, m), ui);
for (const [x, y] of [
  [310, 0],
  [0, 280],
  [310, 280]
]) {
  block.x = x;
  block.y = y;
  end.y = y;
  const g = plot(),
    r = g.rects.get(block.id),
    path = g.lines[0].points;
  for (let j = 1; j < path.length; j++)
    for (let a = 0; a <= 1; a += 0.02) {
      const [x, y] = path[j].map((p, k) => p * a + path[j - 1][k] * (1 - a));
      assert(!B.inside(r, x, y, 4));
    }
  assert(!B.intersects(g.lines[0].box, r));
}
B.transition(d, head, end, { eventId: event });
B.transition(d, end, head, { eventId: event });
B.transition(d, head, head, { eventId: event });
const g = plot();
assert.equal(new Set(g.lines.map((t) => JSON.stringify(t.points))).size, 4);
for (const a of g.lines) assert.equal(B.hit(g, B.center(a.box), 1)?.id, a.t.id);
line.bends = [
  [226, 176],
  [430, 190]
];
assert.deepEqual(plot().lines[0].points.slice(1, -1), line.bends);
const before = plot(),
  after = B.moving(
    before,
    new Map([
      [head.id, { x: 30, y: 10 }],
      [end.id, { x: end.x + 30, y: end.y + 10 }]
    ])
  );
assert.deepEqual(after.lines[0].points[1], [256, 186]);
assert.deepEqual(line.bends[0], [226, 176]);
const value = B.input(d, plan.id, '距离', 'number', 2);
Object.assign(line, { condition: 'compare', inputId: value.id, op: 'lte', value: 5 });
Object.assign(B.step(d, line.id, 'effect'), { kind: 'set', inputId: value.id, value: 4 });
ui.density = 'detail';
ui.labels = 'steps';
assert(plot().nodes[0].info.includes('条件 · 距离 ≤ 5'));
assert.equal(plot().lines[0].label, '距离 ← 4');
console.log(
  'PASS obstacle detours, parallel, reverse and self edges, labels, bends, drag preview and detail density'
);
