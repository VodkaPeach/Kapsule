'use strict';
const { assert, X, P, blank } = require('./support/level-model.cjs'),
  U = window.UID;
const sample = X.preview(blank(), structuredClone(require('../docs/ai/examples/minimal.ui.json'))).result;
const c = U.context(sample),
  n = U.nodes(c)[0];
const states = U.oxygenStates();
const display = U.create(c.design.uiDisplays, '独立仪表', {
  sources: { current: { kind: 'literal', value: 85 }, max: { kind: 'literal', value: 120 } },
  format: { kind: 'percent', precision: 0, showDelta: true, smooth: 1, delay: 0.3 },
  states
});
n.displayId = display.id;
const temp = { overrides: [{ displayId: n.displayId, values: { percent: 30 } }], elapsed: 0 };
const runtime = U.runtime();
const frame = (percent, now, flags = [], event = '') => {
  temp.overrides[0].values.percent = percent;
  temp.elapsed = now;
  temp.flags = flags;
  temp.event = event;
  return U.compose(U.context(sample, { preview: temp, runtime }))[0].a;
};
const a = frame(30, 0);
assert(a.states.includes('提醒'));
assert.equal(frame(15, 0.1).states[0], '提醒');
const danger = frame(14.99, 0.2);
assert.equal(danger.states[0], '危险');
assert.equal(danger.display.text, '15%');
assert.equal(danger.display.renderRatio, 0.3);
assert.equal(frame(16, 0.5).states[0], '危险');
assert.equal(frame(19.9, 1).states[0], '危险');
const safe = frame(20, 2);
assert.equal(safe.states[0], '提醒');
assert(safe.transitions.some((r) => r.type === 'leave' && r.name === '危险'));
assert.equal(frame(0, 2.1).states[0], '紧急');
assert.equal(frame(40, 4).states.length, 0);
const rule = U.create(display.states, '锁定提示', {
  when: [
    { key: 'flag', op: 'is', value: '锁定' },
    { key: 'event', op: 'is', value: '获得道具' }
  ],
  match: 'all',
  hold: 0.5,
  repeat: 1,
  priority: 80,
  values: { color: '#dddddd', alpha: 80 }
});
const p = (t, flag = true) => frame(10, t, flag ? ['锁定'] : [], '获得道具');
assert(!p(4.25).states.includes(rule.name));
const overlap = p(5);
assert.equal(overlap.color, '#dddddd');
assert.equal(overlap.alpha, 80);
assert(overlap.conflicts.includes('color'));
assert(p(5).transitions.every((t) => t.type !== 'enter'));
assert(p(6.2).transitions.some((t) => t.type === 'repeat' && t.name === rule.name));
assert(p(6.5, false).transitions.some((t) => t.type === 'leave' && t.name === rule.name));
assert.equal(U.formatValue(102, { kind: 'clock' }), '1:42');
assert.equal(U.formatValue(12999, { kind: 'short', precision: 1 }), '1.3万');
assert.equal(U.formatValue(12, { kind: 'segments', segments: 8 }, 32), '3/8');
assert.equal(U.formatValue(2.099, { precision: 1, unit: ' L', round: 'down' }), '2.0 L');
assert.equal(n.displayId, display.id);
assert.equal(P.normalize(sample).uiDesign.uiDisplays.length, 1);
const invalid = structuredClone(sample);
invalid.uiDesign.uiDisplays[0].states[0].values.color = 'red" onclick="alert(1)';
assert.throws(() => P.normalize(invalid), /颜色/);
const out = X.preview(blank(), X.exportData(sample, 'ui'));
assert.deepEqual(out.problems, []);
assert.equal(U.compose(U.context(out.result))[0].a.sample, '71%');
console.log(
  'PASS raw hysteresis despite rounded visual, smooth ratio, priority, combined flag/event, hold, repeat, cancel, formats and exchange'
);
