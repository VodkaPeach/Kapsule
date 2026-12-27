'use strict';
const { X, blank, assert } = require('./support/level-model.cjs'),
  E = window.EC;
const b = blank(),
  s = X.commitData(b, X.preview(b, E.deliverySample())),
  d = s.economy,
  cfg = d.ecDeliveries[0];
d.ecBatches[0].notes = '仅限内部查看';
s.items[0].notes = '不要分享';
const spec = { ...d.ecBatches[0], runs: 12, rounds: 3 },
  rows = E.experiments(s, spec).rows;
const archive = {
  meta: { name: '原版经营', engine: 'experiments', state: 'done' },
  payload: { design: s, spec, engine: 'experiments' },
  rows
};
const opt = {
  name: '回收与补给',
  metrics: ['profit', 'interrupted'],
  segments: 8,
  samples: '2,4',
  detail: true
};
const before = structuredClone(s);
const report = E.deliveryReport(s, opt, [archive]);
assert.equal(report.name, opt.name);
assert.equal(report.models.length, d.ecModels.length);
assert.deepEqual(
  report.models.slice(-2).map((a) => a.net),
  [27, 28]
);
assert.equal(report.tables[0].rows[2].values[3], 45.5);
assert(report.curves[0].samples.some((a) => a.x === 20 && a.y === 1.3));
assert(report.definitions.find((r) => r.name === '可售收入').formula.includes('回收率'));
assert.equal(report.plans[1].changes.find((a) => a.name === '回收率').after, '75%');
assert.equal(report.plans[2].changes.find((a) => a.name === '回收率').after, '95%');
assert.equal(report.plans[0].results.at(-1).net, 28);
assert.equal(report.plans[1].results.at(-1).net, 24);
assert.equal(report.plans[2].results.at(-1).net, 31);
assert.equal(report.analysis[0].name, '原版经营');
assert.equal(report.analysis[0].summary.valid, 12);
assert.deepEqual(Object.keys(report.analysis[0].metrics), opt.metrics);
assert.equal(report.analysis[0].metrics.profit.mean, E.estimate(rows, 'profit').mean);
assert.equal(
  report.analysis[0].charts.profit.reduce((n, r) => n + r.count, 0),
  12
);
assert.equal(report.analysis[0].samples[0].sample, 2);
assert.equal(report.analysis[0].samples[0].events.at(-1).wallet, rows[1].wallet);
assert(report.replays.some((r) => r.name.includes('原版经营') && r.name.includes('4')));
assert(!/仅限内部查看|不要分享|engineRefs|snapshots|exchange/.test(JSON.stringify(report)));
const brief = E.deliveryReport(s, { examples: false }, [archive]);
assert.equal(brief.replays.length, 0);
assert.equal(brief.analysis[0].samples, undefined);
assert.equal(brief.analysis[0].summary.total, 12);
assert(!JSON.stringify(brief).includes('"events"'));
assert.throws(() => E.deliveryReport(s, { ...opt, samples: '28' }, [archive]), /样本/);
const pair = E.deliveryReport(s, { ...cfg, format: 'md' });
assert.equal(pair.models.length, 2);
assert.equal(pair.tables.length, 0);
assert.equal(pair.definitions.length, 3);
assert.equal(pair.analysis.length, 0);
assert(!JSON.stringify(pair).includes('维修台'));
assert.deepEqual(s, before);
console.log(
  'PASS scoped reports, strategy comparison, chosen samples, compact analysis, source privacy and replays'
);

const actual = E.campaign(s, d.ecScenarios[0].id, { rounds: 2 });
const checkpoint = {
  meta: { kind: 'checkpoint', name: '第一处存档' },
  payload: {
    design: s,
    scenarioId: actual.scenarioId,
    index: 3,
    options: { rounds: 2 },
    stats: actual.stats,
    stop: actual.stop,
    at: actual.last.at
  }
};
const ctx = E.prepareStudy(s, d.ecStudies[0].id);
const study = {
  meta: { engine: 'studies', name: '收益门槛' },
  payload: { engine: 'studies', design: s, spec: ctx.spec },
  rows: E.study(s, d.ecStudies[0].id).rows
};
const more = E.deliveryReport(s, { samples: '2,4' }, [checkpoint, study]);
assert.equal(more.analysis[1].summary.passing, 7);
assert.deepEqual(more.analysis[1].best.values, [84]);
assert.equal(more.replays.at(-1).index, 3);
assert.equal(more.replays.at(-1).events.at(-1).wallet, actual.stats.wallet);
assert.throws(
  () => E.deliveryReport(s, {}, [{ ...checkpoint, payload: { ...checkpoint.payload, at: 54 } }]),
  /原记录/
);
const bad = structuredClone(archive);
bad.rows[1].valid = false;
const partial = E.deliveryReport(s, { metrics: ['profit'] }, [bad]).analysis[0];
assert.equal(partial.metrics.profit.count, 11);
assert.equal(
  partial.charts.profit.reduce((n, r) => n + r.count, 0),
  11
);
const docs = E.deliveryMarkdown(report);
for (const word of [
  '回收与补给',
  '三件遗物',
  '取整',
  '累计净收益',
  '95%',
  '种子',
  '原版经营',
  '购买补给',
  '预计耗氧',
  '困难方案'
])
  assert(docs.includes(word), word);
