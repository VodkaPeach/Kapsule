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
require('../assets/ui-model.js');
require('../assets/ui-controls.js');
require('../assets/ui-layout.js');
require('../assets/ui-relations.js');
require('../assets/ui-library.js');
require('../assets/ui-arrange.js');
require('../assets/ui-audit.js');
require('../assets/ui-resources.js');
require('../assets/ui-relink.js');
require('../assets/ui-values.js');
require('../assets/ui-states.js');
require('../assets/ui-world.js');
require('../assets/ui-pages.js');
require('../assets/ui-focus.js');
require('../assets/ui-walk.js');
require('../assets/ui-input.js');
require('../assets/ui-motion.js');
require('../assets/ui-feedback.js');
require('../assets/ui-teaching.js');
require('../assets/ui-typeset.js');
require('../assets/ui-copy.js');
require('../assets/ui-language.js');
require('../assets/ui-glyphs.js');
require('../assets/ui-checks.js');
require('../assets/ui-scope.js');
require('../assets/ui-differences.js');
require('../assets/ui-task.js');
require('../assets/ui-versions.js');
require('../assets/ui-delivery.js');
require('../assets/ui-engine.js');
require('../assets/ui-documents.js');
for(const name of ['model','library','review','validation','exchange']) require('../assets/writing-'+name+'.js');
require('../assets/projects.js');
require('../assets/exchange-format.js');
require('../assets/exchange-match.js');
require('../assets/exchange-merge.js');
require('../assets/exchange-history.js');
require('../assets/exchange-graph.js');
require('../assets/exchange-cycle.js');
require('../assets/exchange-mapping.js');
require('../assets/exchange-devices.js');
require('../assets/exchange-interface.js');
require('../assets/exchange-delta.js');
require('../assets/level-scope.js');
require('../assets/exchange-behavior.js');
require('../assets/exchange-level.js');
require('../assets/exchange-progression.js');
require('../assets/exchange-economy.js');
require('../assets/behavior-instance-task.js');
require('../assets/behavior-review.js');
require('../assets/behavior-evidence.js');
require('../assets/behavior-delivery.js');
require('../assets/behavior-documents.js');
require('../assets/behavior-salvage.js');
require('../assets/behavior-scope.js');
require('../assets/behavior-destination.js');
require('../assets/behavior-task.js');
const X = window.WorkspaceIO;
const example = (w, k = 'full') => structuredClone(require('../docs/ai/examples/' + k + '.' + w + '.json'));
for (const w of Object.keys(X.names))
  for (const k of ['minimal', 'full', 'delta']) assert.equal(X.parse(example(w, k)).workspace, w);
assert.throws(() => X.parse({ version: 5 }), /工程/);
assert.throws(() => X.parse({ ...example('cycle'), version: 3 }), /版本/);
const invalid = example('graph');
invalid.systems[0].nodeIds = ['b'];
assert.throws(() => X.parse(invalid), /跨系统/);
const dup = example('mapping');
dup.plans[0].bindings.push(dup.plans[0].bindings[0]);
assert.throws(() => X.parse(dup), /重复/);
console.log('PASS workspace v1 examples, cross-boundary, duplicate and version errors');
const empty = () =>
  window.KapsuleProjects.normalize({
    version: 6,
    meta: { title: 'test', updatedAt: new Date().toISOString() },
    cycle: window.KapsuleProjects.emptyCycle(),
    viewport: { x: 0, y: 0, zoom: 1 },
    items: [],
    groups: [],
    instances: [],
    systems: [],
    edges: [],
    relationTypes: [{ id: 'r', name: '依赖', color: '#2563eb' }]
  });
