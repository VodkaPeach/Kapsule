const { assert, P, blank } = require('./support/level-model.cjs');
const B = window.SB,
  s = blank(),
  d = s.behavior;
const p = B.plan(d, '警戒巡逻'),
  m = p.mainId;
const [patrol, investigate, chase, search, back] = ['巡逻', '调查', '追踪', '搜索', '返回'].map((name, i) =>
  B.state(d, m, name, 200 * i)
);
const [sound, seen, lost, arrive, notice] = ['听见异响', '发现玩家', '失去目标', '到达路线', '收到警报'].map(
  (k) => B.event(d, p.id, k)
);
const distance = B.input(d, p.id, '距离', 'number', 6),
  limit = B.input(d, p.id, '听觉范围', 'number', 10);
const t = B.transition(d, patrol, investigate, {
  eventId: sound,
  condition: 'compare',
  inputId: distance.id,
  compareId: limit.id,
  op: 'lte'
});
const discover = B.transition(d, investigate, chase, { eventId: seen, priority: 90 });
B.transition(d, investigate, back, { trigger: 'timeout', seconds: 5, priority: 30 });
B.transition(d, chase, search, { eventId: lost, condition: 'manual', description: '确认玩家已离开视野' });
B.transition(d, search, back, { trigger: 'timeout', seconds: 4 });
B.transition(d, back, patrol, { eventId: arrive });
B.transition(d, patrol, back, { trigger: 'delay', eventId: notice, seconds: 3 });
B.step(d, investigate.id, 'during', '游向声源');
const sc = B.scene(d, m),
  saved = structuredClone(s);
let r = B.begin(sc),
  step = (event, advance = 0) => (r = B.tick(sc, r, { events: event ? [event] : [], advance }));
const first = r;
step(sound, 2);
assert.equal(r.at, investigate.id);
assert.equal(first.time, 0);
assert.equal(first.at, patrol.id);
step(seen, 2);
assert.equal(r.at, chase.id);
assert.match(r.log.at(-1).notes.join(' '), /取消.*3/);
step('', 3);
assert.equal(r.at, chase.id);
step(lost);
assert(r.pending);
assert.equal(r.at, chase.id);
r = B.respond(sc, r, false);
assert.equal(r.at, chase.id);
step(lost);
r = B.respond(sc, r, true);
assert.equal(r.at, search.id);
step('', 4);
assert.equal(r.at, back.id);
step(arrive, 3);
assert.equal(r.at, patrol.id);
assert.equal(r.time, 14);
assert.deepEqual(s, saved);
assert.deepEqual(P.normalize(s), s);
r = B.begin(sc, { values: new Map([[distance.id, 15]]) });
step(sound);
assert.equal(r.at, patrol.id);
assert.match(r.log.at(-1).reason, /15.*10/);
r = B.begin(sc);
step(sound);
step(seen, 5);
assert.equal(r.at, chase.id);
assert.match(r.log.at(-1).notes.join(' '), /30/);
discover.priority = 10;
r = B.begin(sc);
step(sound);
step(seen, 5);
assert.equal(r.at, back.id);
discover.priority = 90;
r = B.begin(sc);
step(notice);
assert.equal(r.at, patrol.id);
step('', 3);
assert.equal(r.at, back.id);
r = B.begin(sc);
step(notice);
step(sound, 1);
step('', 2);
assert.equal(r.at, investigate.id);
t.draft = true;
r = B.begin(sc);
step(sound);
assert.equal(r.at, patrol.id);
assert.match(r.log.at(-1).reason, /待完善/);
t.draft = false;
const emit = B.step(d, patrol.id, 'exit');
Object.assign(emit, { kind: 'emit', inputId: seen });
r = B.begin(B.scene(d, m));
r = B.tick(B.scene(d, m), r, { events: [sound] });
assert.equal(r.at, investigate.id);
r = B.tick(B.scene(d, m), r, {});
assert.equal(r.at, chase.id);
console.log(
  'PASS one transition per decision, conditions, draft, manual replies, delayed events, same-time priorities, timer cancellation and independent input'
);
const q = B.plan(d, '检查'),
  n = B.state(d, q.mainId, '持续巡逻'),
  z = B.state(d, q.mainId, '终止', 110, 0, { final: true });
assert(B.checks(s, q.mainId).some((c) => c.rule === 'unreachable'));
B.transition(d, n, z, { trigger: 'condition' });
assert.deepEqual(B.checks(s, q.mainId), []);
B.transition(d, n, n, { trigger: 'condition', priority: 50 });
const warnings = B.checks(s, q.mainId);
assert(warnings.some((c) => c.rule === 'tie'));
assert(warnings.some((c) => c.rule === 'cycle'));
B.review(d, warnings[0], 'ignore', '已知情况');
assert.equal(B.checks(s, q.mainId).find((c) => c.rule === warnings[0].rule).review.reason, '已知情况');
n.name = '更改设计';
assert(!B.checks(s, q.mainId).find((c) => c.rule === warnings[0].rule).review);
assert.deepEqual(P.normalize(s), s);
console.log(
  'PASS reachable final, legitimate patrol, priority ambiguity, automatic cycle, review expiry after design changes'
);

const loop = B.plan(d, '无条件折返'),
  a = B.state(d, loop.mainId, '调查'),
  b = B.state(d, loop.mainId, '返回');
B.transition(d, a, b, { trigger: 'condition' });
B.transition(d, b, a, { trigger: 'condition' });
const cycle = B.checks(s, loop.mainId).filter((c) => c.rule === 'cycle');
assert.equal(cycle.length, 2);
B.review(d, cycle[0], 'confirm', '有意的循环测试');
a.x += 500;
assert(B.checks(s, loop.mainId).some((c) => c.review));
const bool = B.input(d, loop.id, '有目标', 'flag', true);
B.transition(d, a, b, { condition: 'compare', inputId: bool.id, op: 'ne', compareId: bool.id });
const invalid = B.checks(s, loop.mainId).find((c) => c.rule === 'impossible');
assert(invalid);
B.review(d, invalid, 'ignore', '确认此路径不会被选择');
bool.value = false;
assert(!B.checks(s, loop.mainId).find((c) => c.rule === 'impossible').review);
assert.deepEqual(P.normalize(s), s);
console.log(
  'PASS all edges of an immediate loop, impossible comparisons and review scope independent of position'
);