const hostile = E.deliveryMarkdown({
  ...pair,
  name: '市场 <script>alert(1)</script> [危险](file:///a) | 注'
});
assert(!hostile.includes('<script>'));
assert(!hostile.includes('](file:'));
const table = E.deliverySheet(report, d.ecTables[0].id);
assert.equal(table[0][0], '水深 (米)');
assert.equal(table[3][3], 45.5);
assert(E.deliverySheet(pair).some((r) => r.includes(28)));
console.log(
  'PASS experiment metrics denominators, checkpoint playback, study outcomes, readable Markdown and spreadsheet data'
);

for (const figure of ['model', 'curve', 'stat']) {
  const pages = E.deliveryPlates(report, { figure, metrics: ['profit'] });
  assert(pages.length);
  assert(pages.every((a) => !a.includes('NaN') && !a.includes('undefined') && !a.includes('Infinity')));
  assert(pages[0].includes(figure === 'model' ? '购买补给' : figure === 'curve' ? '水深耗氧' : '累计净收益'));
}
const plates = E.documentPlates(report);
assert(plates.length > 6 && plates.some((p) => p.includes('期末钱包')));
const minimal = E.documentPlates(pair);
assert(minimal.some((p) => p.includes('27金币')) && minimal.some((p) => p.includes('28金币')));
const note = '</script><img src=x onerror="window.bad=true"><svg onload=alert(1)>';
const copy = structuredClone(report);
copy.models[0].name = note;
copy.name = note;
copy.tables[0].rows[0].name = note;
for (const svg of E.deliveryPlates(copy, { figure: 'model' })) assert(!svg.includes('<img'));
const html = E.offlineEconomy(copy);
assert(!html.includes(note));
assert.match(html, /Content-Security-Policy/);
assert(!/<script\s+src/i.test(html));
assert(!/engineRefs|仅限内部查看/.test(html));
console.log(
  'PASS model, curve, distribution figures, document pages, offline embedding and untrusted cell text'
);

const criteria = E.deliveryAnalysis(
  {
    ...archive,
    payload: { ...archive.payload, spec: { ...spec, rounds: 30 } },
    rows: E.experiments(s, { ...spec, rounds: 30 }).rows
  },
  E.deliveryDefaults()
);
assert.equal(criteria.verdicts.find((r) => r.name.includes('5340')).status, 'passed');
assert.equal(report.analysis[0].verdicts[0].status, 'unverified');
assert.equal(brief.models[0].stocks[0].final, undefined);
assert.equal(more.replays.at(-1).unit, '金币');
assert.equal(report.replays.at(-1).unit, '金币');
console.log('PASS inherited experiment conditions, explicit differences and compact model figures');

const filtered = E.deliveryReport(s, { ...cfg, format: 'html', batchIdForReport: spec.id }, [archive]);
assert.equal(filtered.models.length, 2);
assert.equal(filtered.analysis[0].summary.valid, 12);
const statOnly = E.deliveryReport(s, { ...cfg, format: 'svg', figure: 'stat', dependencies: 'picked' }, [
  archive
]);
assert.equal(statOnly.models.length + statOnly.replays.length + statOnly.tables.length, 0);
assert.equal(
  statOnly.analysis[0].charts.profit.reduce((n, r) => n + r.count, 0),
  12
);
assert.throws(
  () => E.deliveryReport(s, { ...cfg, format: 'md', planIdForReport: d.ecPlans[0].id }),
  /不在交付范围/
);
const rate = d.ecAdjustments[0];
const task = E.createAITask(s, {
  name: '调回收率',
  brief: '对照利润',
  kind: 'tune',
  studyId: d.ecStudies[0].id,
  write: [{ k: 'ecAdjustments', id: rate.id, field: 'value' }]
});
const p = E.previewProposal(s, task, {
  ...E.taskMaterial(task).response,
  ecAdjustments: [{ id: rate.id, value: 84 }]
});
const pairSpec = E.trialSpec(s, task);
const payload = {
  design: s,
  spec: pairSpec,
  engine: 'comparisons',
  attributes: { task, raw: p.raw, options: p.options, candidate: p.candidate }
};
const paired = {
  payload,
  meta: { name: '仅换回收率' },
  rows: [...E.comparisonSeries(payload)].filter(Boolean)
};
const compare = E.deliveryReport(s, { ...cfg, format: 'html' }, [paired]);
assert.equal(compare.analysis[0].after.metrics.profit.mean, 152);
assert(E.deliveryMarkdown(compare).includes('152'));
assert(!JSON.stringify(compare).includes('仅限内部查看'));
console.log(
  'PASS filtered history remains separate from present scope, isolated statistics, real paired trials'
);

assert(minimal.some((r) => r.includes('逐件向下取整')));
assert(plates[0].includes('第 1 / ' + plates.length + ' 页'));
assert(plates.at(-1).includes('第 ' + plates.length + ' / ' + plates.length + ' 页'));
assert(!minimal.some((r) => r.includes('>]</text>')));
console.log(
  'PASS pagination includes appended plots, bracketed references stay readable and rounding is explicit'
);
