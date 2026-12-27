'use strict';
const { X, P, blank, assert } = require('./support/level-model.cjs');
const path = require('node:path'),
  fs = require('node:fs');
const U = window.UID;
const simple = X.preview(blank(), require('../docs/ai/examples/delivery.ui.json')).result;
const pair = U.delivery(U.context(simple), simple.uiDesign.uiDeliveries[0]);
assert.deepEqual(
  pair.frames.map((f) => [f.screen.w, f.screen.h]),
  [
    [800, 450],
    [450, 800]
  ]
);
const initial = X.preview(blank(), require('../docs/ai/examples/flow.ui.json')).result;
const delta = require('../docs/ai/examples/delivery-delta.ui.json');
const result = X.preview(initial, delta);
assert(!result.problems.length);
const state = P.normalize(result.result),
  c = U.context(state);
assert(!X.preview(state, delta).changed);
const opt = c.design.uiDeliveries[0];
// Use the stable source keys from the example instead of publishing machine-local import IDs.
function fixture(doc) {
  let text = JSON.stringify(doc);
  for (const link of state.exchange.links) text = text.replaceAll(link.id, link.key);
  return JSON.parse(text);
}
const pkg = U.delivery(c, opt);
const output = fixture(U.engineData(pkg));
const [start, alert] = output.frames;
assert.deepEqual(alert.values[0].raw, { current: 6, max: 120 });
assert.equal(alert.values[0].ratio, 0.05);
assert.equal(alert.interaction.pageId, 'confirm');
assert.equal(alert.interaction.focus, 'cancel');
assert.deepEqual(alert.interaction.order, ['', 'bag', 'confirm', 'alert']);
assert.equal(alert.interaction.blocked.find((b) => b.pageId === 'bag').byPageId, 'confirm');
assert.equal(
  alert.layers
    .filter((t) => t.focused)
    .map((t) => t.id)
    .join(','),
  'cancel'
);
assert(output.verification.problems.some((p) => p.type === '文案' && p.result === '未验证'));
assert(output.verification.problems.some((p) => p.type === '试听' && p.result === '未验证'));
assert(output.verification.checks.some((p) => p.caseId === 'check' && p.result === '已通过'));
assert(output.integrations.some((o) => o.id === 'diver-tank' && o.kind === 'stock'));
assert.equal(output.pageSets.find((p) => p.id === start.pageSetId).pages.length, 4);
const ctx = pkg.frames[0].context,
  w = ctx.settings.walk;
const run = (cmd) => U.walkStep(ctx, w, cmd);
run({ type: 'nav', nav: 'confirm' });
run({ type: 'event', event: '缺氧' });
assert.equal(U.walkFrame(ctx, w).focus, alert.interaction.focus);
assert.equal(U.blocked(ctx, w, ctx.design.uiPages[0].id).name, '丢弃确认');
assert.deepEqual(fixture(U.walkOutcome(ctx, w)).stack, alert.expected.stack);
run({ type: 'nav', nav: 'back' });
assert.equal(U.walkFrame(ctx, w).focus, 'relic');
assert.deepEqual(fixture(U.walkOutcome(ctx, w)).stack, output.design.uiCases[0].expected.stack);
const many = structuredClone(opt);
many.situations = [
  ...c.design.uiPages.map((r) => ({ ...opt.situations[0], pageId: r.id })),
  { ...opt.situations[0], rotated: true }
];
const merged = U.engineData(U.delivery(c, many));
assert.equal(merged.pageSets.length, 2);
assert.equal(new Set(merged.frames.slice(0, 3).map((f) => f.pageSetId)).size, 1);
assert.notEqual(merged.frames.at(-1).pageSetId, merged.frames[0].pageSetId);
const rules = U.engineData(U.delivery(c, { ...opt, layout: 'rules' }));
assert(!rules.pageSets && !rules.frames.some((f) => f.layers || f.pageSetId));
assert.deepEqual(fixture(rules.frames[1].expected), alert.expected);
assert.throws(() => X.parse(output), /格式|文件|工作区/);
const file = path.join(__dirname, '../docs/ai/ui-runtime.example.json');
if (process.argv.includes('--write')) fs.writeFileSync(file, JSON.stringify(output, null, 2) + '\n');
assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), output);
console.log(
  'PASS reproducible runtime sample, gamepad confirm, alert priority, input blocking, back, checker and layout reuse'
);
