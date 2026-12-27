const assert = require('node:assert/strict');
global.window = {};
require('../../assets/level-model.js');
require('../../assets/level-structure.js');
require('../../assets/level-dynamics.js');
require('../../assets/level-events.js');
require('../../assets/level-analysis.js');
require('../../assets/level-handoff.js');
require('../../assets/level-geometry.js');
require('../../assets/level-layout.js');
require('../../assets/level-versions.js');
require('../../assets/level-space.js');
require('../../assets/level-patrol.js');
require('../../assets/level-spawn.js');
require('../../assets/level-spatial-checks.js');
require('../../assets/level-walk-rules.js');
require('../../assets/level-walk-space.js');
require('../../assets/level-walk.js');
require('../../assets/level-walk-events.js');
require('../../assets/level-walk-motion.js');
require('../../assets/level-walk-time.js');
require('../../assets/level-report.js');
require('../../assets/level-cases.js');
require('../../assets/level-path.js');
require('../../assets/level-rule-checks.js');
require('../../assets/level-analysis-checks.js');
require('../../assets/level-task.js');
require('../../assets/level-scope.js');
require('../../assets/level-constraints.js');
require('../../assets/level-review.js');
require('../../assets/level-delivery.js');
require('../../assets/level-engine.js');
require('../../assets/level-sheets.js');
require('../../assets/progression-model.js');
require('../../assets/progression-rules.js');
require('../../assets/progression-math.js');
require('../../assets/progression-levels.js');
require('../../assets/progression-effects.js');
require('../../assets/progression-walk-design.js');
require('../../assets/progression-walk-state.js');
require('../../assets/progression-walk.js');
require('../../assets/progression-walk-session.js');
require('../../assets/progression-settlement.js');
require('../../assets/progression-respec.js');
require('../../assets/progression-walk-records.js');
require('../../assets/progression-ledger.js');
require('../../assets/progression-structure.js');
require('../../assets/progression-routes.js');
require('../../assets/progression-audit.js');
require('../../assets/progression-cases.js');
require('../../assets/progression-scope.js');
require('../../assets/progression-merge.js');
require('../../assets/progression-task.js');
require('../../assets/progression-review.js');
require('../../assets/progression-library.js');
require('../../assets/progression-delivery.js');
require('../../assets/progression-projection.js');
require('../../assets/progression-engine.js');
require('../../assets/progression-book.js');
require('../../assets/economy-model.js');
require('../../assets/economy-formula.js');
require('../../assets/economy-values.js');
require('../../assets/economy-tables.js');
require('../../assets/economy-curves.js');
require('../../assets/economy-plans.js');
require('../../assets/economy-edits.js');
require('../../assets/economy-sheets.js');
require('../../assets/economy-dependencies.js');
require('../../assets/economy-operations.js');
require('../../assets/economy-inventory.js');
require('../../assets/economy-production.js');
require('../../assets/economy-rewards.js');
require('../../assets/economy-calls.js');
require('../../assets/economy-process.js');
require('../../assets/economy-routes.js');
require('../../assets/economy-run.js');
require('../../assets/economy-scenarios.js');
require('../../assets/economy-sampling.js');
require('../../assets/economy-decisions.js');
require('../../assets/economy-session.js');
require('../../assets/economy-campaign.js');
require('../../assets/economy-statistics.js');
require('../../assets/economy-statement.js');
require('../../assets/economy-experiments.js');
require('../../assets/economy-validation.js');
require('../../assets/economy-batches.js');
require('../../assets/economy-checks.js');
require('../../assets/economy-slices.js');
require('../../assets/economy-analysis.js');
require('../../assets/economy-study-model.js');
require('../../assets/economy-search.js');
require('../../assets/economy-optimizer.js');
require('../../assets/economy-boundary.js');
require('../../assets/economy-sensitivity.js');
require('../../assets/economy-comparison.js');
require('../../assets/economy-sample.js');
require('../../assets/economy-lab-sample.js');
require('../../assets/economy-workshop-sample.js');
require('../../assets/economy-voyage-sample.js');
require('../../assets/economy-fleet-sample.js');
require('../../assets/economy-study-sample.js');
require('../../assets/economy-requests.js');
require('../../assets/economy-proposals.js');
require('../../assets/economy-trials.js');
require('../../assets/economy-evidence.js');
require('../../assets/economy-generation.js');
require('../../assets/economy-material.js');
require('../../assets/behavior-model.js');
require('../../assets/behavior-validation.js');
require('../../assets/behavior-charts.js');
require('../../assets/behavior-formula.js');
require('../../assets/behavior-tree.js');
require('../../assets/behavior-rules.js');
require('../../assets/behavior-rule-checks.js');
require('../../assets/behavior-timing.js');
require('../../assets/behavior-invoke.js');
require('../../assets/behavior-hierarchy.js');
require('../../assets/behavior-combination.js');
require('../../assets/behavior-data.js');
require('../../assets/behavior-decisions.js');
require('../../assets/behavior-senses.js');
require('../../assets/behavior-targets.js');
require('../../assets/behavior-parallel.js');
require('../../assets/behavior-derive.js');
require('../../assets/behavior-lab-model.js');
require('../../assets/behavior-test-model.js');
require('../../assets/behavior-joint-model.js');
require('../../assets/behavior-versions.js');
require('../../assets/behavior-advanced-sample.js');
require('../../assets/behavior-run.js');
require('../../assets/behavior-checks.js');
require('../../assets/behavior-layout.js');
require('../../assets/behavior-test-sample.js');
require('../../assets/behavior-lab-sample.js');
require('../../assets/behavior-simulation.js');
require('../../assets/behavior-sim-space.js');
require('../../assets/behavior-sim-channels.js');
require('../../assets/behavior-sim-states.js');
require('../../assets/behavior-sim-steps.js');
require('../../assets/behavior-sim-calls.js');
require('../../assets/behavior-navigation.js');
require('../../assets/behavior-joint.js');
require('../../assets/behavior-joint-slice.js');
require('../../assets/behavior-history.js');
require('../../assets/behavior-cases.js');
require('../../assets/behavior-experiment.js');
require('../../assets/behavior-joint-sample.js');
require('../../assets/behavior-sample.js');
require('../../assets/projects.js');
require('../../assets/level-sample.js');
for (const name of [
  'format',
  'match',
  'merge',
  'history',
  'graph',
  'cycle',
  'mapping',
  'devices',
  'delta',
  'level',
  'economy',
  'behavior'
])
  require('../../assets/exchange-' + name + '.js');
require('../../assets/exchange-progression.js');
require('../../assets/behavior-instance-task.js');
require('../../assets/behavior-task.js');
const { WorkspaceIO: X, LD: L, KapsuleProjects: P } = window;
const old = (version = 6) => ({
  version,
  meta: { title: '升级样本', updatedAt: '2020-01-01T00:00:00Z' },
  viewport: { x: 0, y: 0, zoom: 1 },
  groups: [],
  items: [],
  edges: [],
  instances: [],
  systems: [],
  cycle: P.emptyCycle(),
  relationTypes: [{ id: 'r', name: '依赖', color: '#115599' }]
});
const blank = () => P.normalize(old());
const ship = () => X.preview(blank(), L.ship()).result;
module.exports = { X, L, P, assert, old, blank, ship };