const sample = empty();
sample.items = [{ id: 'O', title: '氧气' }];
const g = X.parse(example('graph'));
assert.equal(X.match(sample, g).resolve('items', 'air'), 'O');
sample.items.push({ id: 'O2', title: '氧气' });
assert(X.match(sample, g).problems.length);
sample.exchange = {
  source: 'local',
  links: [{ source: g.source, kind: 'items', key: 'air', id: 'O2', base: {} }]
};
sample.items[1].title = '改名';
assert.equal(X.match(sample, g).resolve('items', 'air'), 'O2');
assert.notEqual(X.match(sample, g, { copy: true }).resolve('items', 'air'), 'O2');
console.log('PASS matching, competing names, persistent origin, independent copy');
const file = {
  type: 'kapsule-workspace',
  version: 1,
  workspace: 'graph',
  source: 'demo',
  items: [{ id: 'a', title: '气瓶' }]
};
const first = X.preview(empty(), file).result;
assert(!X.preview(first, file).changed);
first.items[0].title = '本地名称';
const correction = { ...file, items: [{ id: 'a', title: '外部名称', notes: '建议' }] };
const conflict = X.preview(first, correction);
assert.equal(conflict.conflicts.length, 1);
assert.equal(conflict.result.items[0].notes, '建议');
assert.equal(
  X.preview(first, correction, { decisions: { [conflict.conflicts[0].t]: 'remote' } }).result.items[0].title,
  '外部名称'
);
const gone = X.preview(first, { ...file, mode: 'delta', items: [], delete: { items: ['a'] } }).result;
assert(!X.preview(gone, file).result.items.length);
assert(X.preview(gone, correction).conflicts.length);
assert.throws(() => X.preview(first, { ...file, scope: 'selection' }, { mode: 'replace' }), /替换/);
console.log('PASS three-way fields, deletion, replay, scope protection');
let journal = empty();
journal.snapshots = [{ id: 'manual', name: '手动', data: empty() }];
for (let i = 0; i < 21; i++) {
  const change = { ...file, items: [{ id: 'a', title: String(i) }] };
  journal = X.commitData(journal, X.preview(journal, change));
  assert.equal(X.commitData(journal, X.preview(journal, change)), journal);
}
assert.equal(journal.snapshots.length, 21);
assert.equal(journal.exchange.records.length, 21);
assert.equal(journal.snapshots.at(-1).id, 'manual');
assert.equal(journal.snapshots[0].data.items[0].title, '19');
assert.deepEqual(window.KapsuleProjects.normalize(journal), journal);
console.log('PASS 21 transactions, manual snapshot retained, no duplicate log');
const graph = X.preview(empty(), example('graph')).result;
const part = X.exportData(graph, 'graph', { scope: 'selection', ids: [graph.instances[0].id] });
assert.equal(part.systems.length, 0);
assert.equal(part.items.length, 1);
const expanded = X.exportData(graph, 'graph', {
  scope: 'selection',
  ids: [graph.instances[0].id],
  expand: true
});
assert.equal(expanded.edges.length, 1);
assert.equal(expanded.systems.length, 1);
assert(!X.preview(graph, example('graph')).changed);
assert(!X.preview(graph, part).changed);
assert.equal(X.preview(empty(), expanded).result.edges[0].direction, 'forward');
console.log('PASS graph selection, systems, layout, preservation and repeat');
const cycle = X.preview(empty(), example('cycle')).result;
assert.equal(cycle.exchange.pending.length, 1);
const together = X.preview(cycle, example('graph')).result;
assert.equal(together.exchange.pending.length, 0);
const exported = X.exportData(together, 'cycle', { attachments: together.systems.map((r) => r.id) });
assert.equal(X.preview(empty(), exported).result.systems.length, 0);
assert.equal(X.preview(empty(), exported, { attachments: exported.attachments }).result.systems.length, 1);
assert(!X.preview(together, X.exportData(together, 'cycle')).changed);
console.log('PASS delayed system resolution, explicit attachments and cycle round trip');
const planFile = example('mapping');
delete planFile.plans[0].nodes;
const planState = X.preview(empty(), planFile).result;
const mapped = X.exportData(planState, 'mapping');
assert.equal(mapped.plans[0].bindings[0].changes.s, null);
assert.deepEqual(mapped.plans[0].bindings[0].base.targets, [mapped.items[0].id]);
assert(!X.preview(planState, mapped).changed);
assert.equal(X.preview(empty(), mapped).result.controls.plans[0].bindings.length, 3);
console.log('PASS editable mappings, remapped targets, disabled scene and replay');
const ring = structuredClone(cycle.cycle);
ring.loops.push({ ...ring.loops[0], level: '外', id: 'outer' });
X.arrange(ring, new Set(ring.phases.map((p) => p.id)));
assert.equal(new Set(ring.phases.map((p) => [p.x, p.y].join())).size, ring.phases.length);
console.log('PASS shared phase layout');
const mobile = example('mapping');
mobile.media = [{ id: 'logo', name: '图标', data: 'data:image/png;base64,AAAA' }];
mobile.plans[0].nodes[0].icon = 'logo';
mobile.plans[0].nodes.push(
  { id: 'stick', type: '固定摇杆' },
  { id: 'hud', type: '血条', hud: true },
  { id: 'fixed', type: '方形', x: 480, y: 320, locked: true }
);
const device = X.preview(empty(), mobile).result;
const [button, stick, hud, locked] = device.controls.plans[0].nodes;
assert(stick.x < button.x && hud.y < stick.y);
assert(!X.preview(device, mobile).changed);
assert.equal(X.preview(device, mobile, { layout: 'reset' }).result.controls.plans[0].nodes[3].x, locked.x);
const light = X.exportData(device, 'mapping', { light: true });
assert(!light.media[0].data);
const small = X.preview(empty(), light).result;
assert.equal(Object.values(small.controls.missing)[0], '图标');
const complete = X.preview(small, X.exportData(device, 'mapping')).result;
assert.deepEqual(Object.values(complete.controls.media), [mobile.media[0].data]);
console.log('PASS safe area, locked positions, light export and media recovery');
for (const w of Object.keys(X.names)) {
  const base = X.preview(empty(), example(w)).result;
  const next = structuredClone(base);
  next.snapshots = [{ id: 'baseline', data: base }];
  if(w==='writing'){
    next.writing.entries[0].title='新名';
    for (const opt of [{snapshot:'baseline'},{origin:example(w).source}]){
      const patch=X.delta(next,w,opt);
      assert.deepEqual(patch,X.delta(next,w,opt));
      assert.equal(patch.entries.length,1);
      assert.equal(patch.texts.length,0);
      const received=X.preview(base,patch,{accept:['entries/oxygen']});
      assert.deepEqual(received.problems,[]);
      assert.equal(received.result.writing.entries[0].title,'新名');
      assert.equal(received.result.writing.decisions.length,0);
      assert(!X.preview(received.result,patch).changed);
    }
    continue;
  }
  const collection = { ui: 'uiPlans', progression: 'growthGraphs', economy: 'ecModels', behavior: 'behaviorPlans', level: 'levels', cycle: 'phases', graph: 'items', mapping: 'plans' }[w];
  const obj = (s) => X.rows(s)[collection][0];
  const key = w === 'graph' ? 'title' : 'name';
  (next[collection] || next.uiDesign[collection] || next.cycle[collection] || next.levelDesign[collection] || next.economy[collection] || next.behavior[collection] || next.progression[collection] ||
    next.controls[collection])[0][key] = '新名';
  for (const opt of [{ snapshot: 'baseline' }, { origin: example(w).source }]) {
    const patch = X.delta(next, w, opt);
    assert.deepEqual(patch, X.delta(next, w, opt));
    const back = X.preview(base, patch);
    assert.deepEqual(back.problems, []);
    assert.equal(obj(back.result)[key], '新名');
    assert(!X.preview(back.result, patch).changed);
  }
}
const updated = structuredClone(cycle);
updated.cycle.phases.push({
  id: 'buy',
  name: '购买',
  x: 20,
  y: 80,
  kind: 'normal',
  systems: [],
  capsules: []
});
updated.cycle.loops[0].phases.push('buy');
const patch = X.delta(updated, 'cycle', { origin: 'demo-cycle' });
assert.deepEqual(patch.loops[0].phases, ['搜', '撤', 'buy']);
assert.equal(X.preview(cycle, patch).result.cycle.phases.length, 3);
console.log('PASS snapshot and source deltas, local references and replay');
const shared = structuredClone(cycle);
const primary = shared.cycle.loops[0];
shared.cycle.loops.push({ ...primary, id: 'outside', name: '外部循环' });
const local = X.exportData(shared, 'cycle', { scope: 'loops', ids: [primary.id] });
local.phases[0].name = '另一种搜索';
const guarded = X.preview(shared, local);
assert(guarded.conflicts[0].label.includes('外部循环'));
const strategy = guarded.conflicts[0];
assert.equal(
  X.preview(shared, local, { decisions: { [strategy.t]: 'remote' } }).result.cycle.phases[0].name,
  '另一种搜索'
);
assert.equal(
  X.preview(shared, local, { decisions: { [strategy.t]: 'local' } }).result.cycle.phases[0].name,
  '搜索'
);
const split = X.preview(shared, local, { matches: { [strategy.split]: '@new' } });
assert.deepEqual(split.problems, []);
assert.equal(split.result.cycle.phases.length, 3);
assert.notEqual(split.result.cycle.loops[0].phases[0], primary.phases[0]);
assert.deepEqual(split.result.cycle.loops[1], shared.cycle.loops[1]);
assert.deepEqual(split.result.cycle.flows.slice(0, 2), shared.cycle.flows);
assert(!X.preview(split.result, local).changed);
console.log('PASS shared phase, independent flow copy and scoped links');
const duplicated = structuredClone(device);
const pic = Object.keys(duplicated.controls.media)[0];
duplicated.controls.media.background = duplicated.controls.media[pic];
duplicated.controls.plans[0].backgrounds = { '': { id: 'background' } };
const packed = X.exportData(duplicated, 'mapping');
assert.equal(packed.media.filter((a) => a.data).length, 1);
assert.equal(X.preview(empty(), packed).result.controls.plans[0].nodes.length, 4);
assert.throws(() => X.parse({ ...packed, media: [{ id: 'a', sameAs: 'b' }] }), /重复素材/);
console.log('PASS media deduplication with separate icon and background identities');
const own = structuredClone(device);
own.controls.plans[0].bindings[0].base.trigger = '长按';
const theirs = structuredClone(mobile);
theirs.plans[0].bindings[1].base.trigger = '双击';
const combined = X.preview(own, theirs);
assert.deepEqual(combined.problems, []);
assert.deepEqual(
  combined.result.controls.plans[0].bindings.map((b) => b.base.trigger),
  ['长按', '双击', '单击']
);
theirs.plans[0].bindings[0].base.trigger = '滑动';
assert(X.preview(own, theirs).conflicts.length);
console.log('PASS concurrent edits to two bindings and competing edits to one binding');
const selfDelete = {
  ...X.defaults,
  mode: 'delta',
  source: first.exchange.source,
  workspace: 'graph',
  delete: { items: [first.items[0].id] }
};
const deleted = X.preview(first, selfDelete).result;
const replay = X.preview(deleted, selfDelete);
assert.deepEqual(replay.problems, []);
assert(!replay.changed);
const unlinked = example('graph');
delete unlinked.source;
const external = X.preview(empty(), unlinked).result;
assert(!X.preview(external, unlinked).changed);
const replica = X.preview(external, unlinked, { copy: true }).result;
assert.equal(replica.instances.length, 4);
assert.deepEqual(replica.instances.slice(0, 2), external.instances);
assert.notEqual(replica.instances[2].x, external.instances[0].x);
assert(!X.preview(replica, unlinked).changed);
console.log('PASS deletion replay, anonymous input and independent copy without overlap');
const multi = structuredClone(device);
const one = multi.controls.plans[0];
multi.controls.plans.push({ ...structuredClone(one), id: 'two', name: '另一方案' });
const subset = X.exportData(multi, 'mapping', { scope: 'plans', ids: [one.id] });
subset.items[0].title = '潜行';
subset.media[0].name = '另一图标';
const review = X.preview(multi, subset);
assert.equal(review.conflicts.filter((r) => r.split).length, 2);
for (const choice of ['local', 'remote', 'split']) {
  const options =
    choice === 'split'
      ? { matches: Object.fromEntries(review.conflicts.map((a) => [a.split, '@new'])) }
      : { decisions: Object.fromEntries(review.conflicts.map((a) => [a.t, choice])) };
  const result = X.preview(multi, subset, options);
  assert.deepEqual(result.problems, []);
  const [first, other] = result.result.controls.plans;
  const target = (p) => result.result.items.find((a) => a.id === p.bindings[0].base.targets[0]);
  assert.equal(target(first).title, choice === 'local' ? '下潜' : '潜行');
  assert.equal(target(other).title, choice === 'remote' ? '潜行' : '下潜');
  assert.equal(first.nodes[0].icon === other.nodes[0].icon, choice !== 'split');
  assert.equal(
    result.result.controls.mediaNames[other.nodes[0].icon],
    choice === 'remote' ? '另一图标' : '图标'
  );
}
const oldPlan = structuredClone(multi);
oldPlan.controls.plans[1].name = '范围外';
const single = X.exportData(oldPlan, 'mapping', { scope: 'plans', ids: [one.id] });
single.plans[0].name = '替换当前方案';
assert.equal(X.preview(oldPlan, single, { mode: 'replace' }).result.controls.plans[1].name, '范围外');
const gonePlan = X.preview(oldPlan, { ...single, scope: 'all' }, { mode: 'replace' });
assert.equal(gonePlan.result.controls.plans.length, 1);
assert(gonePlan.changes.some((a) => a.k === 'plans' && a.action === '删除'));
console.log('PASS all three shared item/media choices and partial versus whole replacement');
