'use strict';
const { X, blank, assert } = require('./level-model.cjs');
const B = window.SB;
function fishProfiles() {
  const f = B.testSample(),
    l = B.jointLevel();
  l.items.find((a) => a.id === 'fish').attrs.push(...f.items.find((a) => a.id === 'fish').attrs);
  l.objects.find((o) => o.id === 'fish-b').attrs['游速'] = '3.5';
  f.source = l.source;
  f.items = f.items.map((a) => l.items.find((b) => b.id === a.id) || a);
  const x = X.preview(X.preview(blank(), l).result, f);
  assert.deepEqual(x.problems, []);
  const s = x.result,
    d = s.behavior;
  const sample = d.behaviorExperiments[0],
    second = s.levelDesign.objects.find((a) => a.name === '巡游鱼 02');
  B.override(s, second, { values: [{ inputId: sample.inputId, value: 4 }] });
  return s;
}
module.exports = { fishProfiles };
