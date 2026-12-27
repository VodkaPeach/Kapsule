'use strict';
const { assert, blank, X, P } = require('./support/level-model.cjs');
const B = window.SB;

const s = X.preview(blank(), B.testSample()).result,
  d = s.behavior;
const plan = (name) => d.behaviorPlans.find((r) => r.name === name);
const act = (p) => d.machines.find((m) => m.id === p.mainId).initialId;
const swim = plan('游泳'),
  lamp = plan('照明');
const issue = (p, rule) => B.checks(s, p.mainId).find((c) => c.rule.startsWith(rule));
function pair(p, first, second) {
  const event = (key) => Object.assign(B.input(d, p.id, key), { sharedKey: key });
  const a = event(first),
    b = event(second);
  const step = (kind) => Object.assign(B.step(d, act(p), 'enter'), { kind });
  const wait = Object.assign(step('waitEvent'), { waitEventId: a.id });
  Object.assign(step('emit'), { inputId: b.id, receiver: 'self' });
  return wait;
}
const a = pair(swim, '收到灯号', '可以照明');
pair(lamp, '可以照明', '收到灯号');
B.validate(s);
for (const p of [swim, lamp]) {
  const v = issue(p, 'wait-pair');
  assert.equal(v.basis, '指定配置');
  assert.equal(v.category, '并行与中断');
  assert.equal(v.stateId, act(p));
}
a.deadline = 2;
for (const p of [swim, lamp]) assert(!issue(p, 'wait-pair'));
delete a.deadline;
B.find(d.behaviorInputs, a.waitEventId).sharedKey = '另一个回复';
assert(!issue(lamp, 'wait-pair'));
const gate = B.plan(d, '舱门开关检查');
const closed = B.state(d, gate.mainId, '关闭'),
  delay = B.state(d, gate.mainId, '开门中'),
  opened = B.state(d, gate.mainId, '通行');
const early = B.transition(d, closed, delay, { trigger: 'timeout', seconds: 1 });
const late = B.transition(d, closed, opened, { trigger: 'timeout', seconds: 3 });
assert.equal(issue(gate, 'preempted-time').transitionId, late.id);
assert.equal(issue(gate, 'end-check').basis, '需人工判断');
B.review(d, issue(gate, 'preempted-time'), 'confirm', '等待测试');
assert(issue(gate, 'preempted-time').review);
early.seconds = 2;
assert(!issue(gate, 'preempted-time').review);
early.condition = 'manual';
assert(!issue(gate, 'preempted-time'));
early.condition = 'always';
early.held = 4;
assert(!issue(gate, 'preempted-time'));
delete early.held;
early.secondsId = B.input(d, gate.id, '通行时长', 'time', 6).id;
assert(!issue(gate, 'preempted-time'));
const tree = B.plan(d, '分支测试', 'tree');
const node = (name, kind, parent) => B.node(d, tree.mainId, name, kind, parent?.id);
const root = node('回应', 'selector'),
  first = node('必定成功', 'succeed', root);
node('判断', 'action', first);
const second = node('其他情况', 'action', root);
assert.equal(issue(tree, 'shadowed-branch').focusId, second.id);
root.nodeType = 'sequence';
assert(!issue(tree, 'shadowed-branch'));
root.nodeType = 'weighted';
second.weight = 0;
assert.equal(issue(tree, 'zero-weight').focusId, second.id);
second.weightExpr = '1 + 1';
assert(!issue(tree, 'zero-weight'));
B.validate(s);
console.log(
  'PASS mutual waiting, earlier fixed timeout, review invalidation, unreachable branches and adjacent safe configurations'
);
