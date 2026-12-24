const assert = require('node:assert/strict');
global.window = {};
require('../assets/projects.js');
const { normalize, emptyCycle } = window.KapsuleProjects;
const old = {
  version: 4,
  meta: { title: 'test', updatedAt: new Date().toISOString() },
  groups: [],
  items: [],
  instances: [],
  systems: [],
  edges: [],
  viewport: { x: 0, y: 0, zoom: 1 },
  relationTypes: [{ id: 'type', name: 'T', color: '#113355' }]
};
const data = normalize({ ...old, snapshots: [{ id: 's', name: 'S', data: old }] });
assert.equal(old.version, 4);
assert.equal(data.snapshots[0].data.version, 5);
assert.deepEqual(data.cycle, emptyCycle());
data.cycle.phases.push({ id: 'p', name: 'stage', kind: 'normal', x: 0, y: 0, systems: [], capsules: [] });
data.cycle.loops.push({
  id: 'l',
  name: 'loop',
  color: '#334455',
  level: '微',
  start: 'p',
  parent: '',
  phases: ['p'],
  flows: [],
  defaults: []
});
assert.deepEqual(normalize(data), data);
data.cycle.loops[0].parent = 'l';
assert.throws(() => normalize(data), /层级/);
console.log('PASS v4 snapshot, v5 draft and cyclic parent rejection');
