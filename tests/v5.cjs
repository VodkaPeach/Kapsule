const assert = require('node:assert/strict');
global.window = {};
require('../assets/level-model.js');
require('../assets/level-layout.js');
require('../assets/level-structure.js');
require('../assets/level-dynamics.js');
require('../assets/level-events.js');
require('../assets/level-analysis.js');
require('../assets/level-handoff.js');
require('../assets/level-walk-rules.js');
require('../assets/progression-model.js');
require('../assets/progression-rules.js');
require('../assets/progression-math.js');
require('../assets/progression-levels.js');
require('../assets/progression-effects.js');
require('../assets/progression-walk-design.js');
require('../assets/progression-walk-state.js');
require('../assets/progression-walk.js');
require('../assets/progression-walk-session.js');
require('../assets/progression-settlement.js');
require('../assets/progression-respec.js');
require('../assets/progression-walk-records.js');
require('../assets/progression-ledger.js');
require('../assets/progression-structure.js');
require('../assets/progression-routes.js');
require('../assets/progression-audit.js');
require('../assets/progression-cases.js');
require('../assets/progression-scope.js');
require('../assets/progression-merge.js');
require('../assets/progression-task.js');
require('../assets/progression-review.js');
require('../assets/progression-library.js');
require('../assets/progression-delivery.js');
require('../assets/progression-projection.js');
require('../assets/progression-engine.js');
require('../assets/progression-book.js');
require('../assets/economy-model.js');
require('../assets/economy-formula.js');
require('../assets/economy-values.js');
require('../assets/economy-tables.js');
require('../assets/economy-curves.js');
require('../assets/economy-plans.js');
require('../assets/economy-edits.js');
require('../assets/economy-sheets.js');
require('../assets/economy-dependencies.js');
require('../assets/economy-operations.js');
require('../assets/economy-inventory.js');
require('../assets/economy-production.js');
require('../assets/economy-rewards.js');
require('../assets/economy-calls.js');
require('../assets/economy-process.js');
require('../assets/economy-routes.js');
require('../assets/economy-run.js');
require('../assets/economy-scenarios.js');
require('../assets/economy-sampling.js');
require('../assets/economy-decisions.js');
require('../assets/economy-session.js');
require('../assets/economy-campaign.js');
require('../assets/economy-statistics.js');
require('../assets/economy-statement.js');
require('../assets/economy-experiments.js');
require('../assets/economy-validation.js');
require('../assets/economy-batches.js');
require('../assets/economy-checks.js');
require('../assets/economy-slices.js');
require('../assets/economy-analysis.js');
require('../assets/economy-study-model.js');
require('../assets/economy-search.js');
require('../assets/economy-optimizer.js');
require('../assets/economy-boundary.js');
require('../assets/economy-sensitivity.js');
require('../assets/economy-comparison.js');
require('../assets/economy-sample.js');
require('../assets/economy-lab-sample.js');
require('../assets/economy-workshop-sample.js');
require('../assets/economy-voyage-sample.js');
require('../assets/economy-fleet-sample.js');
require('../assets/economy-study-sample.js');
require('../assets/economy-requests.js');
require('../assets/economy-proposals.js');
require('../assets/economy-trials.js');
require('../assets/economy-evidence.js');
require('../assets/economy-generation.js');
require('../assets/economy-material.js');
require('../assets/economy-selection.js');
require('../assets/economy-pending.js');
require('../assets/economy-delivery-model.js');
require('../assets/economy-delivery-sample.js');
require('../assets/economy-engine.js');
require('../assets/economy-contract.js');
require('../assets/economy-compare.js');
require('../assets/economy-report.js');
require('../assets/economy-document.js');
require('../assets/economy-plates.js');
require('../assets/economy-reader.js');
require('../assets/behavior-model.js');
require('../assets/behavior-validation.js');
require('../assets/behavior-charts.js');
require('../assets/behavior-formula.js');
require('../assets/behavior-tree.js');
require('../assets/behavior-rules.js');
require('../assets/behavior-rule-checks.js');
require('../assets/behavior-timing.js');
require('../assets/behavior-invoke.js');
require('../assets/behavior-hierarchy.js');
require('../assets/behavior-combination.js');
require('../assets/behavior-data.js');
require('../assets/behavior-decisions.js');
require('../assets/behavior-senses.js');
require('../assets/behavior-targets.js');
require('../assets/behavior-parallel.js');
require('../assets/behavior-derive.js');
require('../assets/behavior-lab-model.js');
require('../assets/behavior-test-model.js');
require('../assets/behavior-joint-model.js');
require('../assets/behavior-dependencies.js');
require('../assets/behavior-versions.js');
require('../assets/behavior-advanced-sample.js');
require('../assets/behavior-run.js');
require('../assets/behavior-checks.js');
require('../assets/behavior-layout.js');
require('../assets/behavior-test-sample.js');
require('../assets/behavior-lab-sample.js');
require('../assets/behavior-simulation.js');
require('../assets/behavior-sim-space.js');
require('../assets/behavior-sim-channels.js');
require('../assets/behavior-sim-states.js');
require('../assets/behavior-sim-steps.js');
require('../assets/behavior-sim-calls.js');
require('../assets/behavior-navigation.js');
require('../assets/behavior-joint.js');
require('../assets/behavior-joint-slice.js');
require('../assets/behavior-history.js');
require('../assets/behavior-cases.js');
require('../assets/behavior-experiment.js');
require('../assets/behavior-joint-sample.js');
require('../assets/behavior-sample.js');
require('../assets/writing-model.js');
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
assert.equal(data.snapshots[0].data.version, 12);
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
const next = normalize({ ...old, version: 5, cycle: emptyCycle() });
assert.equal(next.version, 12);
next.exchange = { source: 'test', links: [], records: [], pending: [] };
next.controls = {
  plans: [
    {
      id: 'p',
      name: 'scheme',
      scenes: [],
      bindings: [],
      backgrounds: {
        '': { id: 'pic', x: 0, y: 0, left: 0, right: 0, top: 0, bottom: 0, scale: 100, alpha: 100 }
      }
    }
  ],
  missing: { pic: '底图' }
};
assert.deepEqual(normalize(next), next);
assert.throws(() => normalize({ ...next, version: 5 }), /缺少底图/);
assert.throws(() => normalize({ ...next, exchange: { links: 1 } }), /交换记录/);
console.log('PASS v5 migration, v6 placeholder and exchange integrity');
